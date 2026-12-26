from datetime import datetime, timedelta
from uuid import UUID

from pydantic import BaseModel
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.core import clock
from app.core.config import Settings
from app.core.errors import AppError
from app.core.security import hash_opaque_token, new_opaque_token, verify_password
from app.modules.audit.public import AuditActor, AuditEvent, record
from app.modules.auth.code_check import accept_code, find_factor, invalid_code, spend_app_code
from app.modules.auth.models import BackupCode, LoginChallenge, SecondFactor
from app.modules.auth.one_time_codes import (
    BACKUP_CODES,
    app_secret,
    app_uri,
    clean_code,
    new_backup_code,
    new_salt,
    secret_text,
)
from app.modules.rules.public import second_step_roles
from app.modules.users.public import UserRead, get_credentials_by_id

CHALLENGE_TTL = timedelta(minutes=5)


class SecondStepStatus(BaseModel):
    enabled: bool
    required: bool
    enabled_at: datetime | None
    codes_left: int


class AppKey(BaseModel):
    secret: str
    uri: str


class ChallengeRead(BaseModel):
    token: str
    expires_at: datetime


def has_second_step(session: Session, user_id: UUID) -> bool:
    factor = find_factor(session, user_id)
    return factor is not None and factor.confirmed_at is not None


def users_with_second_step(session: Session, user_ids: list[UUID]) -> set[UUID]:
    return set(
        session.scalars(
            select(SecondFactor.user_id).where(
                SecondFactor.user_id.in_(user_ids), SecondFactor.confirmed_at.is_not(None)
            )
        )
    )


def must_connect(session: Session, user: UserRead) -> bool:
    return user.role in second_step_roles(session) and not has_second_step(session, user.id)


def read_status(session: Session, user: UserRead) -> SecondStepStatus:
    factor = find_factor(session, user.id)
    enabled_at = factor.confirmed_at if factor else None
    left = session.scalar(
        select(func.count())
        .select_from(BackupCode)
        .where(BackupCode.user_id == user.id, BackupCode.used_at.is_(None))
    )
    return SecondStepStatus(
        enabled=enabled_at is not None,
        required=user.role in second_step_roles(session),
        enabled_at=enabled_at,
        codes_left=left or 0,
    )


def _check_password(session: Session, user: UserRead, password: str) -> None:
    credentials = get_credentials_by_id(session, user.id)
    if credentials is None or not verify_password(credentials.password_hash, password):
        raise AppError("auth.invalid_credentials", 401)


def _log(session: Session, user: UserRead, action: str) -> None:
    record(
        session, AuditActor(role=user.role, user_id=user.id), AuditEvent(action, "user", user.id)
    )


def start_connecting(session: Session, settings: Settings, user: UserRead, password: str) -> AppKey:
    _check_password(session, user, password)
    factor = find_factor(session, user.id)
    if factor is not None and factor.confirmed_at is not None:
        raise AppError("auth.second_step_enabled", 409)
    if factor is None:
        factor = SecondFactor(user_id=user.id, salt=new_salt())
        session.add(factor)
    else:
        factor.salt = new_salt()
        factor.last_step = None
    session.commit()
    secret = app_secret(settings.signing_key(), factor.salt)
    return AppKey(secret=secret_text(secret), uri=app_uri(secret, user.email))


def _replace_backup_codes(session: Session, user_id: UUID) -> list[str]:
    session.execute(delete(BackupCode).where(BackupCode.user_id == user_id))
    codes = [new_backup_code() for _ in range(BACKUP_CODES)]
    session.add_all(
        BackupCode(user_id=user_id, code_hash=hash_opaque_token(clean_code(code))) for code in codes
    )
    session.flush()
    return codes


def finish_connecting(
    session: Session, settings: Settings, user: UserRead, typed: str
) -> list[str]:
    now = clock.utc_now()
    factor = find_factor(session, user.id)
    if factor is None:
        raise invalid_code()
    if factor.confirmed_at is not None:
        raise AppError("auth.second_step_enabled", 409)
    if not spend_app_code(session, settings, factor, clean_code(typed), now):
        raise invalid_code()
    factor.confirmed_at = now
    factor.failures = 0
    factor.locked_until = None
    codes = _replace_backup_codes(session, user.id)
    _log(session, user, "auth.second_step_enabled")
    return codes


def renew_backup_codes(
    session: Session, settings: Settings, user: UserRead, typed: str
) -> list[str]:
    accept_code(session, settings, user, typed)
    codes = _replace_backup_codes(session, user.id)
    _log(session, user, "auth.second_step_codes")
    session.commit()
    return codes


def forget_second_step(session: Session, user_id: UUID) -> None:
    session.execute(delete(BackupCode).where(BackupCode.user_id == user_id))
    session.execute(delete(LoginChallenge).where(LoginChallenge.user_id == user_id))
    session.execute(delete(SecondFactor).where(SecondFactor.user_id == user_id))
    session.flush()


def disable_second_step(
    session: Session, settings: Settings, user: UserRead, password: str, typed: str
) -> None:
    if user.role in second_step_roles(session):
        raise AppError("auth.second_step_required", 403)
    _check_password(session, user, password)
    accept_code(session, settings, user, typed)
    forget_second_step(session, user.id)
    _log(session, user, "auth.second_step_disabled")
    session.commit()


def open_challenge(session: Session, user_id: UUID) -> ChallengeRead:
    now = clock.utc_now()
    session.execute(
        delete(LoginChallenge).where(
            LoginChallenge.user_id == user_id, LoginChallenge.expires_at <= now
        )
    )
    token = new_opaque_token()
    challenge = LoginChallenge(
        user_id=user_id, token_hash=hash_opaque_token(token), expires_at=now + CHALLENGE_TTL
    )
    session.add(challenge)
    session.flush()
    return ChallengeRead(token=token, expires_at=challenge.expires_at)


def find_challenge(session: Session, token: str) -> LoginChallenge | None:
    challenge = session.scalars(
        select(LoginChallenge).where(LoginChallenge.token_hash == hash_opaque_token(token))
    ).first()
    usable = challenge is not None and challenge.is_usable_at(clock.utc_now())
    return challenge if usable else None

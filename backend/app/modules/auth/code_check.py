import math
from datetime import datetime, timedelta
from enum import StrEnum
from uuid import UUID

from sqlalchemy import CursorResult, Update, or_, select, update
from sqlalchemy.orm import Session

from app.core import clock
from app.core.config import Settings
from app.core.errors import AppError
from app.core.security import hash_opaque_token
from app.modules.audit.public import AuditActor, AuditEvent, record
from app.modules.auth.models import BackupCode, SecondFactor
from app.modules.auth.one_time_codes import app_secret, clean_code, is_app_code, matching_step
from app.modules.users.public import UserRead

MAX_FAILURES = 5
LOCK_TIME = timedelta(minutes=15)


class CodeKind(StrEnum):
    APP = "app"
    BACKUP = "backup"


def invalid_code() -> AppError:
    return AppError("auth.code_invalid", 401)


def find_factor(session: Session, user_id: UUID) -> SecondFactor | None:
    return session.scalars(select(SecondFactor).where(SecondFactor.user_id == user_id)).first()


def _changed(session: Session, statement: Update) -> bool:
    result = session.execute(statement)
    return isinstance(result, CursorResult) and result.rowcount == 1


def spend_app_code(
    session: Session, settings: Settings, factor: SecondFactor, code: str, now: datetime
) -> bool:
    step = matching_step(app_secret(settings.signing_key(), factor.salt), code, now)
    return step is not None and _changed(
        session,
        update(SecondFactor)
        .where(
            SecondFactor.id == factor.id,
            or_(SecondFactor.last_step.is_(None), SecondFactor.last_step < step),
        )
        .values(last_step=step),
    )


def _spend_backup_code(session: Session, user_id: UUID, code: str, now: datetime) -> bool:
    return _changed(
        session,
        update(BackupCode)
        .where(
            BackupCode.user_id == user_id,
            BackupCode.code_hash == hash_opaque_token(code),
            BackupCode.used_at.is_(None),
        )
        .values(used_at=now),
    )


def _refuse(session: Session, user: UserRead, factor: SecondFactor, now: datetime) -> AppError:
    session.execute(
        update(SecondFactor)
        .where(SecondFactor.id == factor.id)
        .values(failures=SecondFactor.failures + 1)
    )
    session.refresh(factor)
    if factor.failures >= MAX_FAILURES:
        factor.failures = 0
        factor.locked_until = now + LOCK_TIME
    record(
        session,
        AuditActor(role=user.role, user_id=user.id),
        AuditEvent("auth.second_step_failed", "user", user.id),
    )
    session.commit()
    return invalid_code()


def accept_code(session: Session, settings: Settings, user: UserRead, typed: str) -> CodeKind:
    now = clock.utc_now()
    factor = find_factor(session, user.id)
    if factor is None or factor.confirmed_at is None:
        raise invalid_code()
    if factor.locked_until is not None and factor.locked_until > now:
        minutes = math.ceil((factor.locked_until - now).total_seconds() / 60)
        raise AppError("auth.code_locked", 429, params={"minutes": minutes})
    code = clean_code(typed)
    if is_app_code(code):
        kind = CodeKind.APP
        accepted = spend_app_code(session, settings, factor, code, now)
    else:
        kind = CodeKind.BACKUP
        accepted = _spend_backup_code(session, user.id, code, now)
    if not accepted:
        raise _refuse(session, user, factor, now)
    factor.failures = 0
    factor.locked_until = None
    if kind is CodeKind.BACKUP:
        record(
            session,
            AuditActor(role=user.role, user_id=user.id),
            AuditEvent("auth.backup_code_used", "user", user.id),
        )
    session.flush()
    return kind

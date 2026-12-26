from datetime import datetime, timedelta
from uuid import UUID

import structlog
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import clock
from app.core.config import Settings
from app.core.errors import AppError
from app.core.security import hash_opaque_token, hash_password, new_opaque_token
from app.modules.audit.public import AuditActor, AuditEvent, record
from app.modules.auth.models import PasswordResetToken
from app.modules.auth.repository import RefreshTokenRepository
from app.modules.users.public import (
    Letter,
    MailTemplate,
    UserRead,
    get_credentials,
    get_user,
    queue_mail,
    set_password_hash,
)

RESET_TOKEN_TTL = timedelta(minutes=30)

logger = structlog.get_logger()


class ResetLink(BaseModel):
    reset_url: str
    expires_at: datetime


def _invalid() -> AppError:
    return AppError("auth.token_invalid", 400)


def _expire_unused(session: Session, user_id: UUID, now: datetime) -> None:
    query = select(PasswordResetToken).where(
        PasswordResetToken.user_id == user_id, PasswordResetToken.used_at.is_(None)
    )
    for token in session.scalars(query):
        token.used_at = now


def issue_reset_link(session: Session, settings: Settings, user: UserRead) -> ResetLink:
    now = clock.utc_now()
    _expire_unused(session, user.id, now)
    raw_token = new_opaque_token()
    token = PasswordResetToken(
        user_id=user.id,
        token_hash=hash_opaque_token(raw_token),
        expires_at=now + RESET_TOKEN_TTL,
    )
    session.add(token)
    session.flush()
    base = settings.frontend_url.rstrip("/")
    return ResetLink(
        reset_url=f"{base}/{user.locale}/password/reset?token={raw_token}",
        expires_at=token.expires_at,
    )


def request_reset(session: Session, settings: Settings, email: str) -> None:
    credentials = get_credentials(session, email)
    if credentials is None or not credentials.is_active:
        return
    link = issue_reset_link(session, settings, UserRead.model_validate(credentials.model_dump()))
    prefix = f"{settings.frontend_url.rstrip('/')}/{credentials.locale}"
    path = link.reset_url.removeprefix(prefix)
    queue_mail(session, credentials.id, Letter(MailTemplate.RESET_LINK, path))
    session.commit()
    if settings.app_env == "development":
        logger.info(
            "auth.password_reset_link", user_id=str(credentials.id), reset_url=link.reset_url
        )


def reset_password(session: Session, raw_token: str, new_password: str) -> None:
    now = clock.utc_now()
    query = select(PasswordResetToken).where(
        PasswordResetToken.token_hash == hash_opaque_token(raw_token)
    )
    token = session.scalars(query).first()
    if token is None or not token.is_usable_at(now):
        raise _invalid()
    user = get_user(session, token.user_id)
    if user is None or not user.is_active:
        raise _invalid()
    set_password_hash(session, user.id, hash_password(new_password))
    token.used_at = now
    RefreshTokenRepository(session).revoke_all_for_user(user.id, now)
    record(
        session,
        AuditActor(role=user.role, user_id=user.id),
        AuditEvent("auth.password_reset", "user", user.id),
    )
    session.commit()

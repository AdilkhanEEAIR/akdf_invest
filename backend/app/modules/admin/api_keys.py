import secrets
from datetime import date, datetime, timedelta
from enum import StrEnum
from typing import Any, cast
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import CursorResult, select, update
from sqlalchemy.orm import Session

from app.core import clock
from app.core.errors import AppError, ErrorDetail
from app.core.security import hash_opaque_token
from app.core.workdays import local_date
from app.modules.admin.models import ApiKey
from app.modules.audit.public import AuditActor, AuditEvent, record
from app.modules.rules.public import active_profile
from app.modules.users.public import UserRead, full_names

KEY_START = "akdf_"
KEY_BYTES = 32
PREFIX_LENGTH = 12
MAX_TERM = timedelta(days=366)


class ApiKeyState(StrEnum):
    ACTIVE = "active"
    EXPIRED = "expired"
    REVOKED = "revoked"


class ApiKeyWrite(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    name: str = Field(min_length=3, max_length=100)
    expires_on: date


class ApiKeyRead(BaseModel):
    id: UUID
    name: str
    prefix: str
    expires_on: date
    state: ApiKeyState
    created_by: str | None
    created_at: datetime
    last_used_at: datetime | None


class ApiKeyIssued(ApiKeyRead):
    key: str


class ApiKeyList(BaseModel):
    items: list[ApiKeyRead]


def _today(session: Session) -> date:
    return local_date(clock.utc_now(), active_profile(session).config.utc_offset_hours)


def _state(key: ApiKey, today: date) -> ApiKeyState:
    if key.revoked_at is not None:
        return ApiKeyState.REVOKED
    return ApiKeyState.EXPIRED if key.expires_on < today else ApiKeyState.ACTIVE


def _view(session: Session, keys: list[ApiKey]) -> list[ApiKeyRead]:
    today = _today(session)
    names = full_names(session, [key.created_by_id for key in keys])
    return [
        ApiKeyRead(
            id=key.id,
            name=key.name,
            prefix=key.prefix,
            expires_on=key.expires_on,
            state=_state(key, today),
            created_by=names.get(key.created_by_id),
            created_at=key.created_at,
            last_used_at=key.last_used_at,
        )
        for key in keys
    ]


def _log(session: Session, user: UserRead, action: str, key: ApiKey) -> None:
    record(
        session,
        AuditActor(role=user.role, user_id=user.id),
        AuditEvent(
            f"api_key.{action}",
            "api_key",
            key.id,
            {"name": key.name, "expires_on": key.expires_on.isoformat()},
        ),
    )


def list_keys(session: Session) -> ApiKeyList:
    keys = session.scalars(select(ApiKey).order_by(ApiKey.created_at.desc(), ApiKey.id)).all()
    return ApiKeyList(items=_view(session, list(keys)))


def issue(session: Session, user: UserRead, data: ApiKeyWrite) -> ApiKeyIssued:
    today = _today(session)
    if not today <= data.expires_on <= today + MAX_TERM:
        code = "out_of_range"
        detail = ErrorDetail(field="expires_on", code=code, message=code)
        raise AppError("validation.failed", 422, details=[detail])
    value = f"{KEY_START}{secrets.token_urlsafe(KEY_BYTES)}"
    key = ApiKey(
        name=data.name,
        prefix=value[:PREFIX_LENGTH],
        key_hash=hash_opaque_token(value),
        expires_on=data.expires_on,
        created_by_id=user.id,
    )
    session.add(key)
    session.flush()
    _log(session, user, "issued", key)
    session.commit()
    return ApiKeyIssued(**_view(session, [key])[0].model_dump(), key=value)


def revoke(session: Session, user: UserRead, key_id: UUID) -> ApiKeyRead:
    changed = cast(
        "CursorResult[Any]",
        session.execute(
            update(ApiKey)
            .where(ApiKey.id == key_id, ApiKey.revoked_at.is_(None))
            .values(revoked_at=clock.utc_now())
        ),
    )
    key = session.get(ApiKey, key_id)
    if key is None:
        raise AppError("resource.not_found", 404)
    if changed.rowcount == 0:
        raise AppError("resource.conflict", 409)
    _log(session, user, "revoked", key)
    session.commit()
    return _view(session, [key])[0]


def use(session: Session, value: str | None) -> None:
    key = (
        session.scalars(select(ApiKey).where(ApiKey.key_hash == hash_opaque_token(value))).first()
        if value
        else None
    )
    if key is None or _state(key, _today(session)) != ApiKeyState.ACTIVE:
        raise AppError("api_key.invalid", 401)
    key.last_used_at = clock.utc_now()
    session.commit()

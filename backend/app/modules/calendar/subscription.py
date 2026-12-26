import secrets
from datetime import datetime, timedelta
from typing import Literal

from pydantic import BaseModel, ConfigDict
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import clock
from app.core.errors import AppError
from app.core.i18n.translator import Locale, translate
from app.core.security import hash_opaque_token
from app.core.workdays import local_date
from app.modules.audit.public import AuditActor, AuditEvent, record
from app.modules.calendar.events import CalendarEvent, collect
from app.modules.calendar.models import CalendarSubscription
from app.modules.rules.public import active_profile
from app.modules.users.public import UserRead, UserRole, get_user

TOKEN_BYTES = 32
DAYS_BACK = 30
DAYS_AHEAD = 365
LINE_OCTETS = 75
READERS = frozenset({UserRole.ANALYST, UserRole.BOARD})


class SubscriptionWrite(BaseModel):
    model_config = ConfigDict(extra="forbid")

    locale: Literal["ru", "ky", "en"] = "ru"


class SubscriptionRead(BaseModel):
    active: bool
    created_at: datetime | None


class SubscriptionToken(BaseModel):
    token: str


def _stored(session: Session, user: UserRead) -> CalendarSubscription | None:
    return session.scalars(
        select(CalendarSubscription).where(CalendarSubscription.user_id == user.id)
    ).one_or_none()


def _record(session: Session, user: UserRead, action: str) -> None:
    actor = AuditActor(role=user.role, user_id=user.id)
    record(session, actor, AuditEvent(action, "calendar", user.id))


def subscription(session: Session, user: UserRead) -> SubscriptionRead:
    stored = _stored(session, user)
    return SubscriptionRead(
        active=stored is not None, created_at=stored.created_at if stored else None
    )


def subscribe(session: Session, user: UserRead, data: SubscriptionWrite) -> SubscriptionToken:
    stored = _stored(session, user)
    if stored is not None:
        session.delete(stored)
        session.flush()
    token = secrets.token_urlsafe(TOKEN_BYTES)
    session.add(
        CalendarSubscription(
            user_id=user.id, token_hash=hash_opaque_token(token), locale=data.locale
        )
    )
    _record(session, user, "calendar.subscribed")
    session.commit()
    return SubscriptionToken(token=token)


def unsubscribe(session: Session, user: UserRead) -> None:
    stored = _stored(session, user)
    if stored is None:
        return
    session.delete(stored)
    _record(session, user, "calendar.unsubscribed")
    session.commit()


def _folded(line: str) -> str:
    parts: list[str] = []
    current = ""
    for character in line:
        if len((current + character).encode()) > LINE_OCTETS:
            parts.append(current)
            current = " "
        current += character
    return "\r\n".join([*parts, current])


def _lines(event: CalendarEvent, stamp: str, locale: Locale) -> list[str]:
    name = translate(f"calendar.{event.kind}", locale)
    return [
        "BEGIN:VEVENT",
        f"UID:{event.kind}-{event.source_id}@akdf-invest",
        f"DTSTAMP:{stamp}",
        f"DTSTART;VALUE=DATE:{event.day:%Y%m%d}",
        f"DTEND;VALUE=DATE:{event.day + timedelta(days=1):%Y%m%d}",
        f"SUMMARY:{name} · {event.number or '—'}",
        "TRANSP:TRANSPARENT",
        "END:VEVENT",
    ]


def calendar_file(session: Session, token: str) -> str:
    stored = session.scalars(
        select(CalendarSubscription).where(
            CalendarSubscription.token_hash == hash_opaque_token(token)
        )
    ).one_or_none()
    user = get_user(session, stored.user_id) if stored else None
    if stored is None or user is None or not user.is_active or user.role not in READERS:
        raise AppError("resource.not_found", 404)
    locale: Locale = SubscriptionWrite.model_validate({"locale": stored.locale}).locale
    now = clock.utc_now()
    today = local_date(now, active_profile(session).config.utc_offset_hours)
    events = collect(
        session,
        user,
        today - timedelta(days=DAYS_BACK),
        today + timedelta(days=DAYS_AHEAD),
        mine=user.role == UserRole.ANALYST,
    )
    lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//AKDF Invest//Calendar//EN",
        "CALSCALE:GREGORIAN",
        f"X-WR-CALNAME:{translate('calendar.name', locale)}",
    ]
    for event in events:
        lines += _lines(event, f"{now:%Y%m%dT%H%M%SZ}", locale)
    lines.append("END:VCALENDAR")
    return "".join(f"{_folded(line)}\r\n" for line in lines)

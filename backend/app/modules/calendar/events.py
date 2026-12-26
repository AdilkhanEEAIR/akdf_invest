from datetime import date, timedelta
from enum import StrEnum
from uuid import UUID

from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core import clock
from app.core.errors import AppError, ErrorDetail
from app.core.workdays import local_date
from app.modules.applications.public import due_events
from app.modules.portfolio.public import planned_exits
from app.modules.rules.public import active_profile
from app.modules.users.public import UserRead

MAX_DAYS = 62
YEARS = range(1999, 2101)


class EventKind(StrEnum):
    STAGE = "stage"
    DECISION = "decision"
    ANSWER = "answer"
    CONTACT = "contact"
    EXIT = "exit"


class CalendarEvent(BaseModel):
    kind: EventKind
    day: date
    application_id: UUID
    number: str | None
    title: str | None
    project_id: UUID | None = None
    text: str | None = None
    is_overdue: bool
    source_id: UUID = Field(exclude=True)


class CalendarEvents(BaseModel):
    items: list[CalendarEvent]


ORDER = {kind: position for position, kind in enumerate(EventKind)}


def collect(
    session: Session, user: UserRead, first: date, last: date, *, mine: bool
) -> list[CalendarEvent]:
    today = local_date(clock.utc_now(), active_profile(session).config.utc_offset_hours)
    events = [
        CalendarEvent(
            kind=EventKind(event.kind.value),
            day=event.day,
            application_id=event.application_id,
            number=event.number,
            title=event.title,
            text=event.text,
            is_overdue=event.is_overdue,
            source_id=event.source_id,
        )
        for event in due_events(session, user, first, last, mine=mine)
    ]
    events.extend(
        CalendarEvent(
            kind=EventKind.EXIT,
            day=planned.day,
            application_id=planned.application_id,
            number=planned.number,
            title=planned.title,
            project_id=planned.project_id,
            is_overdue=planned.day < today,
            source_id=planned.project_id,
        )
        for planned in planned_exits(session, first, last)
    )
    return sorted(events, key=lambda item: (item.day, ORDER[item.kind], item.number or ""))


def events_between(
    session: Session, user: UserRead, first: date, last: date, *, mine: bool
) -> CalendarEvents:
    fits = timedelta(0) <= last - first < timedelta(days=MAX_DAYS)
    if not fits or first.year not in YEARS or last.year not in YEARS:
        detail = ErrorDetail(field="to", code="period", message="period")
        raise AppError("validation.failed", 422, details=[detail])
    return CalendarEvents(items=collect(session, user, first, last, mine=mine))

from collections.abc import Iterator
from dataclasses import dataclass, replace
from datetime import UTC, date, datetime, time, timedelta
from enum import StrEnum
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import clock
from app.core.workdays import END_OF_DAY, fund_zone, local_date
from app.modules.applications.models import (
    Application,
    ApplicationStatus,
    ContactEntry,
    InfoRequest,
    InfoRequestStatus,
    ReviewStage,
)
from app.modules.applications.service import visible_query
from app.modules.rules.public import active_profile
from app.modules.users.public import UserRead, UserRole

OPEN_STATUSES = (
    ApplicationStatus.IN_REVIEW,
    ApplicationStatus.INFO_REQUESTED,
    ApplicationStatus.COMMITTEE,
)


class DueKind(StrEnum):
    STAGE = "stage"
    DECISION = "decision"
    ANSWER = "answer"
    CONTACT = "contact"


@dataclass(frozen=True)
class DueEvent:
    kind: DueKind
    source_id: UUID
    application_id: UUID
    number: str | None
    title: str | None
    day: date
    is_overdue: bool
    text: str | None = None


@dataclass(frozen=True)
class _Period:
    first: date
    last: date
    offset: int
    now: datetime

    def bounds(self) -> tuple[datetime, datetime]:
        zone = fund_zone(self.offset)
        starts = datetime.combine(self.first, time.min, tzinfo=zone)
        ends = datetime.combine(self.last + timedelta(days=1), time.min, tzinfo=zone)
        return starts.astimezone(UTC), ends.astimezone(UTC) - timedelta(microseconds=1)

    def event(
        self, kind: DueKind, source_id: UUID, application: Application, due_at: datetime
    ) -> DueEvent:
        return DueEvent(
            kind=kind,
            source_id=source_id,
            application_id=application.id,
            number=application.number,
            title=application.title,
            day=local_date(due_at, self.offset),
            is_overdue=due_at < self.now,
        )


Applications = dict[UUID, Application]


def _stages(session: Session, found: Applications, period: _Period) -> Iterator[DueEvent]:
    stages = session.scalars(
        select(ReviewStage).where(
            ReviewStage.application_id.in_(found),
            ReviewStage.finished_at.is_(None),
            ReviewStage.paused_at.is_(None),
            ReviewStage.due_at.between(*period.bounds()),
        )
    )
    for stage in stages:
        yield period.event(DueKind.STAGE, stage.id, found[stage.application_id], stage.due_at)


def _decisions(found: Applications, period: _Period) -> Iterator[DueEvent]:
    starts, ends = period.bounds()
    for application in found.values():
        due_at = application.decision_due_at
        if due_at is not None and starts <= due_at <= ends:
            yield period.event(DueKind.DECISION, application.id, application, due_at)


def _answers(session: Session, found: Applications, period: _Period) -> Iterator[DueEvent]:
    requests = session.scalars(
        select(InfoRequest).where(
            InfoRequest.application_id.in_(found),
            InfoRequest.status == InfoRequestStatus.OPEN,
            InfoRequest.due_at.between(*period.bounds()),
        )
    )
    for request in requests:
        if request.due_at is not None:
            application = found[request.application_id]
            yield period.event(DueKind.ANSWER, request.id, application, request.due_at)


def _steps(session: Session, found: Applications, period: _Period) -> Iterator[DueEvent]:
    entries = session.scalars(
        select(ContactEntry).where(
            ContactEntry.application_id.in_(found),
            ContactEntry.step_done_at.is_(None),
            ContactEntry.next_step_due.between(period.first, period.last),
        )
    )
    for entry in entries:
        if entry.next_step_due is None:
            continue
        due_at = datetime.combine(entry.next_step_due, END_OF_DAY, tzinfo=fund_zone(period.offset))
        event = period.event(DueKind.CONTACT, entry.id, found[entry.application_id], due_at)
        yield replace(event, text=entry.next_step)


def due_events(
    session: Session, user: UserRead, first: date, last: date, *, mine: bool = False
) -> list[DueEvent]:
    query = visible_query(user, None).where(Application.status.in_(OPEN_STATUSES))
    if mine:
        query = query.where(Application.assigned_analyst_id == user.id)
    found = {application.id: application for application in session.scalars(query)}
    offset = active_profile(session).config.utc_offset_hours
    period = _Period(first=first, last=last, offset=offset, now=clock.utc_now())
    events = [*_stages(session, found, period), *_decisions(found, period)]
    if user.role == UserRole.ANALYST:
        events += [*_answers(session, found, period), *_steps(session, found, period)]
    return events

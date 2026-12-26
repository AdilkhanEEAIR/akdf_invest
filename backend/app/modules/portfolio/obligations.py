import calendar
from datetime import date
from enum import StrEnum
from typing import Self
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import clock
from app.core.errors import AppError, ErrorDetail
from app.modules.audit.public import AuditEvent, record
from app.modules.portfolio.access import active_project, actor, today, visible_project
from app.modules.portfolio.files import FileRead, ProjectContext, Upload, read_file, save_file
from app.modules.portfolio.models import (
    Obligation,
    ObligationKind,
    ObligationPeriod,
    ObligationStatus,
    PortfolioProject,
    ProjectStatus,
)
from app.modules.portfolio.notices import notify_company, notify_staff
from app.modules.users.public import NotificationType, UserRead, UserRole, full_names

MONTHS = {ObligationPeriod.QUARTER: 3, ObligationPeriod.YEAR: 12}
CLOSED = (ObligationStatus.FULFILLED, ObligationStatus.WAIVED)
WAITING = (ObligationStatus.OPEN, ObligationStatus.BREACHED)
TITLE_LENGTH = 500


class ObligationWrite(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    title: str = Field(min_length=3, max_length=TITLE_LENGTH)
    kind: ObligationKind
    period: ObligationPeriod | None = None
    due_on: date | None = None

    @model_validator(mode="after")
    def _period_belongs_to_recurring(self) -> Self:
        recurring = self.kind == ObligationKind.RECURRING
        if recurring != (self.period is not None):
            msg = "period is required only for a recurring obligation"
            raise ValueError(msg)
        if recurring and self.due_on is None:
            msg = "a recurring obligation needs the first due date"
            raise ValueError(msg)
        return self


class ReviewAction(StrEnum):
    ACCEPT = "accept"
    RETURN = "return"
    BREACH = "breach"
    WAIVE = "waive"


class ObligationReview(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    action: ReviewAction
    note: str | None = Field(default=None, max_length=2000)


class ObligationRead(BaseModel):
    id: UUID
    project_id: UUID
    title: str
    kind: ObligationKind
    period: ObligationPeriod | None
    due_on: date | None
    status: ObligationStatus
    overdue: bool
    comment: str | None
    note: str | None
    file: FileRead | None
    submitted_on: date | None
    closed_on: date | None
    checked_by: str | None


class ObligationList(BaseModel):
    items: list[ObligationRead]


def is_overdue(item: Obligation, day: date) -> bool:
    return item.status == ObligationStatus.OPEN and item.due_on is not None and item.due_on < day


def needs_attention(item: Obligation, day: date) -> bool:
    return item.status == ObligationStatus.BREACHED or is_overdue(item, day)


def shift_months(day: date, months: int) -> date:
    index = day.month - 1 + months
    year, month = day.year + index // 12, index % 12 + 1
    return date(year, month, min(day.day, calendar.monthrange(year, month)[1]))


def add_conditions(session: Session, project: PortfolioProject, conditions: str | None) -> None:
    for line in (conditions or "").splitlines():
        title = line.strip(" \t-–—•;")
        if title:
            session.add(
                Obligation(
                    project_id=project.id,
                    title=title[:TITLE_LENGTH],
                    kind=ObligationKind.BEFORE_FUNDING,
                )
            )


def _order(item: Obligation, day: date) -> tuple[int, date, str]:
    if item.status == ObligationStatus.SUBMITTED:
        place = 0
    elif needs_attention(item, day):
        place = 1
    else:
        place = 3 if item.status in CLOSED else 2
    return place, item.due_on or date.max, item.title


def _read(session: Session, user: UserRead, items: list[Obligation]) -> list[ObligationRead]:
    day = today(session)
    names = full_names(session, {item.checked_by_id for item in items if item.checked_by_id})
    staff = user.role != UserRole.APPLICANT
    return [
        ObligationRead(
            id=item.id,
            project_id=item.project_id,
            title=item.title,
            kind=ObligationKind(item.kind),
            period=ObligationPeriod(item.period) if item.period else None,
            due_on=item.due_on,
            status=ObligationStatus(item.status),
            overdue=is_overdue(item, day),
            comment=item.comment,
            note=item.note,
            file=read_file(session, item.file_id),
            submitted_on=item.submitted_at.date() if item.submitted_at else None,
            closed_on=item.closed_at.date() if item.closed_at else None,
            checked_by=(names.get(item.checked_by_id) if staff and item.checked_by_id else None),
        )
        for item in sorted(items, key=lambda item: _order(item, day))
    ]


def project_obligations(session: Session, project_id: UUID) -> list[Obligation]:
    return list(session.scalars(select(Obligation).where(Obligation.project_id == project_id)))


def list_obligations(session: Session, user: UserRead, project_id: UUID) -> ObligationList:
    project = visible_project(session, user, project_id)
    return ObligationList(items=_read(session, user, project_obligations(session, project.id)))


def _finish(session: Session, user: UserRead, item: Obligation, action: str) -> ObligationRead:
    record(
        session,
        actor(user),
        AuditEvent(
            f"obligation.{action}", "obligation", item.id, {"project_id": str(item.project_id)}
        ),
    )
    session.commit()
    return _read(session, user, [item])[0]


def create_obligation(
    session: Session, user: UserRead, project_id: UUID, data: ObligationWrite
) -> ObligationRead:
    project = active_project(session, user, project_id, (UserRole.ANALYST,))
    item = Obligation(project_id=project.id, **data.model_dump())
    session.add(item)
    session.flush()
    return _finish(session, user, item, "created")


def _editable(
    session: Session, user: UserRead, obligation_id: UUID, role: UserRole
) -> tuple[Obligation, PortfolioProject]:
    if user.role != role:
        raise AppError("auth.forbidden", 403)
    item = session.get(Obligation, obligation_id)
    if item is None:
        raise AppError("resource.not_found", 404)
    project = active_project(session, user, item.project_id, (role,))
    if item.status in CLOSED:
        raise AppError("resource.conflict", 409)
    return item, project


def update_obligation(
    session: Session, user: UserRead, obligation_id: UUID, data: ObligationWrite
) -> ObligationRead:
    item, _ = _editable(session, user, obligation_id, UserRole.ANALYST)
    if data.due_on != item.due_on:
        item.warned_at = None
        item.overdue_at = None
    for name, value in data.model_dump().items():
        setattr(item, name, value)
    return _finish(session, user, item, "changed")


def submit_obligation(
    context: ProjectContext, obligation_id: UUID, upload: Upload, comment: str | None
) -> ObligationRead:
    session, user = context.session, context.user
    item, project = _editable(session, user, obligation_id, UserRole.APPLICANT)
    if item.status not in WAITING:
        raise AppError("resource.conflict", 409)
    item.file_id = save_file(context, project, upload).id
    item.comment = comment
    item.note = None
    item.status = ObligationStatus.SUBMITTED
    item.submitted_at = clock.utc_now()
    notify_staff(session, project, NotificationType.OBLIGATION_SUBMITTED, item.title)
    return _finish(session, user, item, "submitted")


def _note_required() -> AppError:
    detail = ErrorDetail(field="note", code="missing", message="a note is required")
    return AppError("validation.failed", 422, details=[detail])


def _repeat(session: Session, item: Obligation, project: PortfolioProject) -> None:
    if item.kind != ObligationKind.RECURRING or item.period is None or item.due_on is None:
        return
    due_on = shift_months(item.due_on, MONTHS[ObligationPeriod(item.period)])
    if project.status == ProjectStatus.ACTIVE and due_on <= project.planned_exit_date:
        session.add(
            Obligation(
                project_id=project.id,
                title=item.title,
                kind=item.kind,
                period=item.period,
                due_on=due_on,
            )
        )


EVENTS = {
    ReviewAction.ACCEPT: "fulfilled",
    ReviewAction.RETURN: "returned",
    ReviewAction.BREACH: "breached",
    ReviewAction.WAIVE: "waived",
}
RESULTS = {
    ReviewAction.ACCEPT: ObligationStatus.FULFILLED,
    ReviewAction.RETURN: ObligationStatus.OPEN,
    ReviewAction.BREACH: ObligationStatus.BREACHED,
    ReviewAction.WAIVE: ObligationStatus.WAIVED,
}


def review_obligation(
    session: Session, user: UserRead, obligation_id: UUID, data: ObligationReview
) -> ObligationRead:
    item, project = _editable(session, user, obligation_id, UserRole.ANALYST)
    submitted = item.status == ObligationStatus.SUBMITTED
    if data.action == ReviewAction.RETURN and not submitted:
        raise AppError("resource.conflict", 409)
    if data.action == ReviewAction.BREACH and item.status == ObligationStatus.BREACHED:
        raise AppError("resource.conflict", 409)
    if not data.note and not (data.action == ReviewAction.ACCEPT and submitted):
        raise _note_required()
    item.status = RESULTS[data.action]
    item.note = data.note
    item.checked_by_id = user.id
    if item.status in CLOSED:
        item.closed_at = clock.utc_now()
        _repeat(session, item, project)
    if data.action == ReviewAction.RETURN:
        notify_company(session, project, NotificationType.OBLIGATION_RETURNED, item.title)
    return _finish(session, user, item, EVENTS[data.action])

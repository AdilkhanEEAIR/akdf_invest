from datetime import date
from typing import Annotated, Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import clock, events
from app.core.errors import AppError, ErrorDetail
from app.core.jobs.public import Job, JobRegistry
from app.core.workdays import end_of_day, working_days_between
from app.modules.applications.public import visible_facts
from app.modules.assignments.models import Assignment, AssignmentStatus
from app.modules.assignments.reading import (
    ACTIVE,
    STAFF,
    WORKING,
    AssignmentRead,
    check_staff,
    is_doer,
    read_many,
    today,
    visible,
)
from app.modules.audit.public import AuditActor, AuditEvent, record
from app.modules.rules.public import active_profile
from app.modules.users.public import (
    NotificationType,
    UserRead,
    active_staff,
    instead_of,
    notify,
)

ASSIGNMENT_CHECK = "assignment.check"
OVERDUE_WORKING_DAYS = 2
TITLE_LENGTH = 80

Remark = Annotated[str, Field(min_length=1, max_length=1000)]


class _Input(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class AssignmentCreate(_Input):
    assignee_id: UUID
    text: str = Field(min_length=3, max_length=1000)
    due_on: date
    application_id: UUID | None = None


class AssignmentFinish(_Input):
    report: Remark | None = None


class AssignmentReturn(_Input):
    note: Remark


class AssignmentCancel(_Input):
    note: Remark | None = None


def _invalid(field: str, code: str) -> AppError:
    detail = ErrorDetail(field=field, code=code, message=code)
    return AppError("validation.failed", 422, details=[detail])


def _title(text: str) -> str:
    line = " ".join(text.split())
    return line if len(line) <= TITLE_LENGTH else f"{line[: TITLE_LENGTH - 1].rstrip()}…"


def _changed(
    session: Session, user: UserRead, row: Assignment, kind: NotificationType, receiver: UUID
) -> None:
    session.flush()
    notify(
        session, [receiver], kind, None, {"assignment_id": str(row.id), "title": _title(row.text)}
    )
    details: dict[str, object] = {"assignee_id": str(row.assignee_id)}
    if user.id != row.author_id and (absent := instead_of(session, user.id, row.assignee_id)):
        details["instead_of"] = str(absent)
    record(
        session,
        AuditActor(role=user.role, user_id=user.id),
        AuditEvent(kind.value, "assignment", row.id, details),
    )
    events.publish(session, events.AssignmentChanged(row.id))


def give(session: Session, author: UserRead, data: AssignmentCreate) -> Assignment:
    check_staff(author)
    people = {person.id: person for person in active_staff(session, STAFF)}
    assignee = people.get(data.assignee_id)
    if assignee is None or assignee.id == author.id:
        raise _invalid("assignee_id", "invalid")
    if data.due_on < today(session):
        raise _invalid("due_on", "in_past")
    if data.application_id is not None:
        if visible_facts(session, author, data.application_id) is None:
            raise _invalid("application_id", "invalid")
        if visible_facts(session, assignee, data.application_id) is None:
            raise _invalid("assignee_id", "no_access")
    row = Assignment(author_id=author.id, status=AssignmentStatus.OPEN, **data.model_dump())
    session.add(row)
    _changed(session, author, row, NotificationType.ASSIGNMENT_GIVEN, row.assignee_id)
    return row


def _read(session: Session, user: UserRead, row: Assignment) -> AssignmentRead:
    session.commit()
    return read_many(session, user, [row])[0]


def create(session: Session, user: UserRead, data: AssignmentCreate) -> AssignmentRead:
    return _read(session, user, give(session, user, data))


def read_one(session: Session, user: UserRead, assignment_id: UUID) -> AssignmentRead:
    return read_many(session, user, [visible(session, user, assignment_id)])[0]


def finish(
    session: Session, user: UserRead, assignment_id: UUID, data: AssignmentFinish
) -> AssignmentRead:
    row = visible(session, user, assignment_id)
    if not is_doer(session, user, row):
        raise AppError("auth.forbidden", 403)
    if row.status not in WORKING:
        raise AppError("assignment.not_active", 409)
    row.status = AssignmentStatus.DONE
    row.report = data.report
    row.done_by_id = user.id
    row.done_at = clock.utc_now()
    _changed(session, user, row, NotificationType.ASSIGNMENT_DONE, row.author_id)
    return _read(session, user, row)


def _own(
    session: Session, user: UserRead, assignment_id: UUID, statuses: tuple[AssignmentStatus, ...]
) -> Assignment:
    row = visible(session, user, assignment_id)
    if row.author_id != user.id:
        raise AppError("auth.forbidden", 403)
    if row.status not in statuses:
        raise AppError("assignment.not_active", 409)
    return row


def accept(session: Session, user: UserRead, assignment_id: UUID) -> AssignmentRead:
    row = _own(session, user, assignment_id, (AssignmentStatus.DONE,))
    row.status = AssignmentStatus.ACCEPTED
    row.closed_at = clock.utc_now()
    _changed(session, user, row, NotificationType.ASSIGNMENT_ACCEPTED, row.assignee_id)
    return _read(session, user, row)


def send_back(
    session: Session, user: UserRead, assignment_id: UUID, data: AssignmentReturn
) -> AssignmentRead:
    row = _own(session, user, assignment_id, (AssignmentStatus.DONE,))
    row.status = AssignmentStatus.RETURNED
    row.note = data.note
    _changed(session, user, row, NotificationType.ASSIGNMENT_RETURNED, row.assignee_id)
    return _read(session, user, row)


def cancel(
    session: Session, user: UserRead, assignment_id: UUID, data: AssignmentCancel
) -> AssignmentRead:
    row = _own(session, user, assignment_id, ACTIVE)
    row.status = AssignmentStatus.CANCELLED
    row.note = data.note
    row.closed_at = clock.utc_now()
    _changed(session, user, row, NotificationType.ASSIGNMENT_CANCELLED, row.assignee_id)
    return _read(session, user, row)


def warn_authors(session: Session) -> dict[str, Any]:
    now = clock.utc_now()
    config = active_profile(session).config
    rows = session.scalars(
        select(Assignment).where(
            Assignment.status.in_(WORKING),
            Assignment.overdue_at.is_(None),
            Assignment.due_on < today(session),
        )
    )
    warned = 0
    for row in rows:
        due_at = end_of_day(row.due_on, config.utc_offset_hours)
        passed = working_days_between(due_at, now, config.holidays, config.utc_offset_hours)
        if passed < OVERDUE_WORKING_DAYS:
            continue
        row.overdue_at = now
        params = {"assignment_id": str(row.id), "title": _title(row.text)}
        notify(session, [row.author_id], NotificationType.ASSIGNMENT_OVERDUE, None, params)
        warned += 1
    session.commit()
    return {"warned": warned}


def register_jobs(registry: JobRegistry) -> None:
    def check(session: Session, _job: Job) -> dict[str, Any]:
        return warn_authors(session)

    registry.register(ASSIGNMENT_CHECK, check)

from collections import defaultdict
from collections.abc import Collection
from datetime import date, datetime
from typing import Annotated, Self
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator
from sqlalchemy import ColumnElement, exists, select
from sqlalchemy.orm import Session

from app.core import clock, events
from app.core.errors import AppError
from app.modules.applications.public import visible_facts
from app.modules.assignments.public import (
    Assignment,
    AssignmentCreate,
    AssignmentStatus,
    give,
    is_late,
    late_condition,
)
from app.modules.correspondence.models import (
    Letter,
    LetterStatus,
    Resolution,
    ResolutionAssignment,
)
from app.modules.users.public import UserRead, UserRole, active_staff, full_names

ACTIVE = (AssignmentStatus.OPEN, AssignmentStatus.RETURNED, AssignmentStatus.DONE)
SUBJECT_LENGTH = 200


class ResolutionCreate(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    text: str = Field(min_length=3, max_length=700)
    due_on: date
    executor_ids: Annotated[list[UUID], Field(min_length=1, max_length=10)]

    @model_validator(mode="after")
    def _no_repeats(self) -> Self:
        if len(set(self.executor_ids)) != len(self.executor_ids):
            msg = "an executor is listed twice"
            raise ValueError(msg)
        return self


class ExecutorRead(BaseModel):
    assignment_id: UUID
    name: str
    status: AssignmentStatus
    is_overdue: bool
    done_at: datetime | None
    report: str | None


class ResolutionRead(BaseModel):
    id: UUID
    author_name: str
    text: str
    due_on: date
    created_at: datetime
    executors: list[ExecutorRead]


def work_of(session: Session, letter_ids: Collection[UUID]) -> dict[UUID, list[Assignment]]:
    query = (
        select(Resolution.letter_id, Assignment)
        .join(ResolutionAssignment, ResolutionAssignment.resolution_id == Resolution.id)
        .join(Assignment, Assignment.id == ResolutionAssignment.assignment_id)
        .where(Resolution.letter_id.in_(letter_ids))
    )
    found: dict[UUID, list[Assignment]] = defaultdict(list)
    for letter_id, assignment in session.execute(query):
        found[letter_id].append(assignment)
    return found


def nearest_due(work: list[Assignment]) -> date | None:
    return min((row.due_on for row in work if row.status in ACTIVE), default=None)


def has_late_work(day: date) -> ColumnElement[bool]:
    return exists(
        select(Resolution.id)
        .join(ResolutionAssignment, ResolutionAssignment.resolution_id == Resolution.id)
        .join(Assignment, Assignment.id == ResolutionAssignment.assignment_id)
        .where(Resolution.letter_id == Letter.id, late_condition(day))
        .correlate(Letter)
    )


def resolutions_of(session: Session, letter: Letter, day: date) -> list[ResolutionRead]:
    rows = session.scalars(
        select(Resolution).where(Resolution.letter_id == letter.id).order_by(Resolution.created_at)
    ).all()
    links = session.execute(
        select(ResolutionAssignment.resolution_id, Assignment)
        .join(Assignment, Assignment.id == ResolutionAssignment.assignment_id)
        .where(ResolutionAssignment.resolution_id.in_([row.id for row in rows]))
    ).all()
    people = {row.author_id for row in rows} | {work.assignee_id for _, work in links}
    names = full_names(session, people)
    return [
        ResolutionRead(
            id=row.id,
            author_name=names.get(row.author_id, ""),
            text=row.text,
            due_on=row.due_on,
            created_at=row.created_at,
            executors=sorted(
                (
                    ExecutorRead(
                        assignment_id=work.id,
                        name=names.get(work.assignee_id, ""),
                        status=AssignmentStatus(work.status),
                        is_overdue=is_late(work, day),
                        done_at=work.done_at,
                        report=work.report,
                    )
                    for resolution_id, work in links
                    if resolution_id == row.id
                ),
                key=lambda executor: executor.name,
            ),
        )
        for row in rows
    ]


def _shared_application(
    session: Session, letter: Letter, author: UserRead, executor: UserRead | None
) -> UUID | None:
    if letter.application_id is None or executor is None:
        return None
    seen = all(visible_facts(session, user, letter.application_id) for user in (author, executor))
    return letter.application_id if seen else None


def add_resolution(
    session: Session, user: UserRead, letter: Letter, data: ResolutionCreate
) -> None:
    if user.role != UserRole.BOARD:
        raise AppError("auth.forbidden", 403)
    if letter.status not in {LetterStatus.REGISTERED, LetterStatus.IN_WORK, LetterStatus.DONE}:
        raise AppError("letter.closed", 409)
    resolution = Resolution(
        letter_id=letter.id, author_id=user.id, text=data.text, due_on=data.due_on
    )
    session.add(resolution)
    session.flush()
    staff = {person.id: person for person in active_staff(session, tuple(UserRole))}
    source = f"Письмо {letter.number}: {letter.subject[:SUBJECT_LENGTH]}"
    for executor_id in data.executor_ids:
        work = give(
            session,
            user,
            AssignmentCreate(
                assignee_id=executor_id,
                text=f"{data.text}\n\n{source}",
                due_on=data.due_on,
                application_id=_shared_application(session, letter, user, staff.get(executor_id)),
            ),
        )
        session.add(ResolutionAssignment(resolution_id=resolution.id, assignment_id=work.id))
    letter.status = LetterStatus.IN_WORK
    letter.closed_at = None


def on_assignment_changed(session: Session, event: events.AssignmentChanged) -> None:
    letter = session.scalars(
        select(Letter)
        .join(Resolution, Resolution.letter_id == Letter.id)
        .join(ResolutionAssignment, ResolutionAssignment.resolution_id == Resolution.id)
        .where(ResolutionAssignment.assignment_id == event.assignment_id)
    ).one_or_none()
    if letter is None:
        return
    statuses = {row.status for row in work_of(session, [letter.id])[letter.id]}
    if statuses & set(ACTIVE):
        letter.status = LetterStatus.IN_WORK
        letter.closed_at = None
    elif AssignmentStatus.ACCEPTED in statuses:
        letter.status = LetterStatus.DONE
        letter.closed_at = clock.utc_now()
    else:
        letter.status = LetterStatus.REGISTERED
        letter.closed_at = None

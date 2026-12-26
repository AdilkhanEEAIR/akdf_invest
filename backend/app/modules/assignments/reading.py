from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel
from sqlalchemy import ColumnElement, and_, func, or_, select
from sqlalchemy.orm import Session

from app.core import clock
from app.core.errors import AppError
from app.core.pagination import PageParams
from app.core.workdays import local_date
from app.modules.applications.public import visible_facts
from app.modules.assignments.models import Assignment, AssignmentStatus
from app.modules.rules.public import active_profile
from app.modules.users.public import (
    UserRead,
    UserRole,
    active_staff,
    full_names,
    instead_of,
    replaced_by,
    substitutes_of,
)

STAFF = (UserRole.ANALYST, UserRole.BOARD, UserRole.ADMIN)
WORKING = (AssignmentStatus.OPEN, AssignmentStatus.RETURNED)
ACTIVE = (*WORKING, AssignmentStatus.DONE)

Box = Literal["mine", "given"]
State = Literal["active", "closed"]


class AssignedApplication(BaseModel):
    id: UUID
    title: str | None
    number: str | None


class AssignmentRead(BaseModel):
    id: UUID
    text: str
    due_on: date
    status: AssignmentStatus
    is_overdue: bool
    author_name: str
    assignee_name: str
    instead_of: str | None
    done_by_name: str | None
    report: str | None
    note: str | None
    application: AssignedApplication | None
    created_at: datetime
    done_at: datetime | None
    closed_at: datetime | None
    can_finish: bool
    can_judge: bool
    can_cancel: bool


class AssignmentPage(BaseModel):
    items: list[AssignmentRead]
    page: int
    page_size: int
    total: int
    waiting: int


class PersonRead(BaseModel):
    id: UUID
    full_name: str
    role: UserRole
    substitute_name: str | None


class PeopleList(BaseModel):
    items: list[PersonRead]


def late_condition(day: date) -> ColumnElement[bool]:
    return and_(Assignment.status.in_(WORKING), Assignment.due_on < day)


def is_late(row: Assignment, day: date) -> bool:
    return row.status in WORKING and row.due_on < day


def today(session: Session) -> date:
    return local_date(clock.utc_now(), active_profile(session).config.utc_offset_hours)


def check_staff(user: UserRead) -> None:
    if user.role not in STAFF:
        raise AppError("auth.forbidden", 403)


def people(session: Session, user: UserRead) -> PeopleList:
    check_staff(user)
    rows = [row for row in active_staff(session, STAFF) if row.id != user.id]
    substitutes = substitutes_of(session, [row.id for row in rows])
    names = full_names(session, set(substitutes.values()))
    return PeopleList(
        items=[
            PersonRead(
                id=row.id,
                full_name=row.full_name,
                role=row.role,
                substitute_name=names.get(substitutes[row.id]) if row.id in substitutes else None,
            )
            for row in rows
        ]
    )


def _is_doer(session: Session, user: UserRead) -> ColumnElement[bool]:
    return and_(
        Assignment.assignee_id.in_([user.id, *replaced_by(session, user.id)]),
        Assignment.author_id != user.id,
    )


def is_doer(session: Session, user: UserRead, row: Assignment) -> bool:
    if row.assignee_id == user.id:
        return True
    return row.author_id != user.id and bool(instead_of(session, user.id, row.assignee_id))


def visible(session: Session, user: UserRead, assignment_id: UUID) -> Assignment:
    check_staff(user)
    row = session.get(Assignment, assignment_id)
    if row is None or not (row.author_id == user.id or is_doer(session, user, row)):
        raise AppError("resource.not_found", 404)
    return row


def _application(session: Session, user: UserRead, row: Assignment) -> AssignedApplication | None:
    if row.application_id is None:
        return None
    facts = visible_facts(session, user, row.application_id)
    if facts is None:
        return None
    return AssignedApplication(id=facts.id, title=facts.title, number=facts.number)


def read_many(session: Session, user: UserRead, rows: list[Assignment]) -> list[AssignmentRead]:
    people_ids = {
        user_id
        for row in rows
        for user_id in (row.author_id, row.assignee_id, row.done_by_id)
        if user_id is not None
    }
    names = full_names(session, people_ids)
    day = today(session)
    replaced = replaced_by(session, user.id)
    return [
        AssignmentRead(
            id=row.id,
            text=row.text,
            due_on=row.due_on,
            status=AssignmentStatus(row.status),
            is_overdue=is_late(row, day),
            author_name=names.get(row.author_id, ""),
            assignee_name=names.get(row.assignee_id, ""),
            instead_of=replaced.get(row.assignee_id) if row.author_id != user.id else None,
            done_by_name=names.get(row.done_by_id) if row.done_by_id else None,
            report=row.report,
            note=row.note,
            application=_application(session, user, row),
            created_at=row.created_at,
            done_at=row.done_at,
            closed_at=row.closed_at,
            can_finish=row.status in WORKING and is_doer(session, user, row),
            can_judge=row.status == AssignmentStatus.DONE and row.author_id == user.id,
            can_cancel=row.status in ACTIVE and row.author_id == user.id,
        )
        for row in rows
    ]


def _waiting(session: Session, user: UserRead) -> int:
    query = select(func.count(Assignment.id)).where(
        or_(
            and_(_is_doer(session, user), Assignment.status.in_(WORKING)),
            and_(Assignment.author_id == user.id, Assignment.status == AssignmentStatus.DONE),
        )
    )
    return session.scalar(query) or 0


def list_assignments(
    session: Session, user: UserRead, box: Box, state: State, pagination: PageParams
) -> AssignmentPage:
    check_staff(user)
    query = select(Assignment).where(
        _is_doer(session, user) if box == "mine" else Assignment.author_id == user.id,
        Assignment.status.in_(ACTIVE) if state == "active" else Assignment.status.not_in(ACTIVE),
    )
    total = session.scalar(select(func.count()).select_from(query.subquery())) or 0
    order = (
        (Assignment.due_on, Assignment.created_at)
        if state == "active"
        else (Assignment.closed_at.desc(), Assignment.created_at)
    )
    rows = session.scalars(
        query.order_by(*order).offset(pagination.offset).limit(pagination.page_size)
    )
    return AssignmentPage(
        items=read_many(session, user, list(rows)),
        page=pagination.page,
        page_size=pagination.page_size,
        total=total,
        waiting=_waiting(session, user),
    )

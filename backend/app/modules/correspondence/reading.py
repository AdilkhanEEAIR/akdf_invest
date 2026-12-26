from dataclasses import dataclass
from datetime import date, datetime
from uuid import UUID

from pydantic import BaseModel
from sqlalchemy import ColumnElement, and_, func, or_, select
from sqlalchemy.orm import Session

from app.core import clock
from app.core.errors import AppError
from app.core.pagination import PageParams
from app.core.workdays import local_date
from app.modules.applications.public import visible_facts
from app.modules.assignments.public import Assignment, is_late
from app.modules.audit.public import AuditActor, AuditEvent, record
from app.modules.correspondence.approval_chain import (
    LetterApprovalRead,
    approvals_of,
    current_approval,
    is_my_turn,
    read_approvals,
    waits_for,
)
from app.modules.correspondence.models import Letter, LetterDirection, LetterStatus
from app.modules.correspondence.resolutions import (
    ResolutionRead,
    has_late_work,
    nearest_due,
    resolutions_of,
    work_of,
)
from app.modules.rules.public import active_profile
from app.modules.users.public import UserRead, UserRole, full_names

REGISTRARS = (UserRole.ANALYST, UserRole.ADMIN)
READERS = (*REGISTRARS, UserRole.BOARD)
OPEN_INCOMING = (LetterStatus.REGISTERED, LetterStatus.IN_WORK)
OPEN_OUTGOING = (LetterStatus.DRAFT, LetterStatus.ON_APPROVAL, LetterStatus.APPROVED)
EDITABLE = (*OPEN_INCOMING, *OPEN_OUTGOING)


class LetterItem(BaseModel):
    id: UUID
    direction: LetterDirection
    number: str | None
    registered_on: date | None
    counterparty: str
    subject: str
    status: LetterStatus
    due_on: date | None
    is_overdue: bool
    created_at: datetime


class LetterPage(BaseModel):
    items: list[LetterItem]
    page: int
    page_size: int
    total: int
    waiting: int


class LinkedApplication(BaseModel):
    id: UUID
    title: str | None
    number: str | None


class LinkedLetter(BaseModel):
    id: UUID
    number: str | None
    subject: str
    status: LetterStatus


class LetterRead(LetterItem):
    body: str | None
    their_number: str | None
    their_date: date | None
    note: str | None
    file_name: str | None
    revision: int
    created_by: str
    application: LinkedApplication | None
    reply_to: LinkedLetter | None
    replies: list[LinkedLetter]
    resolutions: list[ResolutionRead]
    approvals: list[LetterApprovalRead]
    past_approvals: list[LetterApprovalRead]
    can_edit: bool
    can_file: bool
    can_resolve: bool
    can_send: bool
    can_decide: bool
    can_mark_sent: bool
    can_cancel: bool
    can_reply: bool


@dataclass(frozen=True)
class LetterFilters:
    direction: LetterDirection | None = None
    status: LetterStatus | None = None
    q: str = ""
    waiting: bool = False
    overdue: bool = False


def today(session: Session) -> date:
    return local_date(clock.utc_now(), active_profile(session).config.utc_offset_hours)


def check_reader(user: UserRead) -> None:
    if user.role not in READERS:
        raise AppError("auth.forbidden", 403)


def visible_letter(session: Session, user: UserRead, letter_id: UUID) -> Letter:
    check_reader(user)
    letter = session.get(Letter, letter_id)
    if letter is None:
        raise AppError("resource.not_found", 404)
    return letter


def registrar_letter(
    session: Session, user: UserRead, letter_id: UUID, statuses: tuple[LetterStatus, ...]
) -> Letter:
    if user.role not in REGISTRARS:
        raise AppError("auth.forbidden", 403)
    letter = visible_letter(session, user, letter_id)
    if letter.status not in statuses:
        raise AppError("letter.closed", 409)
    return letter


def log(session: Session, user: UserRead, letter: Letter, action: str, **more: object) -> None:
    session.flush()
    details = {"direction": letter.direction, "number": letter.number, **more}
    record(
        session,
        AuditActor(role=user.role, user_id=user.id),
        AuditEvent(f"letter.{action}", "letter", letter.id, details),
    )


def _waiting(session: Session, user: UserRead) -> ColumnElement[bool]:
    own = (
        Letter.status == LetterStatus.REGISTERED
        if user.role == UserRole.BOARD
        else and_(Letter.status == LetterStatus.APPROVED, Letter.created_by_id == user.id)
    )
    return or_(own, waits_for(session, user))


def _item(letter: Letter, work: list[Assignment], day: date) -> LetterItem:
    return LetterItem(
        id=letter.id,
        direction=LetterDirection(letter.direction),
        number=letter.number,
        registered_on=letter.registered_on,
        counterparty=letter.counterparty,
        subject=letter.subject,
        status=LetterStatus(letter.status),
        due_on=nearest_due(work),
        is_overdue=any(is_late(row, day) for row in work),
        created_at=letter.created_at,
    )


def _linked(letter: Letter) -> LinkedLetter:
    return LinkedLetter(
        id=letter.id,
        number=letter.number,
        subject=letter.subject,
        status=LetterStatus(letter.status),
    )


def _application(session: Session, user: UserRead, letter: Letter) -> LinkedApplication | None:
    if letter.application_id is None:
        return None
    facts = visible_facts(session, user, letter.application_id)
    if facts is None:
        return None
    return LinkedApplication(id=facts.id, title=facts.title, number=facts.number)


def read_letter(session: Session, user: UserRead, letter: Letter) -> LetterRead:
    source = session.get(Letter, letter.reply_to_id) if letter.reply_to_id else None
    replies = session.scalars(
        select(Letter).where(Letter.reply_to_id == letter.id).order_by(Letter.created_at)
    )
    registrar = user.role in REGISTRARS
    approvals = approvals_of(session, letter)
    day = today(session)
    resolvable = {LetterStatus.REGISTERED, LetterStatus.IN_WORK, LetterStatus.DONE}
    return LetterRead(
        **_item(letter, work_of(session, [letter.id])[letter.id], day).model_dump(),
        body=letter.body,
        their_number=letter.their_number,
        their_date=letter.their_date,
        note=letter.note,
        file_name=letter.file_name,
        revision=letter.revision,
        created_by=full_names(session, {letter.created_by_id}).get(letter.created_by_id, ""),
        application=_application(session, user, letter),
        reply_to=_linked(source) if source else None,
        replies=[_linked(row) for row in replies],
        resolutions=resolutions_of(session, letter, day),
        approvals=read_approvals(
            session, [row for row in approvals if row.revision == letter.revision]
        ),
        past_approvals=read_approvals(
            session, [row for row in approvals if row.revision != letter.revision]
        ),
        can_edit=registrar and letter.status in EDITABLE,
        can_file=registrar and letter.status == LetterStatus.REGISTERED,
        can_resolve=user.role == UserRole.BOARD and letter.status in resolvable,
        can_send=registrar and letter.status == LetterStatus.DRAFT,
        can_decide=is_my_turn(session, user, current_approval(session, letter)),
        can_mark_sent=registrar and letter.status == LetterStatus.APPROVED,
        can_cancel=registrar and letter.status in OPEN_OUTGOING,
        can_reply=registrar and letter.direction == LetterDirection.INCOMING,
    )


def _like(value: str) -> str:
    escaped = value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return f"%{escaped}%"


def list_letters(
    session: Session, user: UserRead, filters: LetterFilters, pagination: PageParams
) -> LetterPage:
    check_reader(user)
    query = select(Letter)
    if filters.direction is not None:
        query = query.where(Letter.direction == filters.direction)
    if filters.status is not None:
        query = query.where(Letter.status == filters.status)
    if words := filters.q.strip():
        columns = (Letter.number, Letter.their_number, Letter.counterparty, Letter.subject)
        query = query.where(or_(*(column.ilike(_like(words), escape="\\") for column in columns)))
    day = today(session)
    if filters.overdue:
        query = query.where(has_late_work(day))
    if filters.waiting:
        query = query.where(_waiting(session, user))
    total = session.scalar(select(func.count()).select_from(query.subquery())) or 0
    rows = session.scalars(
        query.order_by(Letter.created_at.desc(), Letter.id)
        .offset(pagination.offset)
        .limit(pagination.page_size)
    ).all()
    work = work_of(session, [row.id for row in rows])
    return LetterPage(
        items=[_item(row, work[row.id], day) for row in rows],
        page=pagination.page,
        page_size=pagination.page_size,
        total=total,
        waiting=session.scalar(select(func.count(Letter.id)).where(_waiting(session, user))) or 0,
    )

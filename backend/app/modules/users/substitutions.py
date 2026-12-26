from collections.abc import Collection, Sequence
from datetime import date, timedelta
from enum import StrEnum
from uuid import UUID

from pydantic import BaseModel, ConfigDict
from sqlalchemy import Select, or_, select
from sqlalchemy.orm import Session, aliased

from app.core import clock
from app.core.errors import AppError, ErrorDetail
from app.core.workdays import end_of_day, local_date
from app.modules.audit.public import AuditActor, AuditEvent, record
from app.modules.users.models import NotificationType, Substitution, User, UserRole
from app.modules.users.notification_service import notify
from app.modules.users.replacing import now_active
from app.modules.users.repository import UserRepository
from app.modules.users.schemas import UserRead

ROLES = (UserRole.ANALYST, UserRole.BOARD, UserRole.ADMIN)
LONGEST_DAYS = 90


class SubstitutionState(StrEnum):
    PLANNED = "planned"
    ACTIVE = "active"
    FINISHED = "finished"
    CANCELLED = "cancelled"


class SubstitutionCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    substitute_id: UUID
    starts_on: date
    ends_on: date


class SubstitutionRead(BaseModel):
    id: UUID
    substitute_id: UUID
    substitute_name: str
    starts_on: date
    ends_on: date
    state: SubstitutionState


class ReplacedPerson(BaseModel):
    full_name: str
    ends_on: date


class Colleague(BaseModel):
    id: UUID
    full_name: str


class SubstitutionList(BaseModel):
    items: list[SubstitutionRead]
    replacing: list[ReplacedPerson]
    people: list[Colleague]


def _state(row: Substitution) -> SubstitutionState:
    now = clock.utc_now()
    if row.cancelled_at is not None:
        return SubstitutionState.CANCELLED
    if row.ends_at < now:
        return SubstitutionState.FINISHED
    return SubstitutionState.ACTIVE if row.starts_at <= now else SubstitutionState.PLANNED


def _read(rows: Sequence[Substitution], names: dict[UUID, str]) -> list[SubstitutionRead]:
    return [
        SubstitutionRead(
            id=row.id,
            substitute_id=row.substitute_id,
            substitute_name=names.get(row.substitute_id, ""),
            starts_on=row.starts_on,
            ends_on=row.ends_on,
            state=_state(row),
        )
        for row in rows
    ]


def _member(session: Session, user_id: UUID) -> User:
    user = session.get(User, user_id)
    if user is None:
        raise AppError("resource.not_found", 404)
    if user.role not in ROLES:
        raise AppError("auth.forbidden", 403)
    return user


def _colleagues(user: User) -> Select[User]:
    return (
        select(User)
        .where(User.role == user.role, User.is_active.is_(True), User.id != user.id)
        .order_by(User.full_name)
    )


def list_substitutions(session: Session, user_id: UUID) -> SubstitutionList:
    user = _member(session, user_id)
    rows = session.scalars(
        select(Substitution)
        .where(Substitution.user_id == user.id)
        .order_by(Substitution.starts_on.desc(), Substitution.created_at.desc())
    ).all()
    names = UserRepository(session).full_names({row.substitute_id for row in rows})
    absent = aliased(User)
    replacing = session.execute(
        select(absent.full_name, Substitution.ends_on)
        .join(absent, absent.id == Substitution.user_id)
        .where(Substitution.substitute_id == user.id, absent.role == user.role, *now_active())
        .order_by(absent.full_name)
    )
    return SubstitutionList(
        items=_read(rows, names),
        replacing=[ReplacedPerson(full_name=name, ends_on=day) for name, day in replacing],
        people=[
            Colleague(id=row.id, full_name=row.full_name)
            for row in session.scalars(_colleagues(user))
        ],
    )


def _refuse(field: str, code: str) -> AppError:
    detail = ErrorDetail(field=field, code=code, message=code)
    return AppError("validation.failed", 422, details=[detail])


def _crossing(
    session: Session, people: Collection[UUID], data: SubstitutionCreate
) -> list[Substitution]:
    return list(
        session.scalars(
            select(Substitution).where(
                Substitution.cancelled_at.is_(None),
                Substitution.starts_on <= data.ends_on,
                Substitution.ends_on >= data.starts_on,
                or_(Substitution.user_id.in_(people), Substitution.substitute_id.in_(people)),
            )
        )
    )


def _check(session: Session, user: User, data: SubstitutionCreate, today: date) -> None:
    if data.substitute_id not in {row.id for row in session.scalars(_colleagues(user))}:
        raise _refuse("substitute_id", "invalid")
    if data.starts_on < today:
        raise _refuse("starts_on", "in_past")
    if data.ends_on < data.starts_on:
        raise _refuse("ends_on", "before_start")
    if (data.ends_on - data.starts_on).days >= LONGEST_DAYS:
        raise _refuse("ends_on", "too_long")
    for row in _crossing(session, (user.id, data.substitute_id), data):
        if row.user_id == user.id:
            raise _refuse("starts_on", "overlap")
        if row.substitute_id == user.id:
            raise _refuse("starts_on", "busy")
        if row.user_id == data.substitute_id:
            raise _refuse("substitute_id", "busy")


def _log(session: Session, actor: UserRead, row: Substitution, action: str) -> None:
    record(
        session,
        AuditActor(role=actor.role, user_id=actor.id),
        AuditEvent(
            action,
            "user",
            row.user_id,
            {
                "substitute_id": str(row.substitute_id),
                "starts_on": row.starts_on.isoformat(),
                "ends_on": row.ends_on.isoformat(),
            },
        ),
    )


def create_substitution(
    session: Session,
    actor: UserRead,
    user_id: UUID,
    data: SubstitutionCreate,
    utc_offset_hours: int,
) -> SubstitutionRead:
    user = _member(session, user_id)
    _check(session, user, data, local_date(clock.utc_now(), utc_offset_hours))
    row = Substitution(
        user_id=user.id,
        substitute_id=data.substitute_id,
        starts_on=data.starts_on,
        ends_on=data.ends_on,
        starts_at=end_of_day(data.starts_on - timedelta(days=1), utc_offset_hours)
        + timedelta(seconds=1),
        ends_at=end_of_day(data.ends_on, utc_offset_hours),
        created_by_id=actor.id,
    )
    session.add(row)
    session.flush()
    notify(
        session,
        [row.substitute_id],
        NotificationType.SUBSTITUTION_SET,
        None,
        {
            "title": user.full_name,
            "starts_on": data.starts_on.isoformat(),
            "ends_on": data.ends_on.isoformat(),
        },
    )
    _log(session, actor, row, "substitution.created")
    session.commit()
    return _read([row], UserRepository(session).full_names({row.substitute_id}))[0]


def cancel_substitution(
    session: Session, actor: UserRead, user_id: UUID, substitution_id: UUID
) -> SubstitutionRead:
    row = session.get(Substitution, substitution_id)
    if row is None or row.user_id != user_id:
        raise AppError("resource.not_found", 404)
    if _state(row) not in {SubstitutionState.PLANNED, SubstitutionState.ACTIVE}:
        raise AppError("resource.conflict", 409)
    row.cancelled_at = clock.utc_now()
    _log(session, actor, row, "substitution.cancelled")
    session.commit()
    names: dict[UUID, str] = UserRepository(session).full_names({row.substitute_id})
    return _read([row], names)[0]

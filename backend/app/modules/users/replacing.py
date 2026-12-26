from collections.abc import Iterable
from uuid import UUID

from sqlalchemy import ColumnElement, select
from sqlalchemy.orm import Session, aliased

from app.core import clock
from app.modules.users.models import Substitution, User


def now_active() -> tuple[ColumnElement[bool], ...]:
    now = clock.utc_now()
    return (
        Substitution.cancelled_at.is_(None),
        Substitution.starts_at <= now,
        Substitution.ends_at >= now,
    )


def replaced_by(session: Session, user_id: UUID) -> dict[UUID, str]:
    absent, substitute = aliased(User), aliased(User)
    query = (
        select(absent.id, absent.full_name)
        .select_from(Substitution)
        .join(absent, absent.id == Substitution.user_id)
        .join(substitute, substitute.id == Substitution.substitute_id)
        .where(
            Substitution.substitute_id == user_id,
            absent.role == substitute.role,
            *now_active(),
        )
    )
    return {row[0]: row[1] for row in session.execute(query)}


def substitutes_of(session: Session, user_ids: Iterable[UUID]) -> dict[UUID, UUID]:
    absent, substitute = aliased(User), aliased(User)
    query = (
        select(absent.id, substitute.id)
        .select_from(Substitution)
        .join(absent, absent.id == Substitution.user_id)
        .join(substitute, substitute.id == Substitution.substitute_id)
        .where(
            absent.id.in_(set(user_ids)),
            substitute.is_active.is_(True),
            absent.role == substitute.role,
            *now_active(),
        )
    )
    return {row[0]: row[1] for row in session.execute(query)}


def instead_of(session: Session, user_id: UUID | None, responsible: UUID | None) -> UUID | None:
    if user_id is None or responsible is None or user_id == responsible:
        return None
    return responsible if responsible in replaced_by(session, user_id) else None

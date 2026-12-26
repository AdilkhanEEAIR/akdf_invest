from collections import defaultdict
from datetime import date
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import clock
from app.core.errors import AppError, ErrorDetail
from app.modules.portfolio.access import today
from app.modules.portfolio.models import PortfolioProject, Tranche, TrancheStatus
from app.modules.portfolio.notices import notify_board, notify_company, notify_staff
from app.modules.portfolio.tranches import (
    TrancheRead,
    blockers_of,
    changeable,
    finish,
    project_tranches,
)
from app.modules.users.public import NotificationType, UserRead, UserRole

SETTLED = (TrancheStatus.PAID, TrancheStatus.REJECTED)


class TrancheDecide(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    approve: bool
    note: str | None = Field(default=None, max_length=2000)


class TranchePay(BaseModel):
    model_config = ConfigDict(extra="forbid")

    paid_on: date


def released_amounts(session: Session, project_ids: list[UUID]) -> dict[UUID, int]:
    query = (
        select(Tranche.project_id, func.sum(Tranche.amount))
        .where(Tranche.project_id.in_(project_ids), Tranche.status == TrancheStatus.PAID)
        .group_by(Tranche.project_id)
    )
    found: dict[UUID, int] = defaultdict(int)
    for project_id, amount in session.execute(query):
        found[project_id] = int(amount)
    return found


def _tell(session: Session, project: PortfolioProject, kind: NotificationType) -> None:
    notify_company(session, project, kind, project.title)
    notify_staff(session, project, kind, project.title)


def request_tranche(session: Session, user: UserRead, tranche_id: UUID) -> TrancheRead:
    tranche, project = changeable(
        session, user, tranche_id, (UserRole.APPLICANT, UserRole.ANALYST), TrancheStatus.PLANNED
    )
    earlier = (
        row for row in project_tranches(session, project.id) if row.position < tranche.position
    )
    if any(row.status not in SETTLED for row in earlier):
        raise AppError("tranche.previous_not_paid", 409)
    tranche.status = TrancheStatus.REQUESTED
    tranche.requested_at = clock.utc_now()
    notify_board(session, project, NotificationType.TRANCHE_REQUESTED, project.title)
    return finish(session, user, tranche, "requested")


def decide_tranche(
    session: Session, user: UserRead, tranche_id: UUID, data: TrancheDecide
) -> TrancheRead:
    tranche, project = changeable(
        session, user, tranche_id, (UserRole.BOARD,), TrancheStatus.REQUESTED
    )
    if data.approve:
        blockers = blockers_of(session, tranche)
        if blockers:
            details = [
                ErrorDetail(field="conditions", code="open", message=title) for title in blockers
            ]
            raise AppError("tranche.conditions_open", 409, details=details)
    elif not data.note:
        detail = ErrorDetail(field="note", code="required", message="required")
        raise AppError("validation.failed", 422, details=[detail])
    tranche.status = TrancheStatus.APPROVED if data.approve else TrancheStatus.REJECTED
    tranche.note = data.note
    tranche.decided_at = clock.utc_now()
    tranche.decided_by_id = user.id
    kind = NotificationType.TRANCHE_APPROVED if data.approve else NotificationType.TRANCHE_REJECTED
    _tell(session, project, kind)
    return finish(session, user, tranche, tranche.status)


def pay_tranche(
    session: Session, user: UserRead, tranche_id: UUID, data: TranchePay
) -> TrancheRead:
    tranche, project = changeable(
        session, user, tranche_id, (UserRole.ANALYST,), TrancheStatus.APPROVED
    )
    if not project.investment_date <= data.paid_on <= today(session):
        detail = ErrorDetail(field="paid_on", code="out_of_range", message="out of range")
        raise AppError("validation.failed", 422, details=[detail])
    tranche.paid_on = data.paid_on
    tranche.status = TrancheStatus.PAID
    _tell(session, project, NotificationType.TRANCHE_PAID)
    return finish(session, user, tranche, "paid")

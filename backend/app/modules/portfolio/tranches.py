from datetime import date
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.core.errors import AppError, ErrorDetail
from app.modules.audit.public import AuditEvent, record
from app.modules.portfolio.access import active_project, actor, visible_project
from app.modules.portfolio.models import (
    Obligation,
    ObligationKind,
    PortfolioProject,
    Tranche,
    TrancheCondition,
    TrancheStatus,
)
from app.modules.portfolio.obligations import CLOSED, project_obligations
from app.modules.users.public import UserRead, UserRole, full_names

WAITING = (TrancheStatus.PLANNED, TrancheStatus.REQUESTED)


class TrancheWrite(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    amount: int = Field(gt=0, le=1_000_000_000)
    purpose: str = Field(min_length=3, max_length=500)
    planned_on: date
    obligation_ids: list[UUID] = Field(default_factory=list, max_length=50)


class ConditionRead(BaseModel):
    id: UUID
    title: str
    closed: bool


class TrancheRead(BaseModel):
    id: UUID
    project_id: UUID
    position: int
    amount: int
    purpose: str
    planned_on: date
    status: TrancheStatus
    note: str | None
    decided_by: str | None
    paid_on: date | None
    conditions: list[ConditionRead]
    blockers: list[str]


class TrancheList(BaseModel):
    items: list[TrancheRead]
    approved_amount: int
    planned_amount: int
    released_amount: int


def project_tranches(session: Session, project_id: UUID) -> list[Tranche]:
    query = select(Tranche).where(Tranche.project_id == project_id).order_by(Tranche.position)
    return list(session.scalars(query))


def _linked(session: Session, tranche_id: UUID) -> set[UUID]:
    query = select(TrancheCondition.obligation_id).where(TrancheCondition.tranche_id == tranche_id)
    return set(session.scalars(query))


def open_conditions(
    tranche: Tranche, linked: set[UUID], obligations: list[Obligation]
) -> list[str]:
    if tranche.status not in WAITING:
        return []
    return [
        item.title
        for item in obligations
        if item.status not in CLOSED
        and (item.kind == ObligationKind.BEFORE_FUNDING or item.id in linked)
    ]


def _reads(session: Session, user: UserRead, tranches: list[Tranche]) -> list[TrancheRead]:
    if not tranches:
        return []
    obligations = project_obligations(session, tranches[0].project_id)
    names = full_names(session, {row.decided_by_id for row in tranches if row.decided_by_id})
    staff = user.role != UserRole.APPLICANT
    found = []
    for row in tranches:
        linked = _linked(session, row.id)
        found.append(
            TrancheRead(
                id=row.id,
                project_id=row.project_id,
                position=row.position,
                amount=row.amount,
                purpose=row.purpose,
                planned_on=row.planned_on,
                status=TrancheStatus(row.status),
                note=row.note,
                decided_by=names.get(row.decided_by_id) if staff and row.decided_by_id else None,
                paid_on=row.paid_on,
                conditions=[
                    ConditionRead(id=item.id, title=item.title, closed=item.status in CLOSED)
                    for item in obligations
                    if item.id in linked
                ],
                blockers=open_conditions(row, linked, obligations),
            )
        )
    return found


def blockers_of(session: Session, tranche: Tranche) -> list[str]:
    linked = _linked(session, tranche.id)
    return open_conditions(tranche, linked, project_obligations(session, tranche.project_id))


def list_tranches(session: Session, user: UserRead, project_id: UUID) -> TrancheList:
    project = visible_project(session, user, project_id)
    tranches = project_tranches(session, project.id)
    return TrancheList(
        items=_reads(session, user, tranches),
        approved_amount=project.invested_amount,
        planned_amount=_total(tranches),
        released_amount=sum(row.amount for row in tranches if row.status == TrancheStatus.PAID),
    )


def _total(tranches: list[Tranche]) -> int:
    return sum(row.amount for row in tranches if row.status != TrancheStatus.REJECTED)


def finish(session: Session, user: UserRead, tranche: Tranche, action: str) -> TrancheRead:
    details = {"project_id": str(tranche.project_id), "position": tranche.position}
    record(session, actor(user), AuditEvent(f"tranche.{action}", "tranche", tranche.id, details))
    session.commit()
    return _reads(session, user, [tranche])[0]


def _check_write(
    session: Session, project: PortfolioProject, data: TrancheWrite, current: UUID | None = None
) -> None:
    others = [row for row in project_tranches(session, project.id) if row.id != current]
    if _total(others) + data.amount > project.invested_amount:
        raise AppError(
            "tranche.over_approved",
            409,
            params={"left": project.invested_amount - _total(others)},
        )
    known = {row.id for row in project_obligations(session, project.id)}
    if not known.issuperset(data.obligation_ids):
        detail = ErrorDetail(field="obligation_ids", code="invalid", message="invalid")
        raise AppError("validation.failed", 422, details=[detail])


def _link(session: Session, tranche: Tranche, obligation_ids: list[UUID]) -> None:
    session.execute(delete(TrancheCondition).where(TrancheCondition.tranche_id == tranche.id))
    session.add_all(
        TrancheCondition(tranche_id=tranche.id, obligation_id=obligation_id)
        for obligation_id in dict.fromkeys(obligation_ids)
    )
    session.flush()


def create_tranche(
    session: Session, user: UserRead, project_id: UUID, data: TrancheWrite
) -> TrancheRead:
    project = active_project(session, user, project_id, (UserRole.ANALYST,))
    _check_write(session, project, data)
    earlier = project_tranches(session, project.id)
    tranche = Tranche(
        project_id=project.id,
        position=earlier[-1].position + 1 if earlier else 1,
        **data.model_dump(exclude={"obligation_ids"}),
    )
    session.add(tranche)
    session.flush()
    _link(session, tranche, data.obligation_ids)
    return finish(session, user, tranche, "planned")


def changeable(
    session: Session,
    user: UserRead,
    tranche_id: UUID,
    roles: tuple[UserRole, ...],
    status: TrancheStatus,
) -> tuple[Tranche, PortfolioProject]:
    tranche = session.get(Tranche, tranche_id)
    if tranche is None:
        raise AppError("resource.not_found", 404)
    project = active_project(session, user, tranche.project_id, roles)
    if tranche.status != status:
        raise AppError("resource.conflict", 409)
    return tranche, project


def update_tranche(
    session: Session, user: UserRead, tranche_id: UUID, data: TrancheWrite
) -> TrancheRead:
    tranche, project = changeable(
        session, user, tranche_id, (UserRole.ANALYST,), TrancheStatus.PLANNED
    )
    _check_write(session, project, data, tranche.id)
    for name, value in data.model_dump(exclude={"obligation_ids"}).items():
        setattr(tranche, name, value)
    _link(session, tranche, data.obligation_ids)
    return finish(session, user, tranche, "changed")


def delete_tranche(session: Session, user: UserRead, tranche_id: UUID) -> None:
    tranche, _ = changeable(session, user, tranche_id, (UserRole.ANALYST,), TrancheStatus.PLANNED)
    _link(session, tranche, [])
    details = {"project_id": str(tranche.project_id), "position": tranche.position}
    record(session, actor(user), AuditEvent("tranche.deleted", "tranche", tranche.id, details))
    session.delete(tranche)
    session.commit()

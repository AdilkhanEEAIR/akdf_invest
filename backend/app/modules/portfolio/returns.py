from datetime import date
from enum import StrEnum
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.core.errors import AppError, ErrorDetail
from app.core.returns import dated_rate
from app.modules.audit.public import AuditEvent, record
from app.modules.portfolio.access import STAFF, active_project, actor, staff_project, today
from app.modules.portfolio.models import (
    CashflowKind,
    ExitPayment,
    ExitPlan,
    ExitWay,
    PortfolioProject,
    ProjectCashflow,
    ProjectStatus,
    TrancheStatus,
)
from app.modules.portfolio.tranches import project_tranches
from app.modules.users.public import UserRead, UserRole

LIMIT = 1_000_000_000_000
MAX_PAYMENTS = 60


class Basis(StrEnum):
    ACTUAL = "actual"
    ESTIMATE = "estimate"
    NONE = "none"


class CashflowWrite(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    paid_on: date
    amount: int = Field(gt=0, le=LIMIT)
    kind: CashflowKind
    note: str | None = Field(default=None, max_length=500)


class PaymentWrite(BaseModel):
    model_config = ConfigDict(extra="forbid", from_attributes=True)

    due_on: date
    amount: int = Field(gt=0, le=LIMIT)


class ExitPlanWrite(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    way: ExitWay
    planned_on: date
    note: str | None = Field(default=None, max_length=2000)
    payments: list[PaymentWrite] = Field(max_length=MAX_PAYMENTS)


class CashflowRead(BaseModel):
    id: UUID | None
    paid_on: date
    amount: int
    kind: CashflowKind
    note: str | None


class ExitPlanRead(BaseModel):
    way: ExitWay
    planned_on: date
    note: str | None
    payments: list[PaymentWrite]


class Returns(BaseModel):
    basis: Basis
    invested: int
    received: int
    expected: int
    moic: float | None
    irr_percent: float | None
    has_tranches: bool
    cashflows: list[CashflowRead]
    plan: ExitPlanRead | None


class ProjectReturns(BaseModel):
    project_id: UUID
    title: str
    status: ProjectStatus
    basis: Basis
    invested: int
    received: int
    moic: float | None
    irr_percent: float | None


class PortfolioReturns(BaseModel):
    items: list[ProjectReturns]


def _invested(session: Session, project_id: UUID) -> tuple[list[CashflowRead], bool]:
    tranches = project_tranches(session, project_id)
    paid = [
        CashflowRead(
            id=None,
            paid_on=tranche.paid_on,
            amount=tranche.amount,
            kind=CashflowKind.INVESTMENT,
            note=tranche.purpose,
        )
        for tranche in tranches
        if tranche.status == TrancheStatus.PAID and tranche.paid_on is not None
    ]
    return paid, bool(tranches)


def _flows(session: Session, project_id: UUID) -> tuple[list[CashflowRead], bool]:
    paid, has_tranches = _invested(session, project_id)
    rows = session.scalars(
        select(ProjectCashflow).where(ProjectCashflow.project_id == project_id)
    ).all()
    manual = [
        CashflowRead(
            id=row.id,
            paid_on=row.paid_on,
            amount=row.amount,
            kind=CashflowKind(row.kind),
            note=row.note,
        )
        for row in rows
        if not (paid and row.kind == CashflowKind.INVESTMENT)
    ]
    return sorted(paid + manual, key=lambda flow: flow.paid_on), has_tranches


def _plan(session: Session, project_id: UUID) -> ExitPlanRead | None:
    plan = session.scalars(select(ExitPlan).where(ExitPlan.project_id == project_id)).first()
    if plan is None:
        return None
    payments = session.scalars(
        select(ExitPayment).where(ExitPayment.plan_id == plan.id).order_by(ExitPayment.position)
    )
    return ExitPlanRead(
        way=ExitWay(plan.way),
        planned_on=plan.planned_on,
        note=plan.note,
        payments=[PaymentWrite.model_validate(payment) for payment in payments],
    )


def _signed(flow: CashflowRead) -> int:
    return -flow.amount if flow.kind == CashflowKind.INVESTMENT else flow.amount


def calculate(session: Session, project: PortfolioProject) -> Returns:
    flows, has_tranches = _flows(session, project.id)
    plan = _plan(session, project.id)
    exited = project.status == ProjectStatus.EXITED
    day = today(session)
    future = (
        [payment for payment in plan.payments if payment.due_on > day]
        if plan and not exited
        else []
    )
    invested = sum(flow.amount for flow in flows if flow.kind == CashflowKind.INVESTMENT)
    received = sum(flow.amount for flow in flows if flow.kind != CashflowKind.INVESTMENT)
    expected = sum(payment.amount for payment in future)
    basis = Basis.ACTUAL if exited else Basis.ESTIMATE if future else Basis.NONE
    if invested == 0:
        basis = Basis.NONE
    counted = basis != Basis.NONE
    dated = [(flow.paid_on, float(_signed(flow))) for flow in flows]
    dated += [(payment.due_on, float(payment.amount)) for payment in future]
    return Returns(
        basis=basis,
        invested=invested,
        received=received,
        expected=expected,
        moic=round((received + expected) / invested, 2) if counted else None,
        irr_percent=dated_rate(dated).percent if counted else None,
        has_tranches=has_tranches,
        cashflows=flows,
        plan=plan,
    )


def project_returns(session: Session, user: UserRead, project_id: UUID) -> Returns:
    return calculate(session, staff_project(session, user, project_id))


def portfolio_returns(session: Session, user: UserRead) -> PortfolioReturns:
    if user.role not in STAFF:
        raise AppError("auth.forbidden", 403)
    projects = session.scalars(select(PortfolioProject).order_by(PortfolioProject.investment_date))
    items = []
    for project in projects.all():
        found = calculate(session, project)
        items.append(
            ProjectReturns(
                project_id=project.id,
                title=project.title,
                status=ProjectStatus(project.status),
                **found.model_dump(
                    include={"basis", "invested", "received", "moic", "irr_percent"}
                ),
            )
        )
    return PortfolioReturns(items=items)


def _analyst_project(session: Session, user: UserRead, project_id: UUID) -> PortfolioProject:
    if user.role != UserRole.ANALYST:
        raise AppError("auth.forbidden", 403)
    return staff_project(session, user, project_id)


def _invalid(field: str) -> AppError:
    detail = ErrorDetail(field=field, code="invalid", message="invalid")
    return AppError("validation.failed", 422, details=[detail])


def _finish(session: Session, user: UserRead, project: PortfolioProject, action: str) -> Returns:
    record(session, actor(user), AuditEvent(action, "portfolio_project", project.id))
    session.commit()
    return calculate(session, project)


def add_cashflow(
    session: Session, user: UserRead, project_id: UUID, data: CashflowWrite
) -> Returns:
    project = _analyst_project(session, user, project_id)
    if not project.investment_date <= data.paid_on <= today(session):
        raise _invalid("paid_on")
    if data.kind == CashflowKind.INVESTMENT and project_tranches(session, project.id):
        raise _invalid("kind")
    session.add(ProjectCashflow(project_id=project.id, created_by_id=user.id, **data.model_dump()))
    return _finish(session, user, project, "cashflow.recorded")


def delete_cashflow(session: Session, user: UserRead, cashflow_id: UUID) -> Returns:
    flow = session.get(ProjectCashflow, cashflow_id)
    if flow is None:
        raise AppError("resource.not_found", 404)
    project = _analyst_project(session, user, flow.project_id)
    session.delete(flow)
    return _finish(session, user, project, "cashflow.deleted")


def save_exit_plan(
    session: Session, user: UserRead, project_id: UUID, data: ExitPlanWrite
) -> Returns:
    project = active_project(session, user, project_id, (UserRole.ANALYST,))
    days = [payment.due_on for payment in data.payments]
    if data.planned_on <= project.investment_date:
        raise _invalid("planned_on")
    if any(day <= project.investment_date for day in days):
        raise _invalid("payments")
    plan = session.scalars(select(ExitPlan).where(ExitPlan.project_id == project.id)).first()
    if plan is None:
        plan = ExitPlan(project_id=project.id)
        session.add(plan)
    plan.way = data.way
    plan.planned_on = data.planned_on
    plan.note = data.note
    project.planned_exit_date = data.planned_on
    session.flush()
    session.execute(delete(ExitPayment).where(ExitPayment.plan_id == plan.id))
    ordered = sorted(data.payments, key=lambda payment: payment.due_on)
    session.add_all(
        ExitPayment(plan_id=plan.id, position=position, **payment.model_dump())
        for position, payment in enumerate(ordered, start=1)
    )
    return _finish(session, user, project, "exit_plan.saved")

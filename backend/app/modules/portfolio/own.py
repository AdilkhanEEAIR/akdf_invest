from datetime import date
from uuid import UUID

from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.modules.portfolio.access import today
from app.modules.portfolio.models import (
    Obligation,
    ObligationStatus,
    PortfolioProject,
    ProjectReport,
    ProjectStatus,
)
from app.modules.portfolio.monitoring import WAITING as REPORT_WAITING
from app.modules.portfolio.monitoring import is_late
from app.modules.portfolio.obligations import CLOSED, is_overdue
from app.modules.users.public import UserRead, UserRole


class OwnProject(BaseModel):
    id: UUID
    application_id: UUID
    title: str
    status: ProjectStatus
    invested_amount: int
    fund_share_percent: float
    investment_date: date
    planned_exit_date: date
    open_obligations: int
    overdue_obligations: int
    waiting_reports: int
    overdue_reports: int


class OwnProjectList(BaseModel):
    items: list[OwnProject]


def own_projects(session: Session, user: UserRead) -> OwnProjectList:
    if user.role != UserRole.APPLICANT:
        raise AppError("auth.forbidden", 403)
    projects = list(
        session.scalars(
            select(PortfolioProject)
            .where(PortfolioProject.organization_id == user.organization_id)
            .order_by(PortfolioProject.investment_date.desc())
        )
    )
    waiting = list(
        session.scalars(
            select(Obligation).where(
                Obligation.project_id.in_([project.id for project in projects]),
                Obligation.status.not_in([*CLOSED, ObligationStatus.SUBMITTED]),
            )
        )
    )
    reports = list(
        session.scalars(
            select(ProjectReport).where(
                ProjectReport.project_id.in_([project.id for project in projects]),
                ProjectReport.status.in_(REPORT_WAITING),
            )
        )
    )
    day = today(session)
    return OwnProjectList(
        items=[
            OwnProject(
                id=project.id,
                application_id=project.application_id,
                title=project.title,
                status=ProjectStatus(project.status),
                invested_amount=project.invested_amount,
                fund_share_percent=project.fund_share_percent,
                investment_date=project.investment_date,
                planned_exit_date=project.planned_exit_date,
                open_obligations=sum(item.project_id == project.id for item in waiting),
                overdue_obligations=sum(
                    item.project_id == project.id and is_overdue(item, day) for item in waiting
                ),
                waiting_reports=sum(row.project_id == project.id for row in reports),
                overdue_reports=sum(
                    row.project_id == project.id and is_late(row, day) for row in reports
                ),
            )
            for project in projects
        ]
    )

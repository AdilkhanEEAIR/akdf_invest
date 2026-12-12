from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.db import get_session
from app.core.pagination import Page, Pagination
from app.modules.auth.public import require_roles
from app.modules.portfolio import service
from app.modules.portfolio.schemas import (
    ExitWrite,
    MetricsWrite,
    PortfolioSummary,
    ProjectDetail,
    ProjectFilters,
    ProjectRead,
    PublicPortfolio,
)
from app.modules.users.public import UserRead, UserRole

router = APIRouter(tags=["portfolio"])

DbSession = Annotated[Session, Depends(get_session)]
Viewer = Annotated[
    UserRead, Depends(require_roles(UserRole.ANALYST, UserRole.BOARD, UserRole.ADMIN))
]
Analyst = Annotated[UserRead, Depends(require_roles(UserRole.ANALYST))]


@router.get("/portfolio/projects")
def list_projects(
    _: Viewer,
    session: DbSession,
    pagination: Pagination,
    filters: Annotated[ProjectFilters, Query()],
) -> Page[ProjectRead]:
    items, total = service.list_projects(session, filters, pagination)
    return Page(items=items, page=pagination.page, page_size=pagination.page_size, total=total)


@router.get("/portfolio/projects/{project_id}")
def project_detail(project_id: UUID, _: Viewer, session: DbSession) -> ProjectDetail:
    return service.project_detail(session, project_id)


@router.put("/portfolio/projects/{project_id}/metrics")
def save_metrics(
    project_id: UUID, data: MetricsWrite, user: Analyst, session: DbSession
) -> ProjectDetail:
    return service.save_metrics(session, user, project_id, data)


@router.post("/portfolio/projects/{project_id}/exit")
def exit_project(
    project_id: UUID, data: ExitWrite, user: Analyst, session: DbSession
) -> ProjectDetail:
    return service.exit_project(session, user, project_id, data)


@router.get("/portfolio/summary")
def portfolio_summary(_: Viewer, session: DbSession) -> PortfolioSummary:
    return service.summary(session)


@router.get("/public/portfolio")
def public_portfolio(session: DbSession) -> PublicPortfolio:
    return service.public_portfolio(session)

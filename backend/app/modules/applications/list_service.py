from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field
from sqlalchemy import Select, func, or_, select
from sqlalchemy.orm import Session

from app.core import clock
from app.core.errors import AppError
from app.core.i18n.translator import Locale
from app.core.pagination import PageParams
from app.modules.applications.models import Application, ApplicationStatus
from app.modules.applications.schemas import ApplicationListItem
from app.modules.applications.service import visible_query
from app.modules.applications.stage_service import current_view, is_staff
from app.modules.organizations.public import organization_ids_matching
from app.modules.rules.public import Overall, applications_with_overall, latest_overall
from app.modules.users.public import UserRead, UserRole, full_names

SortKey = Literal[
    "created_at",
    "-created_at",
    "decision_due_at",
    "-decision_due_at",
    "submitted_at",
    "-submitted_at",
    "requested_amount",
    "-requested_amount",
]
ACTIVE_STATUSES = (
    ApplicationStatus.SUBMITTED,
    ApplicationStatus.PRESCREENING,
    ApplicationStatus.IN_REVIEW,
    ApplicationStatus.INFO_REQUESTED,
    ApplicationStatus.COMMITTEE,
)
PIPELINE_COLUMNS: dict[ApplicationStatus, tuple[ApplicationStatus, ...]] = {
    ApplicationStatus.SUBMITTED: (ApplicationStatus.SUBMITTED, ApplicationStatus.PRESCREENING),
    ApplicationStatus.IN_REVIEW: (ApplicationStatus.IN_REVIEW,),
    ApplicationStatus.INFO_REQUESTED: (ApplicationStatus.INFO_REQUESTED,),
    ApplicationStatus.COMMITTEE: (ApplicationStatus.COMMITTEE,),
}
SORT_COLUMNS = {
    "created_at": Application.created_at,
    "decision_due_at": Application.decision_due_at,
    "submitted_at": Application.submitted_at,
    "requested_amount": Application.requested_amount,
}


class ListFilters(BaseModel):
    status: ApplicationStatus | None = None
    sector_id: UUID | None = None
    region_id: UUID | None = None
    assigned_analyst_id: UUID | None = None
    rule_overall: Overall | None = None
    overdue: bool = False
    q: str | None = Field(default=None, max_length=100)
    sort: SortKey = "-created_at"


class PipelineColumn(BaseModel):
    status: ApplicationStatus
    total: int
    items: list[ApplicationListItem]


class Pipeline(BaseModel):
    columns: list[PipelineColumn]


def _search(session: Session, query: Select[Application], text: str) -> Select[Application]:
    needle = text.casefold()
    rows = session.execute(select(Application.id, Application.number, Application.title))
    matching = [
        application_id
        for application_id, number, title in rows
        if needle in (number or "").casefold() or needle in (title or "").casefold()
    ]
    return query.where(
        or_(
            Application.id.in_(matching),
            Application.organization_id.in_(organization_ids_matching(session, text)),
        )
    )


def filtered_query(session: Session, user: UserRead, filters: ListFilters) -> Select[Application]:
    query = visible_query(user, filters.status)
    if filters.sector_id is not None:
        query = query.where(Application.sector_id == filters.sector_id)
    if filters.region_id is not None:
        query = query.where(Application.project_region_id == filters.region_id)
    if filters.assigned_analyst_id is not None:
        query = query.where(Application.assigned_analyst_id == filters.assigned_analyst_id)
    if filters.rule_overall is not None:
        query = query.where(
            Application.id.in_(applications_with_overall(session, filters.rule_overall))
        )
    if filters.overdue:
        query = query.where(
            Application.decision_due_at < clock.utc_now(),
            Application.status.in_(ACTIVE_STATUSES),
        )
    if filters.q and filters.q.strip():
        query = _search(session, query, filters.q.strip())
    return query


def _ordered(query: Select[Application], sort: SortKey) -> Select[Application]:
    column = SORT_COLUMNS[sort.removeprefix("-")]
    order = column.desc() if sort.startswith("-") else column.asc()
    return query.order_by(order, Application.id)


def list_items(
    session: Session, applications: list[Application], locale: Locale, *, staff: bool
) -> list[ApplicationListItem]:
    ids = [application.id for application in applications]
    overall = latest_overall(session, ids)
    names = full_names(
        session,
        {item.assigned_analyst_id for item in applications if item.assigned_analyst_id},
    )
    items = []
    for application in applications:
        snapshot = application.company_snapshot or {}
        legal_name = snapshot.get("legal_name")
        item = ApplicationListItem.model_validate(application)
        item.organization_name = legal_name if isinstance(legal_name, str) else None
        item.assigned_analyst_name = (
            names.get(application.assigned_analyst_id) if application.assigned_analyst_id else None
        )
        item.rule_overall = overall.get(application.id)
        item.current_stage = current_view(session, application, locale, staff=staff)
        items.append(item)
    return items


def page_applications(
    session: Session, user: UserRead, filters: ListFilters, params: PageParams, locale: Locale
) -> tuple[list[ApplicationListItem], int]:
    query = filtered_query(session, user, filters)
    total = session.scalar(select(func.count()).select_from(query.subquery())) or 0
    applications = list(
        session.scalars(_ordered(query, filters.sort).offset(params.offset).limit(params.page_size))
    )
    return list_items(session, applications, locale, staff=is_staff(user)), total


def pipeline(session: Session, user: UserRead, locale: Locale, *, mine: bool) -> Pipeline:
    if user.role != UserRole.ANALYST:
        raise AppError("auth.forbidden", 403)
    columns = []
    for column, statuses in PIPELINE_COLUMNS.items():
        query = visible_query(user, None).where(Application.status.in_(statuses))
        if mine:
            query = query.where(Application.assigned_analyst_id == user.id)
        applications = list(session.scalars(_ordered(query, "decision_due_at")))
        columns.append(
            PipelineColumn(
                status=column,
                total=len(applications),
                items=list_items(session, applications, locale, staff=True),
            )
        )
    return Pipeline(columns=columns)

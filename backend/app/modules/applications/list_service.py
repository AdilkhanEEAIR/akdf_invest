from datetime import date, timedelta
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field
from sqlalchemy import Select, func, or_, select
from sqlalchemy.orm import Session

from app.core import clock
from app.core.errors import AppError
from app.core.i18n.translator import Locale, translate
from app.core.pagination import PageParams
from app.modules.applications.models import Application, ApplicationStatus, ReviewStage
from app.modules.applications.overview import (
    IN_WORK_STATUSES,
    day_start,
    overdue_stage,
    rejected_for,
)
from app.modules.applications.schemas import ApplicationListItem
from app.modules.applications.service import visible_query
from app.modules.applications.stage_service import current_view, is_staff
from app.modules.applications.stages import current_stage
from app.modules.applications.voting_service import voting_marks
from app.modules.organizations.public import organization_ids_matching
from app.modules.rules.public import (
    Overall,
    active_profile,
    applications_with_overall,
    latest_overall,
)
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
NEW_STATUSES = frozenset({ApplicationStatus.SUBMITTED, ApplicationStatus.PRESCREENING})
NEW_COLUMN = "new"
RECENT_DAYS = 30
RECENT_LIMIT = 10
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
    stage: str | None = Field(default=None, max_length=30)
    stage_overdue: bool = False
    in_work: bool = False
    unassigned: bool = False
    rejection_reason: str | None = Field(default=None, max_length=40)
    submitted_from: date | None = None
    submitted_to: date | None = None
    decided_from: date | None = None
    decided_to: date | None = None
    q: str | None = Field(default=None, max_length=100)
    sort: SortKey = "-created_at"

    def staff_only(self) -> bool:
        return self.stage_overdue or self.stage is not None or self.rejection_reason is not None


class PipelineColumn(BaseModel):
    key: str
    title: str
    status: ApplicationStatus
    stage_code: str | None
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


def _stages(query: Select[Application], filters: ListFilters) -> Select[Application]:
    if filters.stage is not None:
        query = query.where(
            Application.id.in_(
                select(ReviewStage.application_id).where(ReviewStage.stage_code == filters.stage)
            )
        )
    if filters.stage_overdue:
        late = select(ReviewStage.application_id).where(overdue_stage(clock.utc_now()))
        if filters.stage is not None:
            late = late.where(ReviewStage.stage_code == filters.stage)
        query = query.where(Application.id.in_(late))
    return query


def _dates(
    session: Session, query: Select[Application], filters: ListFilters
) -> Select[Application]:
    offset = active_profile(session).config.utc_offset_hours
    if filters.submitted_from is not None:
        query = query.where(Application.submitted_at >= day_start(filters.submitted_from, offset))
    if filters.submitted_to is not None:
        end = day_start(filters.submitted_to + timedelta(days=1), offset)
        query = query.where(Application.submitted_at < end)
    if filters.decided_from is not None:
        query = query.where(Application.decided_at >= day_start(filters.decided_from, offset))
    if filters.decided_to is not None:
        end = day_start(filters.decided_to + timedelta(days=1), offset)
        query = query.where(Application.decided_at < end)
    return query


def filtered_query(session: Session, user: UserRead, filters: ListFilters) -> Select[Application]:
    if not is_staff(user) and filters.staff_only():
        raise AppError("auth.forbidden", 403)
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
    if filters.in_work:
        query = query.where(Application.status.in_(IN_WORK_STATUSES))
    if filters.unassigned:
        query = query.where(Application.assigned_analyst_id.is_(None))
    if filters.rejection_reason is not None:
        query = query.where(Application.id.in_(rejected_for(filters.rejection_reason)))
    query = _dates(session, _stages(query, filters), filters)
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


def _column_of(
    session: Session,
    application: Application,
    codes: list[str],
    fallback: dict[ApplicationStatus, str],
) -> str:
    if application.status in NEW_STATUSES:
        return NEW_COLUMN
    stage = current_stage(session, application.id)
    if stage is not None and stage.stage_code in codes:
        return stage.stage_code
    return fallback[ApplicationStatus(application.status)]


def pipeline(session: Session, user: UserRead, locale: Locale, *, mine: bool) -> Pipeline:
    if user.role != UserRole.ANALYST:
        raise AppError("auth.forbidden", 403)
    query = visible_query(user, None).where(Application.status.in_(ACTIVE_STATUSES))
    if mine:
        query = query.where(Application.assigned_analyst_id == user.id)
    applications = list(session.scalars(_ordered(query, "decision_due_at")))
    route = active_profile(session).config.review_route
    codes = [stage.code for stage in route]
    review = next(stage.code for stage in route if stage.status == "in_review")
    committee = next(stage.code for stage in route if stage.status == "committee")
    fallback = {
        ApplicationStatus.IN_REVIEW: review,
        ApplicationStatus.INFO_REQUESTED: review,
        ApplicationStatus.COMMITTEE: committee,
    }
    buckets: dict[str, list[Application]] = {NEW_COLUMN: [], **{code: [] for code in codes}}
    for application in applications:
        buckets[_column_of(session, application, codes, fallback)].append(application)
    columns = [
        PipelineColumn(
            key=NEW_COLUMN,
            title=translate("pipeline.new", locale),
            status=ApplicationStatus.SUBMITTED,
            stage_code=None,
            total=len(buckets[NEW_COLUMN]),
            items=list_items(session, buckets[NEW_COLUMN], locale, staff=True),
        )
    ]
    columns.extend(
        PipelineColumn(
            key=stage.code,
            title=str(getattr(stage.names, locale)),
            status=ApplicationStatus(stage.status),
            stage_code=stage.code,
            total=len(buckets[stage.code]),
            items=list_items(session, buckets[stage.code], locale, staff=True),
        )
        for stage in route
    )
    return Pipeline(columns=columns)


class BoardQueue(BaseModel):
    waiting: list[ApplicationListItem]
    voted: list[ApplicationListItem]
    decided: list[ApplicationListItem]


def board_queue(session: Session, user: UserRead, locale: Locale) -> BoardQueue:
    if user.role != UserRole.BOARD:
        raise AppError("auth.forbidden", 403)
    query = visible_query(user, ApplicationStatus.COMMITTEE)
    at_committee = list(session.scalars(_ordered(query, "decision_due_at")))
    since = clock.utc_now() - timedelta(days=RECENT_DAYS)
    decided = list(
        session.scalars(
            visible_query(user, None)
            .where(Application.decided_at >= since)
            .order_by(Application.decided_at.desc())
            .limit(RECENT_LIMIT)
        )
    )
    marks = voting_marks(session, [application.id for application in at_committee], user.id)
    items = list_items(session, at_committee, locale, staff=True)
    for item in items:
        item.voting = marks.get(item.id)
    return BoardQueue(
        waiting=[item for item in items if item.voting is None or item.voting.can_vote],
        voted=[item for item in items if item.voting is not None and not item.voting.can_vote],
        decided=list_items(session, decided, locale, staff=True),
    )

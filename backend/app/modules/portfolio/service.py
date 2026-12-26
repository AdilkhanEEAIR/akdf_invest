from collections import defaultdict
from dataclasses import dataclass
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.core.pagination import PageParams
from app.modules.applications.public import application_record
from app.modules.audit.public import AuditActor, AuditEvent, record
from app.modules.portfolio.models import (
    MetricKind,
    PortfolioMetric,
    PortfolioProject,
    ProjectStatus,
)
from app.modules.portfolio.monitoring import late_reports
from app.modules.portfolio.obligation_check import Troubles, obligation_troubles
from app.modules.portfolio.schemas import (
    Breakdown,
    ExitWrite,
    MetricRead,
    MetricsWrite,
    PortfolioSummary,
    ProjectDetail,
    ProjectFilters,
    ProjectRead,
    PublicBreakdown,
    PublicPortfolio,
    Signal,
    SignalledProject,
)
from app.modules.portfolio.tranche_release import released_amounts
from app.modules.rules.public import active_profile
from app.modules.users.public import UserRead


def threshold(session: Session) -> float:
    return active_profile(session).config.portfolio_signal_threshold_percent


def _metrics(session: Session, project_ids: list[UUID]) -> dict[UUID, list[PortfolioMetric]]:
    grouped: dict[UUID, list[PortfolioMetric]] = defaultdict(list)
    if not project_ids:
        return grouped
    rows = session.scalars(
        select(PortfolioMetric)
        .where(PortfolioMetric.project_id.in_(project_ids))
        .order_by(PortfolioMetric.period, PortfolioMetric.metric)
    )
    for row in rows:
        grouped[row.project_id].append(row)
    return grouped


def signals_of(metrics: list[PortfolioMetric], limit: float) -> list[Signal]:
    found = []
    for row in metrics:
        if not row.plan_value or row.fact_value is None:
            continue
        deviation = (row.fact_value - row.plan_value) / abs(row.plan_value) * 100
        if deviation < -limit:
            found.append(
                Signal(
                    metric=MetricKind(row.metric),
                    period=row.period,
                    plan_value=row.plan_value,
                    fact_value=row.fact_value,
                    deviation_percent=round(deviation, 1),
                )
            )
    return found


@dataclass(frozen=True)
class ProjectState:
    signals: list[Signal]
    troubles: Troubles
    released: int
    late_reports: int


def _states(
    session: Session, project_ids: list[UUID]
) -> tuple[dict[UUID, ProjectState], dict[UUID, list[PortfolioMetric]]]:
    limit = threshold(session)
    metrics = _metrics(session, project_ids)
    troubles = obligation_troubles(session, project_ids)
    released = released_amounts(session, project_ids)
    late = late_reports(session, project_ids)
    states = {
        key: ProjectState(signals_of(metrics[key], limit), troubles[key], released[key], late[key])
        for key in project_ids
    }
    return states, metrics


def _read(session: Session, project: PortfolioProject, state: ProjectState) -> ProjectRead:
    application = application_record(session, project.application_id)
    snapshot = application.company_snapshot if application else None
    name = (snapshot or {}).get("legal_name")
    return ProjectRead(
        id=project.id,
        application_id=project.application_id,
        application_number=application.number if application else None,
        title=project.title,
        organization_name=name if isinstance(name, str) else None,
        sector_id=project.sector_id,
        region_id=project.region_id,
        status=ProjectStatus(project.status),
        invested_amount=project.invested_amount,
        fund_share_percent=project.fund_share_percent,
        planned_jobs=project.planned_jobs,
        investment_date=project.investment_date,
        planned_exit_date=project.planned_exit_date,
        exited_at=project.exited_at,
        exit_note=project.exit_note,
        signals=state.signals,
        overdue_obligations=state.troubles.overdue,
        breached_obligations=state.troubles.breached,
        released_amount=state.released,
        overdue_reports=state.late_reports,
    )


def list_projects(
    session: Session, filters: ProjectFilters, pagination: PageParams
) -> tuple[list[ProjectRead], int]:
    query = select(PortfolioProject)
    if filters.status:
        query = query.where(PortfolioProject.status == filters.status.value)
    if filters.sector_id:
        query = query.where(PortfolioProject.sector_id == filters.sector_id)
    if filters.region_id:
        query = query.where(PortfolioProject.region_id == filters.region_id)
    total = session.scalar(select(func.count()).select_from(query.subquery())) or 0
    projects = list(
        session.scalars(
            query.order_by(PortfolioProject.investment_date.desc())
            .offset(pagination.offset)
            .limit(pagination.page_size)
        )
    )
    states, _ = _states(session, [project.id for project in projects])
    return [_read(session, project, states[project.id]) for project in projects], total


def _project(session: Session, project_id: UUID) -> PortfolioProject:
    project = session.get(PortfolioProject, project_id)
    if project is None:
        raise AppError("resource.not_found", 404)
    return project


def project_detail(session: Session, project_id: UUID) -> ProjectDetail:
    project = _project(session, project_id)
    states, metrics = _states(session, [project.id])
    base = _read(session, project, states[project.id])
    return ProjectDetail(
        **base.model_dump(),
        metrics=[MetricRead.model_validate(row) for row in metrics[project.id]],
        signal_threshold_percent=threshold(session),
    )


def _actor(user: UserRead) -> AuditActor:
    return AuditActor(role=user.role, user_id=user.id)


def save_metrics(
    session: Session, user: UserRead, project_id: UUID, data: MetricsWrite
) -> ProjectDetail:
    project = _project(session, project_id)
    if project.status == ProjectStatus.EXITED:
        raise AppError("resource.conflict", 409)
    existing = {
        (row.period, row.metric): row for row in _metrics(session, [project.id])[project.id]
    }
    for item in data.items:
        row = existing.get((item.period, item.metric.value))
        if row is None:
            row = PortfolioMetric(
                project_id=project.id, period=item.period, metric=item.metric.value
            )
            session.add(row)
            existing[(item.period, item.metric.value)] = row
        row.plan_value = item.plan_value
        row.fact_value = item.fact_value
        row.updated_by_id = user.id
    record(
        session,
        _actor(user),
        AuditEvent(
            "portfolio.metrics_updated",
            "portfolio_project",
            project.id,
            {"periods": sorted({item.period for item in data.items})},
        ),
    )
    session.commit()
    return project_detail(session, project.id)


def exit_project(
    session: Session, user: UserRead, project_id: UUID, data: ExitWrite
) -> ProjectDetail:
    project = _project(session, project_id)
    if project.status == ProjectStatus.EXITED or data.exited_at < project.investment_date:
        raise AppError("resource.conflict", 409)
    project.status = ProjectStatus.EXITED
    project.exited_at = data.exited_at
    project.exit_note = data.exit_note
    record(
        session,
        _actor(user),
        AuditEvent(
            "portfolio.exited", "portfolio_project", project.id, {"exited_at": str(data.exited_at)}
        ),
    )
    session.commit()
    return project_detail(session, project.id)


def _latest_fact_jobs(metrics: list[PortfolioMetric]) -> int:
    facts = [row for row in metrics if row.metric == MetricKind.JOBS and row.fact_value is not None]
    if not facts:
        return 0
    return max(facts, key=lambda row: row.period).fact_value or 0


def _breakdown(projects: list[PortfolioProject], key: str) -> list[Breakdown]:
    totals: dict[UUID, list[int]] = defaultdict(lambda: [0, 0])
    for project in projects:
        bucket = totals[getattr(project, key)]
        bucket[0] += 1
        bucket[1] += project.invested_amount
    return [
        Breakdown(id=item_id, projects=count, invested_amount=amount)
        for item_id, (count, amount) in sorted(totals.items(), key=lambda pair: -pair[1][1])
    ]


def summary(session: Session) -> PortfolioSummary:
    projects = list(session.scalars(select(PortfolioProject)))
    states, metrics = _states(session, [project.id for project in projects])
    signalled = []
    for project in projects:
        found = states[project.id].signals
        late = states[project.id].troubles
        reports = states[project.id].late_reports
        if (found or late.total or reports) and project.status == ProjectStatus.ACTIVE:
            signalled.append(
                SignalledProject(
                    id=project.id,
                    title=project.title,
                    signals=len(found),
                    obligations=late.total,
                    reports=reports,
                )
            )
    return PortfolioSummary(
        projects_total=len(projects),
        active=sum(project.status == ProjectStatus.ACTIVE for project in projects),
        exited=sum(project.status == ProjectStatus.EXITED for project in projects),
        invested_amount=sum(project.invested_amount for project in projects),
        released_amount=sum(state.released for state in states.values()),
        planned_jobs=sum(project.planned_jobs for project in projects),
        fact_jobs=sum(_latest_fact_jobs(metrics[project.id]) for project in projects),
        by_sector=_breakdown(projects, "sector_id"),
        by_region=_breakdown(projects, "region_id"),
        with_signals=signalled,
    )


def public_portfolio(session: Session) -> PublicPortfolio:
    full = summary(session)
    return PublicPortfolio(
        projects_total=full.projects_total,
        invested_amount=full.invested_amount,
        planned_jobs=full.planned_jobs,
        by_sector=[PublicBreakdown(id=item.id, projects=item.projects) for item in full.by_sector],
        by_region=[PublicBreakdown(id=item.id, projects=item.projects) for item in full.by_region],
    )

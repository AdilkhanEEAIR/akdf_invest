from dataclasses import asdict, dataclass
from datetime import date
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import clock
from app.core.errors import AppError, ErrorDetail
from app.modules.audit.public import AuditEvent, record
from app.modules.portfolio.access import active_project, actor, today, visible_project
from app.modules.portfolio.files import FileRead, ProjectContext, Upload, read_file, save_file
from app.modules.portfolio.models import (
    MetricKind,
    PortfolioMetric,
    PortfolioProject,
    ProjectReport,
    ReportStatus,
)
from app.modules.portfolio.monitoring import WAITING, is_late
from app.modules.portfolio.notices import notify_company, notify_staff
from app.modules.users.public import NotificationType, UserRead, UserRole, full_names

LIMIT = 1_000_000_000_000
MAX_JOBS = 1_000_000


@dataclass(frozen=True)
class ReportFigures:
    revenue: int
    net_profit: int
    jobs: int
    comment: str | None


class ReportReview(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    accept: bool
    note: str | None = Field(default=None, max_length=2000)


class ReportRead(BaseModel):
    id: UUID
    project_id: UUID
    period: str
    due_on: date
    status: ReportStatus
    overdue: bool
    revenue: int | None
    net_profit: int | None
    jobs: int | None
    comment: str | None
    note: str | None
    file: FileRead | None
    submitted_on: date | None
    checked_on: date | None
    checked_by: str | None


class ReportList(BaseModel):
    items: list[ReportRead]


def _read(session: Session, user: UserRead, reports: list[ProjectReport]) -> list[ReportRead]:
    day = today(session)
    names = full_names(session, {row.checked_by_id for row in reports if row.checked_by_id})
    staff = user.role != UserRole.APPLICANT
    return [
        ReportRead(
            id=row.id,
            project_id=row.project_id,
            period=row.period,
            due_on=row.due_on,
            status=ReportStatus(row.status),
            overdue=is_late(row, day),
            revenue=row.revenue,
            net_profit=row.net_profit,
            jobs=row.jobs,
            comment=row.comment,
            note=row.note,
            file=read_file(session, row.file_id),
            submitted_on=row.submitted_at.date() if row.submitted_at else None,
            checked_on=row.checked_at.date() if row.checked_at else None,
            checked_by=names.get(row.checked_by_id) if staff and row.checked_by_id else None,
        )
        for row in reports
    ]


def list_reports(session: Session, user: UserRead, project_id: UUID) -> ReportList:
    project = visible_project(session, user, project_id)
    query = (
        select(ProjectReport)
        .where(ProjectReport.project_id == project.id)
        .order_by(ProjectReport.period.desc())
    )
    return ReportList(items=_read(session, user, list(session.scalars(query))))


def _changeable(
    session: Session, user: UserRead, report_id: UUID, role: UserRole
) -> tuple[ProjectReport, PortfolioProject]:
    report = session.get(ProjectReport, report_id)
    if report is None:
        raise AppError("resource.not_found", 404)
    return report, active_project(session, user, report.project_id, (role,))


def _finish(session: Session, user: UserRead, report: ProjectReport, action: str) -> ReportRead:
    details: dict[str, object] = {"project_id": str(report.project_id), "period": report.period}
    event = AuditEvent(f"project_report.{action}", "project_report", report.id, details)
    record(session, actor(user), event)
    session.commit()
    return _read(session, user, [report])[0]


def submit_report(
    context: ProjectContext, report_id: UUID, figures: ReportFigures, upload: Upload | None
) -> ReportRead:
    session, user = context.session, context.user
    report, project = _changeable(session, user, report_id, UserRole.APPLICANT)
    if report.status not in WAITING:
        raise AppError("resource.conflict", 409)
    if upload is not None:
        report.file_id = save_file(context, project, upload).id
    for name, value in asdict(figures).items():
        setattr(report, name, value)
    report.note = None
    report.status = ReportStatus.SUBMITTED
    report.submitted_at = clock.utc_now()
    notify_staff(session, project, NotificationType.REPORT_SUBMITTED, report.period)
    return _finish(session, user, report, "submitted")


def _write_facts(session: Session, user: UserRead, report: ProjectReport) -> None:
    rows = session.scalars(
        select(PortfolioMetric).where(
            PortfolioMetric.project_id == report.project_id,
            PortfolioMetric.period == report.period,
        )
    )
    known = {row.metric: row for row in rows}
    facts = {
        MetricKind.REVENUE: report.revenue,
        MetricKind.NET_PROFIT: report.net_profit,
        MetricKind.JOBS: report.jobs,
    }
    for metric, value in facts.items():
        row = known.get(metric)
        if row is None:
            row = PortfolioMetric(project_id=report.project_id, period=report.period, metric=metric)
            session.add(row)
        row.fact_value = value
        row.updated_by_id = user.id


def review_report(
    session: Session, user: UserRead, report_id: UUID, data: ReportReview
) -> ReportRead:
    report, project = _changeable(session, user, report_id, UserRole.ANALYST)
    if report.status != ReportStatus.SUBMITTED:
        raise AppError("resource.conflict", 409)
    if not data.accept and not data.note:
        detail = ErrorDetail(field="note", code="missing", message="a note is required")
        raise AppError("validation.failed", 422, details=[detail])
    report.status = ReportStatus.ACCEPTED if data.accept else ReportStatus.RETURNED
    report.note = data.note
    report.checked_at = clock.utc_now()
    report.checked_by_id = user.id
    if data.accept:
        _write_facts(session, user, report)
    kind = NotificationType.REPORT_ACCEPTED if data.accept else NotificationType.REPORT_RETURNED
    notify_company(session, project, kind, report.period)
    return _finish(session, user, report, report.status)

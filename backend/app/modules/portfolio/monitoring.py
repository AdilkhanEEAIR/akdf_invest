from collections import defaultdict
from datetime import date, timedelta
from typing import Any
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import clock
from app.modules.portfolio.access import today
from app.modules.portfolio.models import (
    PortfolioProject,
    ProjectReport,
    ProjectStatus,
    ReportStatus,
)
from app.modules.portfolio.notices import notify_company, notify_staff
from app.modules.users.public import NotificationType

MONITORING_CHECK = "monitoring.check"
REPORT_DAYS = 30
QUARTERS = 4
WAITING = (ReportStatus.DUE, ReportStatus.RETURNED)


def quarter_index(day: date) -> int:
    return day.year * QUARTERS + (day.month - 1) // 3


def quarter_code(index: int) -> str:
    return f"{index // QUARTERS}-Q{index % QUARTERS + 1}"


def quarter_end(index: int) -> date:
    following = index + 1
    return date(following // QUARTERS, following % QUARTERS * 3 + 1, 1) - timedelta(days=1)


def is_late(report: ProjectReport, day: date) -> bool:
    return report.status in WAITING and report.due_on < day


def late_reports(session: Session, project_ids: list[UUID]) -> dict[UUID, int]:
    query = (
        select(ProjectReport.project_id, func.count())
        .where(
            ProjectReport.project_id.in_(project_ids),
            ProjectReport.status.in_(WAITING),
            ProjectReport.due_on < today(session),
        )
        .group_by(ProjectReport.project_id)
    )
    found: dict[UUID, int] = defaultdict(int)
    for project_id, count in session.execute(query):
        found[project_id] = count
    return found


def add_missing_reports(
    session: Session, project: PortfolioProject, day: date
) -> list[ProjectReport]:
    known = set(
        session.scalars(select(ProjectReport.period).where(ProjectReport.project_id == project.id))
    )
    added = [
        ProjectReport(
            project_id=project.id,
            period=quarter_code(index),
            due_on=quarter_end(index) + timedelta(days=REPORT_DAYS),
        )
        for index in range(quarter_index(project.investment_date), quarter_index(day))
        if quarter_code(index) not in known
    ]
    session.add_all(added)
    session.flush()
    return added


def open_reports(session: Session, project_id: UUID) -> None:
    add_missing_reports(session, session.get_one(PortfolioProject, project_id), today(session))
    session.commit()


def check_reports(session: Session) -> dict[str, Any]:
    day = today(session)
    created = overdue = 0
    projects = session.scalars(
        select(PortfolioProject).where(PortfolioProject.status == ProjectStatus.ACTIVE)
    ).all()
    for project in projects:
        for report in add_missing_reports(session, project, day):
            created += 1
            notify_company(session, project, NotificationType.REPORT_DUE, report.period)
        late = session.scalars(
            select(ProjectReport).where(
                ProjectReport.project_id == project.id,
                ProjectReport.status.in_(WAITING),
                ProjectReport.due_on < day,
                ProjectReport.overdue_at.is_(None),
            )
        )
        for report in late:
            report.overdue_at = clock.utc_now()
            overdue += 1
            kind = NotificationType.REPORT_OVERDUE
            notify_company(session, project, kind, report.period)
            notify_staff(session, project, kind, report.period)
    session.commit()
    return {"created": created, "overdue": overdue}

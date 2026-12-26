from collections import defaultdict
from dataclasses import dataclass
from datetime import timedelta
from typing import Any
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import clock
from app.core.jobs.public import Job, JobRegistry
from app.modules.portfolio.access import today
from app.modules.portfolio.models import (
    Obligation,
    ObligationStatus,
    PortfolioProject,
    ProjectStatus,
)
from app.modules.portfolio.monitoring import MONITORING_CHECK, check_reports
from app.modules.portfolio.notices import notify_company, notify_staff
from app.modules.portfolio.obligations import is_overdue
from app.modules.users.public import NotificationType

OBLIGATION_CHECK = "obligation.check"
WARN_DAYS = 7


@dataclass
class Troubles:
    overdue: int = 0
    breached: int = 0

    @property
    def total(self) -> int:
        return self.overdue + self.breached


def obligation_troubles(session: Session, project_ids: list[UUID]) -> dict[UUID, Troubles]:
    found: dict[UUID, Troubles] = defaultdict(Troubles)
    day = today(session)
    rows = session.scalars(
        select(Obligation).where(
            Obligation.project_id.in_(project_ids),
            Obligation.status.in_([ObligationStatus.OPEN, ObligationStatus.BREACHED]),
        )
    )
    for row in rows:
        found[row.project_id].overdue += is_overdue(row, day)
        found[row.project_id].breached += row.status == ObligationStatus.BREACHED
    return found


def check_obligations(session: Session) -> dict[str, Any]:
    day = today(session)
    now = clock.utc_now()
    rows = session.execute(
        select(Obligation, PortfolioProject)
        .join(PortfolioProject, PortfolioProject.id == Obligation.project_id)
        .where(
            Obligation.status == ObligationStatus.OPEN,
            Obligation.due_on <= day + timedelta(days=WARN_DAYS),
            PortfolioProject.status == ProjectStatus.ACTIVE,
        )
    ).all()
    warned = overdue = 0
    for item, project in rows:
        if is_overdue(item, day):
            if item.overdue_at is None:
                item.overdue_at = now
                overdue += 1
                kind = NotificationType.OBLIGATION_OVERDUE
                notify_company(session, project, kind, item.title)
                notify_staff(session, project, kind, item.title)
        elif item.warned_at is None:
            item.warned_at = now
            warned += 1
            notify_company(session, project, NotificationType.OBLIGATION_DUE_SOON, item.title)
    session.commit()
    return {"warned": warned, "overdue": overdue}


def register_jobs(registry: JobRegistry) -> None:
    def obligations(session: Session, _job: Job) -> dict[str, Any]:
        return check_obligations(session)

    def monitoring(session: Session, _job: Job) -> dict[str, Any]:
        return check_reports(session)

    registry.register(OBLIGATION_CHECK, obligations)
    registry.register(MONITORING_CHECK, monitoring)

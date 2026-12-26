from dataclasses import dataclass
from datetime import date
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modules.applications.public import application_record
from app.modules.portfolio.models import PortfolioProject, ProjectStatus


@dataclass(frozen=True)
class PlannedExit:
    project_id: UUID
    application_id: UUID
    number: str | None
    title: str
    day: date


def planned_exits(session: Session, first: date, last: date) -> list[PlannedExit]:
    projects = session.scalars(
        select(PortfolioProject).where(
            PortfolioProject.status == ProjectStatus.ACTIVE,
            PortfolioProject.planned_exit_date.between(first, last),
        )
    )
    found: list[PlannedExit] = []
    for project in projects:
        application = application_record(session, project.application_id)
        found.append(
            PlannedExit(
                project_id=project.id,
                application_id=project.application_id,
                number=application.number if application else None,
                title=project.title,
                day=project.planned_exit_date,
            )
        )
    return found

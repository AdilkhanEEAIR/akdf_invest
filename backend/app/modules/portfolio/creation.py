from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import clock, events
from app.modules.applications.public import (
    add_calendar_months,
    application_record,
    decision_record,
)
from app.modules.portfolio.models import PortfolioProject, ProjectStatus
from app.modules.portfolio.obligations import add_conditions


def create_project(session: Session, application_id: UUID) -> PortfolioProject | None:
    existing = session.scalars(
        select(PortfolioProject).where(PortfolioProject.application_id == application_id)
    ).first()
    if existing is not None:
        return existing
    application = application_record(session, application_id)
    decision = decision_record(session, application_id)
    if application is None or decision is None or decision.outcome != "approved":
        return None
    if application.sector_id is None or application.project_region_id is None:
        return None
    decided = application.decided_at or clock.utc_now()
    project = PortfolioProject(
        application_id=application.id,
        organization_id=application.organization_id,
        title=application.title or application.number or "",
        sector_id=application.sector_id,
        region_id=application.project_region_id,
        status=ProjectStatus.ACTIVE,
        invested_amount=decision.approved_amount or application.requested_amount or 0,
        fund_share_percent=decision.approved_share_percent or 0.0,
        planned_jobs=application.new_jobs_count or 0,
        investment_date=decided.date(),
        planned_exit_date=add_calendar_months(
            decided, application.investment_term_months or 0
        ).date(),
    )
    session.add(project)
    session.flush()
    add_conditions(session, project, decision.conditions)
    session.flush()
    return project


def on_application_approved(session: Session, event: events.ApplicationApproved) -> None:
    create_project(session, event.application_id)

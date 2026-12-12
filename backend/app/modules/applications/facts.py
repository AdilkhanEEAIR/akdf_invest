from uuid import UUID

from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.modules.applications.models import Application, ApplicationStatus
from app.modules.rules.public import sector_code


class ApplicationFacts(BaseModel):
    id: UUID
    status: ApplicationStatus
    number: str | None
    title: str | None
    description: str | None
    goals: str | None
    sector_code: str | None
    requested_amount: int | None
    total_project_cost: int | None
    new_jobs_count: int | None
    implementation_months: int | None
    investment_term_months: int | None
    projected_annual_revenue: int | None
    payback_months: int | None


def application_facts(session: Session, application_id: UUID) -> ApplicationFacts | None:
    application = session.get(Application, application_id)
    if application is None:
        return None
    return ApplicationFacts(
        id=application.id,
        status=ApplicationStatus(application.status),
        number=application.number,
        title=application.title,
        description=application.description,
        goals=application.goals,
        sector_code=sector_code(session, application.sector_id) if application.sector_id else None,
        requested_amount=application.requested_amount,
        total_project_cost=application.total_project_cost,
        new_jobs_count=application.new_jobs_count,
        implementation_months=application.implementation_months,
        investment_term_months=application.investment_term_months,
        projected_annual_revenue=application.projected_annual_revenue,
        payback_months=application.payback_months,
    )

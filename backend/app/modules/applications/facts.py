from datetime import date, datetime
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
    own_contribution: int | None = None
    current_annual_revenue: int | None = None
    projected_annual_net_profit: int | None = None
    submitted_at: datetime | None = None
    company_registration_date: date | None = None
    company_employees_count: int | None = None


def _snapshot_date(snapshot: dict[str, object] | None) -> date | None:
    value = (snapshot or {}).get("registration_date")
    return date.fromisoformat(value) if isinstance(value, str) else None


def _snapshot_int(snapshot: dict[str, object] | None, key: str) -> int | None:
    value = (snapshot or {}).get(key)
    return value if isinstance(value, int) else None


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
        own_contribution=application.own_contribution,
        current_annual_revenue=application.current_annual_revenue,
        projected_annual_net_profit=application.projected_annual_net_profit,
        submitted_at=application.submitted_at,
        company_registration_date=_snapshot_date(application.company_snapshot),
        company_employees_count=_snapshot_int(application.company_snapshot, "employees_count"),
    )

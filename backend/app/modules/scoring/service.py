from dataclasses import asdict
from datetime import date, datetime
from pathlib import Path
from uuid import UUID

from pydantic import BaseModel, ValidationError
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modules.applications.public import ApplicationFacts, application_facts
from app.modules.rules.public import active_profile
from app.modules.scoring.explain import explain, load_pipeline
from app.modules.scoring.features import FeatureInput, Features, build_features
from app.modules.scoring.models import RiskModel, RiskScore


class ScoringUnavailableError(Exception):
    def __init__(self, code: str) -> None:
        super().__init__(code)
        self.code = code


def active_model(session: Session) -> RiskModel | None:
    return session.scalars(select(RiskModel).where(RiskModel.is_active.is_(True))).first()


class CompleteFacts(BaseModel):
    requested_amount: int
    total_project_cost: int
    own_contribution: int
    investment_term_months: int
    payback_months: int
    submitted_at: datetime
    company_registration_date: date
    company_employees_count: int
    current_annual_revenue: int
    projected_annual_revenue: int
    projected_annual_net_profit: int
    new_jobs_count: int
    sector_code: str


def feature_input(facts: ApplicationFacts, priority: set[str]) -> FeatureInput | None:
    try:
        complete = CompleteFacts.model_validate(facts.model_dump())
    except ValidationError:
        return None
    return FeatureInput(
        requested_amount=complete.requested_amount,
        total_project_cost=complete.total_project_cost,
        own_contribution=complete.own_contribution,
        investment_term_months=complete.investment_term_months,
        payback_months=complete.payback_months,
        registration_date=complete.company_registration_date,
        submitted_on=complete.submitted_at.date(),
        employees_count=complete.company_employees_count,
        current_annual_revenue=complete.current_annual_revenue,
        projected_annual_revenue=complete.projected_annual_revenue,
        projected_annual_net_profit=complete.projected_annual_net_profit,
        new_jobs_count=complete.new_jobs_count,
        sector_code=complete.sector_code,
        is_priority_sector=complete.sector_code in priority,
    )


def application_features(session: Session, application_id: UUID) -> Features:
    facts = application_facts(session, application_id)
    if facts is None:
        raise ScoringUnavailableError("resource.not_found")
    priority = active_profile(session).config.parameters.get("priority_sector_codes", [])
    data = feature_input(facts, set(priority) if isinstance(priority, list) else set())
    if data is None:
        raise ScoringUnavailableError("risk.input_missing")
    return build_features(data)


def score_application(session: Session, application_id: UUID, models_dir: Path) -> RiskScore:
    model = active_model(session)
    if model is None:
        raise ScoringUnavailableError("risk.model_missing")
    features = application_features(session, application_id)
    pipeline = load_pipeline(models_dir / model.artifact_path, model.artifact_sha256)
    explanation = explain(pipeline, features)
    score = RiskScore(
        application_id=application_id,
        risk_model_id=model.id,
        score=explanation.score,
        band=explanation.band.value,
        base_value=explanation.base_value,
        contributions=[asdict(item) for item in explanation.contributions],
        features=dict(features),
    )
    session.add(score)
    session.flush()
    return score


def latest_score(session: Session, application_id: UUID) -> RiskScore | None:
    return session.scalars(
        select(RiskScore)
        .where(RiskScore.application_id == application_id)
        .order_by(RiskScore.created_at.desc())
    ).first()

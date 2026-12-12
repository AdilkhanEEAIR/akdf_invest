from datetime import datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.db import get_session
from app.core.errors import AppError
from app.modules.applications.public import ApplicationStatus, application_facts
from app.modules.auth.public import require_roles
from app.modules.scoring.jobs import enqueue_scoring
from app.modules.scoring.models import RiskBand, RiskModel
from app.modules.scoring.registry import LIMITATIONS
from app.modules.scoring.service import ScoringUnavailableError, active_model, latest_score
from app.modules.users.public import UserRead, UserRole

router = APIRouter(tags=["scoring"])

DbSession = Annotated[Session, Depends(get_session)]
Reviewer = Annotated[
    UserRead, Depends(require_roles(UserRole.ANALYST, UserRole.BOARD, UserRole.ADMIN))
]
Analyst = Annotated[UserRead, Depends(require_roles(UserRole.ANALYST))]
INACTIVE = frozenset({ApplicationStatus.DRAFT, ApplicationStatus.WITHDRAWN})


class ContributionRead(BaseModel):
    feature: str
    value: float | str
    contribution: float


class RiskScoreRead(BaseModel):
    id: UUID
    application_id: UUID
    score: float
    band: RiskBand
    base_value: float
    contributions: list[ContributionRead]
    features: dict[str, float | str]
    model_version: str
    created_at: datetime


class RiskModelRead(BaseModel):
    version: str
    algorithm: str
    metrics: dict[str, object]
    feature_names: list[str]
    dataset_meta: dict[str, object]
    limitations: list[str]
    created_at: datetime


class ScoringStarted(BaseModel):
    job_id: UUID


@router.get("/applications/{application_id}/risk-score")
def get_risk_score(application_id: UUID, _: Reviewer, session: DbSession) -> RiskScoreRead:
    score = latest_score(session, application_id)
    if score is None:
        raise AppError("resource.not_found", 404)
    model = session.get(RiskModel, score.risk_model_id)
    return RiskScoreRead.model_validate(
        {
            "id": score.id,
            "application_id": score.application_id,
            "score": score.score,
            "band": score.band,
            "base_value": score.base_value,
            "contributions": score.contributions,
            "features": score.features,
            "model_version": model.version if model else "",
            "created_at": score.created_at,
        }
    )


@router.post("/applications/{application_id}/risk-score", status_code=status.HTTP_202_ACCEPTED)
def recalculate(application_id: UUID, user: Analyst, session: DbSession) -> ScoringStarted:
    facts = application_facts(session, application_id)
    if facts is None:
        raise AppError("resource.not_found", 404)
    if facts.status in INACTIVE:
        raise AppError("application.invalid_transition", 409)
    try:
        job = enqueue_scoring(session, application_id, created_by_id=user.id, manual=True)
    except ScoringUnavailableError as error:
        raise AppError(error.code, 409) from error
    session.commit()
    return ScoringStarted(job_id=job.id)


@router.get("/risk-model")
def get_risk_model(_: Reviewer, session: DbSession) -> RiskModelRead:
    model = active_model(session)
    if model is None:
        raise AppError("risk.model_missing", 404)
    return RiskModelRead(
        version=model.version,
        algorithm=model.algorithm,
        metrics=model.metrics,
        feature_names=model.feature_names,
        dataset_meta=model.dataset_meta,
        limitations=list(LIMITATIONS),
        created_at=model.created_at,
    )

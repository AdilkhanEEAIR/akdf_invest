from uuid import UUID

from sqlalchemy.orm import Session

from app.modules.rules.engine import EvaluationResult, Overall, RuleInput, RuleResult, evaluate
from app.modules.rules.evaluation_service import (
    ActiveProfile,
    StoredEvaluation,
    active_profile,
    applications_with_overall,
    latest_evaluation,
    latest_overall,
    sector_code,
    store_evaluation,
)
from app.modules.rules.repository import ReferenceRepository
from app.modules.rules.router import router
from app.modules.rules.schemas import FundProfileConfig, RulesText


def is_active_region(session: Session, region_id: UUID) -> bool:
    return ReferenceRepository(session).active_region(region_id) is not None


def is_active_sector(session: Session, sector_id: UUID) -> bool:
    return ReferenceRepository(session).active_sector(sector_id) is not None


__all__ = [
    "ActiveProfile",
    "EvaluationResult",
    "FundProfileConfig",
    "Overall",
    "RuleInput",
    "RuleResult",
    "RulesText",
    "StoredEvaluation",
    "active_profile",
    "applications_with_overall",
    "evaluate",
    "is_active_region",
    "is_active_sector",
    "latest_evaluation",
    "latest_overall",
    "router",
    "sector_code",
    "store_evaluation",
]

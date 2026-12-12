from dataclasses import dataclass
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


@dataclass(frozen=True)
class ReferenceIds:
    sectors: dict[str, UUID]
    regions: dict[str, UUID]


def reference_ids(session: Session) -> ReferenceIds:
    repository = ReferenceRepository(session)
    return ReferenceIds(
        sectors={sector.code: sector.id for sector in repository.sectors()},
        regions={region.code: region.id for region in repository.regions()},
    )


@dataclass(frozen=True)
class SectorEntry:
    code: str
    name: str


def sector_catalog(session: Session) -> list[SectorEntry]:
    return [
        SectorEntry(code=sector.code, name=sector.name_en)
        for sector in ReferenceRepository(session).sectors()
    ]


def prohibited_activity_codes(session: Session) -> list[str]:
    value = active_profile(session).config.parameters.get("prohibited_activity_codes", [])
    return [str(code) for code in value] if isinstance(value, list) else []


def is_active_region(session: Session, region_id: UUID) -> bool:
    return ReferenceRepository(session).active_region(region_id) is not None


def is_active_sector(session: Session, sector_id: UUID) -> bool:
    return ReferenceRepository(session).active_sector(sector_id) is not None


__all__ = [
    "ActiveProfile",
    "EvaluationResult",
    "FundProfileConfig",
    "Overall",
    "ReferenceIds",
    "RuleInput",
    "RuleResult",
    "RulesText",
    "SectorEntry",
    "StoredEvaluation",
    "active_profile",
    "applications_with_overall",
    "evaluate",
    "is_active_region",
    "is_active_sector",
    "latest_evaluation",
    "latest_overall",
    "prohibited_activity_codes",
    "reference_ids",
    "router",
    "sector_catalog",
    "sector_code",
    "store_evaluation",
]

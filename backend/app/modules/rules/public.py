from dataclasses import dataclass
from uuid import UUID

from sqlalchemy.orm import Session

from app.modules.rules.admin_service import (
    FundProfileRead,
    FundProfileWrite,
    RegionCreate,
    RegionUpdate,
    SectorCreate,
    SectorUpdate,
    create_region,
    create_sector,
    read_profile,
    save_profile,
    second_step_roles,
    set_required_document_kinds,
    update_region,
    update_sector,
)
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
from app.modules.rules.models import FundProfile, Region, Sector
from app.modules.rules.public_service import RegionItem, SectorItem, rejection_reasons
from app.modules.rules.public_service import regions as region_items
from app.modules.rules.public_service import sectors as sector_items
from app.modules.rules.repository import ReferenceRepository
from app.modules.rules.router import router
from app.modules.rules.schemas import (
    FundProfileConfig,
    ReviewStageConfig,
    RulesText,
    RulesTextItem,
    VotingConfig,
)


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


@dataclass(frozen=True)
class ProfileInfo:
    code: str
    name: str
    version: int


def profile_info(session: Session, profile_id: UUID) -> ProfileInfo | None:
    profile = session.get(FundProfile, profile_id)
    if profile is None:
        return None
    return ProfileInfo(code=profile.code, name=profile.name, version=profile.version)


def _localized(item: Sector | Region | None, locale: str) -> str | None:
    if item is None:
        return None
    names = {"ru": item.name_ru, "ky": item.name_ky, "en": item.name_en}
    return names.get(locale, item.name_ru)


def sector_name(session: Session, sector_id: UUID | None, locale: str) -> str | None:
    return _localized(session.get(Sector, sector_id) if sector_id else None, locale)


def region_name(session: Session, region_id: UUID | None, locale: str) -> str | None:
    return _localized(session.get(Region, region_id) if region_id else None, locale)


def active_profile_texts(session: Session, locale: str) -> list[RulesTextItem]:
    profile = ReferenceRepository(session).active_profile()
    if profile is None:
        return []
    texts = RulesText.model_validate(profile.rules_text)
    return {"ky": texts.ky, "en": texts.en}.get(locale, texts.ru)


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
    "FundProfileRead",
    "FundProfileWrite",
    "Overall",
    "ProfileInfo",
    "ReferenceIds",
    "RegionCreate",
    "RegionItem",
    "RegionUpdate",
    "ReviewStageConfig",
    "RuleInput",
    "RuleResult",
    "RulesText",
    "RulesTextItem",
    "SectorCreate",
    "SectorEntry",
    "SectorItem",
    "SectorUpdate",
    "StoredEvaluation",
    "VotingConfig",
    "active_profile",
    "active_profile_texts",
    "applications_with_overall",
    "create_region",
    "create_sector",
    "evaluate",
    "is_active_region",
    "is_active_sector",
    "latest_evaluation",
    "latest_overall",
    "profile_info",
    "prohibited_activity_codes",
    "read_profile",
    "reference_ids",
    "region_items",
    "region_name",
    "rejection_reasons",
    "router",
    "save_profile",
    "second_step_roles",
    "sector_catalog",
    "sector_code",
    "sector_items",
    "sector_name",
    "set_required_document_kinds",
    "store_evaluation",
    "update_region",
    "update_sector",
]

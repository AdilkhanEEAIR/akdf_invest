from typing import Literal

from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import AppError, ErrorDetail
from app.core.i18n.translator import Locale
from app.modules.rules.engine import EvaluationResult, RuleInput, evaluate
from app.modules.rules.evaluation_service import active_profile
from app.modules.rules.models import FundProfile, RejectionReason
from app.modules.rules.repository import ReferenceRepository
from app.modules.rules.schemas import RulesText, RulesTextItem

MAX_AMOUNT = 1_000_000_000_000


class SectorItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    code: str
    name_ru: str
    name_ky: str
    name_en: str
    is_active: bool
    is_priority: bool


class RegionItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    code: str
    name_ru: str
    name_ky: str
    name_en: str
    latitude: float
    longitude: float
    is_active: bool


class FundConditions(BaseModel):
    name: str
    currency: str
    decision_deadline_months: int
    parameters: dict[str, list[str] | float]
    required_document_kinds: list[str]
    conditions: list[RulesTextItem]


class PrecheckRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    country_code: str = Field(pattern=r"^[A-Z]{2}$")
    sector_id: str
    financing_type: Literal["equity", "loan", "grant"]
    total_project_cost: int = Field(ge=1_000, le=MAX_AMOUNT)
    own_contribution: int = Field(ge=0, le=MAX_AMOUNT)
    requested_amount: int = Field(gt=0, le=MAX_AMOUNT)
    investment_term_months: int = Field(ge=1, le=240)
    has_prohibited_activity: bool


def sectors(session: Session, *, include_inactive: bool = False) -> list[SectorItem]:
    priority = active_profile(session).config.parameters.get("priority_sector_codes", [])
    priority_codes = set(priority) if isinstance(priority, list) else set()
    return [
        SectorItem(
            id=str(sector.id),
            code=sector.code,
            name_ru=sector.name_ru,
            name_ky=sector.name_ky,
            name_en=sector.name_en,
            is_active=sector.is_active,
            is_priority=sector.code in priority_codes,
        )
        for sector in ReferenceRepository(session).sectors(include_inactive=include_inactive)
    ]


def regions(session: Session, *, include_inactive: bool = False) -> list[RegionItem]:
    return [
        RegionItem.model_validate(
            {
                "id": str(region.id),
                "code": region.code,
                "name_ru": region.name_ru,
                "name_ky": region.name_ky,
                "name_en": region.name_en,
                "latitude": region.latitude,
                "longitude": region.longitude,
                "is_active": region.is_active,
            }
        )
        for region in ReferenceRepository(session).regions(include_inactive=include_inactive)
    ]


def _active_profile_row(session: Session) -> FundProfile:
    profile = ReferenceRepository(session).active_profile()
    if profile is None:
        raise AppError("resource.not_found", 404)
    return profile


def fund_conditions(session: Session, locale: Locale) -> FundConditions:
    row = _active_profile_row(session)
    config = active_profile(session).config
    text = RulesText.model_validate(row.rules_text)
    return FundConditions(
        name=row.name,
        currency=config.currency,
        decision_deadline_months=config.decision_deadline_months,
        parameters=config.parameters,
        required_document_kinds=list(config.required_document_kinds),
        conditions=getattr(text, locale),
    )


def precheck(session: Session, request: PrecheckRequest, locale: Locale) -> EvaluationResult:
    known = {item.id: item.code for item in sectors(session)}
    if request.sector_id not in known:
        raise AppError(
            "validation.failed",
            422,
            details=[ErrorDetail(field="sector_id", code="not_found", message="unknown sector")],
        )
    config = active_profile(session).config
    prohibited = config.parameters.get("prohibited_activity_codes", [])
    codes = prohibited if isinstance(prohibited, list) else []
    data = RuleInput(
        country_code=request.country_code,
        financing_type=request.financing_type,
        requested_amount=request.requested_amount,
        own_contribution=request.own_contribution,
        total_project_cost=request.total_project_cost,
        investment_term_months=request.investment_term_months,
        prohibited_flags=dict.fromkeys(codes, request.has_prohibited_activity),
        sector_code=known[request.sector_id],
    )
    return evaluate(config, data, locale)


class ReasonItem(BaseModel):
    code: str
    name: str


def rejection_reasons(session: Session, locale: Locale) -> list[ReasonItem]:
    rows = session.scalars(select(RejectionReason).order_by(RejectionReason.position))
    return [ReasonItem(code=row.code, name=str(getattr(row, f"name_{locale}"))) for row in rows]

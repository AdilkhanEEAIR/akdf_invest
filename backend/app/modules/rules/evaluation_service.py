from collections.abc import Collection
from datetime import datetime
from typing import Any, get_args
from uuid import UUID

from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.core.i18n.translator import Locale
from app.modules.rules.engine import EvaluationResult, Overall, RuleInput, RuleResult, evaluate
from app.modules.rules.evaluation_repository import RuleEvaluationRepository
from app.modules.rules.models import RuleEvaluation
from app.modules.rules.repository import ReferenceRepository
from app.modules.rules.schemas import FundProfileConfig

LOCALES: tuple[Locale, ...] = get_args(Locale)


class ActiveProfile(BaseModel):
    id: UUID
    version: int
    config: FundProfileConfig


class StoredEvaluation(BaseModel):
    overall: Overall
    results: list[RuleResult]
    fund_profile_version: int
    created_at: datetime


def active_profile(session: Session) -> ActiveProfile:
    profile = ReferenceRepository(session).active_profile()
    if profile is None:
        raise AppError("resource.not_found", 404)
    return ActiveProfile(
        id=profile.id,
        version=profile.version,
        config=FundProfileConfig.model_validate(profile.config),
    )


def store_evaluation(
    session: Session,
    *,
    application_id: UUID,
    data: RuleInput,
    triggered_by_id: UUID | None,
) -> EvaluationResult:
    profile = active_profile(session)
    by_locale = {locale: evaluate(profile.config, data, locale) for locale in LOCALES}
    reference = by_locale[LOCALES[0]]
    results: list[dict[str, Any]] = []
    for index, result in enumerate(reference.results):
        stored = result.model_dump(mode="json", exclude={"explanation"})
        stored["explanations"] = {
            locale: evaluation.results[index].explanation
            for locale, evaluation in by_locale.items()
        }
        results.append(stored)
    RuleEvaluationRepository(session).add(
        RuleEvaluation(
            application_id=application_id,
            fund_profile_id=profile.id,
            fund_profile_version=profile.version,
            overall=reference.overall,
            results=results,
            input_snapshot=data.model_dump(mode="json"),
            triggered_by_id=triggered_by_id,
        )
    )
    return reference


def latest_evaluation(
    session: Session, application_id: UUID, locale: Locale
) -> StoredEvaluation | None:
    evaluation = RuleEvaluationRepository(session).latest(application_id)
    if evaluation is None:
        return None
    results = [
        RuleResult.model_validate(
            {key: value for key, value in item.items() if key != "explanations"}
            | {"explanation": item["explanations"][locale]}
        )
        for item in evaluation.results
    ]
    return StoredEvaluation.model_validate(
        {
            "overall": evaluation.overall,
            "results": results,
            "fund_profile_version": evaluation.fund_profile_version,
            "created_at": evaluation.created_at,
        }
    )


def sector_code(session: Session, sector_id: UUID | None) -> str | None:
    if sector_id is None:
        return None
    sector = ReferenceRepository(session).active_sector(sector_id)
    return sector.code if sector else None


def latest_overall(session: Session, application_ids: Collection[UUID]) -> dict[UUID, str]:
    if not application_ids:
        return {}
    return RuleEvaluationRepository(session).latest_overall(application_ids)


def applications_with_overall(session: Session, overall: Overall) -> set[UUID]:
    latest = RuleEvaluationRepository(session).latest_overall()
    return {application_id for application_id, value in latest.items() if value == overall}

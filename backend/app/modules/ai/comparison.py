from dataclasses import dataclass

from pydantic import BaseModel

from app.modules.ai.prompts import comparison as prompt
from app.modules.ai.schemas import (
    ComparisonResult,
    ComparisonRow,
    ComparisonStatus,
    Explanations,
    ExtractionResult,
    IndicatorRead,
)
from app.modules.ai.types import AllProvidersFailedError, LLMGateway, LLMRequest, LLMTask
from app.modules.applications.public import ApplicationFacts

NUMERIC_FIELDS = (
    "requested_amount",
    "total_project_cost",
    "new_jobs_count",
    "implementation_months",
    "investment_term_months",
    "projected_annual_revenue",
    "payback_months",
)


@dataclass(frozen=True)
class ComparisonInput:
    facts: ApplicationFacts
    extraction: ExtractionResult
    tolerance_percent: float


class Compared(BaseModel):
    result: ComparisonResult
    provider: str | None
    model: str | None


def deviation_status(
    form: float | None, document: float | str | None, tolerance: float
) -> tuple[ComparisonStatus, float | None]:
    if document is None:
        return "missing_in_document", None
    if form is None or not isinstance(document, float | int):
        return "not_comparable", None
    if form == 0:
        return ("match" if document == 0 else "mismatch"), None
    deviation = round((float(document) - form) / form * 100, 1)
    return ("match" if abs(deviation) <= tolerance else "mismatch"), deviation


def _row(
    field: str, form: float | str | None, found: IndicatorRead, tolerance: float
) -> ComparisonRow:
    if isinstance(form, str) or form is None:
        status: ComparisonStatus = (
            "missing_in_document" if found.value is None else "not_comparable"
        )
        deviation = None
    else:
        status, deviation = deviation_status(float(form), found.value, tolerance)
    return ComparisonRow(
        field=field,
        form_value=form,
        document_value=found.value,
        unit=found.unit,
        status=status,
        deviation_percent=deviation,
        quote=found.quote,
        page=found.page,
        verified=found.verified,
    )


def compare_numbers(data: ComparisonInput) -> list[ComparisonRow]:
    facts = data.facts.model_dump()
    rows = []
    for field in NUMERIC_FIELDS:
        value = facts.get(field)
        form = float(value) if isinstance(value, int | float) else None
        rows.append(_row(field, form, data.extraction.indicators[field], data.tolerance_percent))
    rows.append(_row("sector", data.facts.sector_code, data.extraction.indicators["sector"], 0))
    return rows


def compare(gateway: LLMGateway, data: ComparisonInput, *, use_cache: bool = True) -> Compared:
    rows = compare_numbers(data)
    mismatched = [row for row in rows if row.status == "mismatch"]
    if not mismatched:
        return Compared(
            result=ComparisonResult(
                tolerance_percent=data.tolerance_percent, rows=rows, explanations_available=True
            ),
            provider=None,
            model=None,
        )
    request = LLMRequest(
        task=LLMTask.COMPARISON,
        prompt_version=prompt.PROMPT_VERSION,
        system=prompt.SYSTEM,
        user=prompt.build_user(mismatched),
        max_output_tokens=prompt.MAX_OUTPUT_TOKENS,
        application_id=data.facts.id,
        use_cache=use_cache,
    )
    try:
        answer = gateway.complete(request, Explanations)
    except AllProvidersFailedError:
        return Compared(
            result=ComparisonResult(
                tolerance_percent=data.tolerance_percent, rows=rows, explanations_available=False
            ),
            provider=None,
            model=None,
        )
    texts = {item.field: item.explanation for item in answer.data.explanations}
    explained = [
        row.model_copy(update={"explanation": texts.get(row.field)})
        if row.status == "mismatch"
        else row
        for row in rows
    ]
    return Compared(
        result=ComparisonResult(
            tolerance_percent=data.tolerance_percent, rows=explained, explanations_available=True
        ),
        provider=answer.provider,
        model=answer.model,
    )

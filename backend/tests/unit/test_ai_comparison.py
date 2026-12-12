from uuid import uuid4

from pydantic import BaseModel

from app.modules.ai.comparison import ComparisonInput, compare, compare_numbers
from app.modules.ai.public import LLMRequest, LLMResult
from app.modules.ai.schemas import ExtractionResult, IndicatorRead
from app.modules.ai.types import AllProvidersFailedError
from app.modules.applications.public import ApplicationFacts, ApplicationStatus

FACTS = ApplicationFacts(
    id=uuid4(),
    status=ApplicationStatus.IN_REVIEW,
    number="APP-000002",
    title="Hydro",
    description=None,
    goals=None,
    sector_code="energy",
    requested_amount=450_000,
    total_project_cost=1_000_000,
    new_jobs_count=0,
    implementation_months=24,
    investment_term_months=None,
    projected_annual_revenue=900_000,
    payback_months=48,
)


def found(value: float | str | None, quote: str | None = "quote") -> IndicatorRead:
    return IndicatorRead(
        value=value,
        unit="USD",
        quote=quote if value is not None else None,
        page=1 if value is not None else None,
        confidence=0.9 if value is not None else 0,
        verified=value is not None,
    )


EXTRACTION = ExtractionResult(
    indicators={
        "requested_amount": found(520_000.0),
        "total_project_cost": found(1_040_000.0),
        "sector": found("Small hydropower"),
        "new_jobs_count": found(0.0),
        "implementation_months": found(None),
        "investment_term_months": found(60.0),
        "projected_annual_revenue": found(500_000.0),
        "payback_months": found(48.0),
    },
    conflicts=[],
    chunk_count=1,
)
DATA = ComparisonInput(facts=FACTS, extraction=EXTRACTION, tolerance_percent=5)


class Gateway:
    def __init__(self, answer: object | None) -> None:
        self.answer = answer
        self.requests: list[LLMRequest] = []

    def complete[T: BaseModel](self, request: LLMRequest, schema: type[T]) -> LLMResult[T]:
        self.requests.append(request)
        if self.answer is None:
            message = "down"
            raise AllProvidersFailedError(message)
        return LLMResult[T](
            data=schema.model_validate(self.answer),
            provider="alpha",
            model="alpha-m",
            cached=False,
            prompt_tokens=None,
            completion_tokens=None,
        )


def test_numbers_are_compared_by_code_with_the_tolerance() -> None:
    rows = {row.field: row for row in compare_numbers(DATA)}

    assert (rows["requested_amount"].status, rows["requested_amount"].deviation_percent) == (
        "mismatch",
        15.6,
    )
    assert (rows["total_project_cost"].status, rows["total_project_cost"].deviation_percent) == (
        "match",
        4.0,
    )
    assert rows["new_jobs_count"].status == "match"
    assert rows["implementation_months"].status == "missing_in_document"
    assert rows["investment_term_months"].status == "not_comparable"
    assert rows["projected_annual_revenue"].deviation_percent == -44.4
    assert (rows["sector"].status, rows["sector"].form_value) == ("not_comparable", "energy")
    assert list(rows)[-1] == "sector"


def test_only_mismatches_are_sent_for_explanations() -> None:
    gateway = Gateway(
        {
            "explanations": [
                {"field": "requested_amount", "explanation": "Суммы различаются."},
                {"field": "sector", "explanation": "Лишнее объяснение."},
            ]
        }
    )

    compared = compare(gateway, DATA)

    rows = {row.field: row for row in compared.result.rows}
    assert rows["requested_amount"].explanation == "Суммы различаются."
    assert rows["projected_annual_revenue"].explanation is None
    assert rows["sector"].explanation is None
    assert compared.result.explanations_available is True
    assert (compared.provider, compared.model) == ("alpha", "alpha-m")
    assert "requested_amount" in gateway.requests[0].user
    assert "total_project_cost" not in gateway.requests[0].user


def test_comparison_survives_without_ai() -> None:
    compared = compare(Gateway(None), DATA)

    assert compared.result.explanations_available is False
    assert (compared.provider, compared.model) == (None, None)
    assert compared.result.rows[0].status == "mismatch"


def test_no_mismatch_means_no_ai_call() -> None:
    gateway = Gateway({"explanations": []})
    facts = FACTS.model_copy(
        update={"requested_amount": 520_000, "projected_annual_revenue": 500_000}
    )

    compared = compare(gateway, ComparisonInput(facts, EXTRACTION, 5))

    assert gateway.requests == []
    assert compared.result.explanations_available is True

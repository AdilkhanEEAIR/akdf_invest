from uuid import uuid4

from app.modules.ai.classification import ClassificationInput, build_request, interpret
from app.modules.ai.prompts import classification as prompt
from app.modules.ai.schemas import Classification
from app.modules.applications.public import ApplicationFacts, ApplicationStatus
from app.modules.rules.public import SectorEntry

FACTS = ApplicationFacts(
    id=uuid4(),
    status=ApplicationStatus.IN_REVIEW,
    number="APP-000010",
    title="Entertainment centre",
    description="Bowling and cinema",
    goals=None,
    sector_code="tourism",
    requested_amount=400_000,
    total_project_cost=1_000_000,
    new_jobs_count=25,
    implementation_months=24,
    investment_term_months=60,
    projected_annual_revenue=900_000,
    payback_months=48,
)
DATA = ClassificationInput(
    facts=FACTS,
    sectors=[SectorEntry("tourism", "Tourism"), SectorEntry("energy", "Energy")],
    categories=["gambling", "political_parties"],
    plan_text="The upper floor holds a gaming hall with slot machines. " + "x" * 30_000,
)


def test_the_prompt_lists_codes_and_stays_within_the_input_budget() -> None:
    request = build_request(DATA)

    assert len(request.user) <= prompt.INPUT_CHARS
    assert "- tourism: Tourism" in request.user
    assert "- gambling: gambling, casinos, betting, slot machines or lotteries" in request.user
    assert "Goals: -" in request.user
    assert request.application_id == FACTS.id


def test_unknown_codes_are_dropped_and_quotes_are_checked() -> None:
    answer = Classification.model_validate(
        {
            "sector_code": "casino",
            "sector_confidence": 0.9,
            "signals": [
                {
                    "category": "gambling",
                    "quote": "gaming hall with  SLOT machines",
                    "confidence": 0.9,
                },
                {"category": "gambling", "quote": "roulette tables", "confidence": 0.4},
                {"category": "weapons", "quote": "slot machines", "confidence": 0.9},
            ],
        }
    )

    result = interpret(answer, DATA, build_request(DATA).user)

    assert (result.sector_code, result.sector_confidence, result.matches_form) == (None, 0, None)
    assert [(item.category, item.verified) for item in result.signals] == [
        ("gambling", True),
        ("gambling", False),
    ]


def test_the_sector_is_compared_with_the_form() -> None:
    answer = Classification(sector_code="energy", sector_confidence=0.6)

    result = interpret(answer, DATA, "")

    assert (result.sector_code, result.form_sector_code, result.matches_form) == (
        "energy",
        "tourism",
        False,
    )
    assert result.signals == []

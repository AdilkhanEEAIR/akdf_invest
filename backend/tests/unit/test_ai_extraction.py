import pytest

from app.modules.ai.extraction import chunk_pages, merge
from app.modules.ai.schemas import ExtractedIndicators

PAGES = ["Summary. The company asks the fund for 520,000 USD.", "It creates 40 new jobs."]


def answer(**found: dict[str, object]) -> ExtractedIndicators:
    empty: dict[str, object] = {"value": None, "confidence": 0}
    names = ExtractedIndicators.model_fields
    return ExtractedIndicators.model_validate({name: found.get(name, empty) for name in names})


def test_pages_are_grouped_into_chunks_below_the_limit() -> None:
    pages = ["a" * 40, "b" * 40, "c" * 40, "d" * 200]

    chunks = chunk_pages(pages, limit=100)

    assert [[number for number, _ in chunk] for chunk in chunks] == [[1, 2], [3], [4]]


def test_values_keep_quotes_and_are_checked_against_the_page() -> None:
    result = merge(
        [
            answer(
                requested_amount={
                    "value": 520000,
                    "unit": "USD",
                    "quote": "asks the fund for  520,000 usd",
                    "page": 1,
                    "confidence": 0.9,
                },
                new_jobs_count={
                    "value": 45,
                    "quote": "It creates 45 new jobs.",
                    "page": 2,
                    "confidence": 0.8,
                },
                payback_months={
                    "value": 72,
                    "quote": "Payback 72 months",
                    "page": 9,
                    "confidence": 0.5,
                },
            )
        ],
        PAGES,
    )

    amount = result.indicators["requested_amount"]
    assert (amount.value, amount.page, amount.verified) == (520000, 1, True)
    assert result.indicators["new_jobs_count"].verified is False
    assert result.indicators["payback_months"].page is None
    missing = result.indicators["total_project_cost"]
    assert (missing.value, missing.quote, missing.verified) == (None, None, False)
    assert (result.conflicts, result.chunk_count) == ([], 1)


def test_chunks_are_merged_by_verification_and_confidence() -> None:
    first = answer(
        new_jobs_count={"value": 40, "quote": "40 new jobs", "page": 2, "confidence": 0.6}
    )
    second = answer(
        new_jobs_count={"value": 35, "quote": "35 new jobs", "page": 2, "confidence": 0.9},
        sector={"value": "Energy", "quote": "Summary", "page": 1, "confidence": 0.4},
    )

    result = merge([first, second], PAGES)

    assert result.indicators["new_jobs_count"].value == 40
    assert result.indicators["sector"].value == "Energy"
    assert result.conflicts == ["new_jobs_count"]
    assert result.chunk_count == 2


def test_a_found_value_without_a_quote_is_rejected_by_the_schema() -> None:
    with pytest.raises(ValueError, match="quote and a page"):
        answer(requested_amount={"value": 1, "confidence": 1})

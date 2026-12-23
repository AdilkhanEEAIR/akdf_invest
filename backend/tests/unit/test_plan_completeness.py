from app.modules.ai.completeness import merge
from app.modules.ai.prompts.plan_sections import SECTIONS
from app.modules.ai.schemas import CompletenessResult, PlanSections, SectionRead

PAGES = ["Summary. We build a cold store.", "The market grows by 8 percent a year."]


def answer(**changes: dict[str, object]) -> PlanSections:
    sections = []
    for code in SECTIONS:
        base: dict[str, object] = {"code": code, "status": "missing"}
        sections.append(base | changes.get(code, {}))
    return PlanSections.model_validate({"sections": sections})


def found(status: str, quote: str | None, page: int | None, **more: object) -> dict[str, object]:
    return {"status": status, "quote": quote, "page": page, **more}


def section(result: CompletenessResult, code: str) -> SectionRead:
    return next(item for item in result.sections if item.code == code)


def test_a_full_plan_has_every_section() -> None:
    full = {code: found("present", "we build a  COLD store", 1) for code in SECTIONS}

    result = merge([answer(**full)], PAGES)

    assert [item.code for item in result.sections] == list(SECTIONS)
    assert result.counts.model_dump() == {
        "present": 12,
        "partial": 0,
        "missing": 0,
        "unverified": 0,
    }


def test_a_missing_and_a_partial_section_are_told_apart() -> None:
    result = merge(
        [
            answer(
                summary=found("present", "We build a cold store.", 1),
                market=found("partial", "The market grows", 2, lacks="Нет объёма рынка."),
            )
        ],
        PAGES,
    )

    assert section(result, "market").lacks == "Нет объёма рынка."
    assert section(result, "risks").status == "missing"
    assert (result.counts.present, result.counts.partial, result.counts.missing) == (1, 1, 10)


def test_an_invented_quote_leaves_the_section_unverified() -> None:
    result = merge(
        [
            answer(
                summary=found("present", "We build a hotel.", 1),
                market=found("present", "The market grows", 1),
                risks=found("partial", None, None),
                staff=found("present", "We build", 9),
            )
        ],
        PAGES,
    )

    assert {section(result, code).status for code in ("summary", "market", "risks", "staff")} == {
        "unverified"
    }
    assert section(result, "summary").quote == "We build a hotel."
    assert section(result, "staff").page is None


def test_silence_about_a_section_is_not_a_missing_section() -> None:
    silent = PlanSections.model_validate({"sections": [{"code": "unknown", "status": "missing"}]})

    result = merge([silent], PAGES)

    assert result.counts.unverified == 12


def test_the_best_part_of_a_long_plan_wins() -> None:
    first = answer(market=found("present", "Invented", 1))
    second = answer(market=found("partial", "The market grows", 2))

    result = merge([first, second], PAGES)

    assert section(result, "market").status == "partial"
    assert section(result, "risks").status == "missing"
    assert result.chunk_count == 2

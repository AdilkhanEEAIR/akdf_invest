from typing import Any
from uuid import uuid4

import pytest

from app.modules.ai.financial_model import ModelFileError, ModelInput, calculate, open_sheets
from app.modules.ai.model_reading import PeriodCheck, sheets_text
from app.modules.ai.schemas import FinancialModelResult, ModelRows
from app.modules.applications.public import ApplicationFacts, ApplicationStatus
from tests.workbook_factory import rows_workbook

YEARLY: list[list[object]] = [
    ["Thousand USD", 2027, 2028, 2029, 2030],
    ["Revenue", 0, 100, 200, 300],
    ["Costs", 0, 60, 90, 120],
    ["Investment", 150, 0, None, 0],
    ["Net profit", 0, 30, 90, 150],
    ["Net flow", -150, 40, 110, 180],
]


def facts(**changes: object) -> ApplicationFacts:
    values: dict[str, object] = {
        "id": uuid4(),
        "status": ApplicationStatus.IN_REVIEW,
        "number": None,
        "title": None,
        "description": None,
        "goals": None,
        "sector_code": None,
        "requested_amount": None,
        "total_project_cost": None,
        "new_jobs_count": None,
        "implementation_months": None,
        "investment_term_months": None,
        "projected_annual_revenue": 100_000,
        "payback_months": None,
        "projected_annual_net_profit": 60_000,
    }
    return ApplicationFacts.model_validate(values | changes)


def answer(step: str | None = "year", **ranges: Any) -> ModelRows:
    empty = dict.fromkeys(ModelRows.model_fields)
    found = {
        name: {"sheet": "Model", "range": value, "multiplier": 1000}
        if isinstance(value, str)
        else value
        for name, value in ranges.items()
    }
    return ModelRows.model_validate(empty | found | {"step": step})


FULL = {
    "periods": "B1:E1",
    "revenue": "B2:E2",
    "operating_costs": "B3:E3",
    "capital_costs": "B4:E4",
    "net_profit": "B5:E5",
    "net_cash_flow": "B6:E6",
}


def run(lines: list[list[object]], rows: ModelRows) -> FinancialModelResult:
    data = ModelInput(document_id=uuid4(), facts=facts(), tolerance_percent=5)
    return calculate(data, open_sheets(rows_workbook(*lines)), rows, truncated=False)


def problems(result: FinancialModelResult) -> dict[str, str | None]:
    return {row.name: row.problem for row in result.rows}


def test_a_full_model_gets_indicators_scenarios_and_a_comparison() -> None:
    result = run(YEARLY, answer(**FULL))

    assert (result.problem, result.flow_source) == (None, "row")
    assert result.periods == PeriodCheck.CONSECUTIVE
    assert result.base is not None
    assert (result.base.irr_percent, result.base.total) == (40.12, 180_000)
    assert result.base.payback_months == 36.0
    assert result.below_minimum is False
    totals = {case.code: case.result.total for case in result.scenarios if case.result}
    assert totals == {"revenue_down": 60_000, "costs_up": 139_500.0, "late_launch": 180_000}
    revenue, profit = result.form
    assert (revenue.model_value, revenue.status) == (100_000, "match")
    assert (profit.model_value, profit.status, profit.deviation_percent) == (
        30_000,
        "mismatch",
        -50.0,
    )


def test_the_flow_is_calculated_when_the_file_has_no_such_row() -> None:
    result = run(YEARLY, answer(**FULL | {"net_cash_flow": None}))

    assert result.flow_source == "calculated"
    assert result.base is not None
    assert result.base.total == 180_000


def test_negative_costs_mean_the_same_as_positive() -> None:
    lines = [list(line) for line in YEARLY]
    lines[2] = ["Costs", 0, -60, -90, -120]
    lines[3] = ["Investment", -150, 0, 0, 0]

    assert run(lines, answer(**FULL)).scenarios == run(YEARLY, answer(**FULL)).scenarios


def test_only_a_net_flow_leaves_two_scenarios_uncounted() -> None:
    result = run(YEARLY, answer(net_cash_flow="B6:E6"))

    assert [(case.code, case.result is None) for case in result.scenarios] == [
        ("revenue_down", True),
        ("costs_up", True),
        ("late_launch", False),
    ]
    assert result.periods == PeriodCheck.UNKNOWN
    assert {check.status for check in result.form} == {"missing_in_document"}


def test_a_low_rate_is_marked_and_a_missing_rate_is_not() -> None:
    weak = run([["Net flow", -100, 50, 52]], answer(net_cash_flow="B1:D1"))
    none = run([["Net flow", 10, 50, 52]], answer(net_cash_flow="B1:D1"))

    assert weak.below_minimum is True
    assert none.below_minimum is None
    assert none.base is not None
    assert none.base.irr_reason == "no_sign_change"


def test_quarters_are_read_as_quarters() -> None:
    lines: list[list[object]] = [
        ["", "Q3 2027", "Q4 2027", "Q1 2028", "Q2 2028", "Q3 2028"],
        ["Net flow", -100, 0, 0, 0, 110],
        ["Revenue", 0, 25, 25, 25, 25],
    ]

    result = run(lines, answer("quarter", periods="B1:F1", net_cash_flow="B2:F2", revenue="B3:F3"))

    assert result.periods == PeriodCheck.CONSECUTIVE
    assert result.base is not None
    assert result.base.irr_percent == 10.0
    assert result.form[0].model_value == 100_000


@pytest.mark.parametrize(
    ("reference", "problem"),
    [
        ("A2:E2", "not_numeric"),
        ("B9:E9", "outside_sheet"),
        ("B2:H2", "outside_sheet"),
        ("B2:E3", "range_invalid"),
        ("Revenue row", "range_invalid"),
        ({"sheet": "Other", "range": "B2:E2", "multiplier": 1}, "sheet_missing"),
        ("B2:D2", "misaligned"),
        ("Model!$B$2:$E$2", None),
        (None, "not_found"),
    ],
)
def test_a_wrong_address_is_explained(reference: object, problem: str | None) -> None:
    result = run(YEARLY, answer("year", **{**FULL, "revenue": reference}))

    assert problems(result)["revenue"] == problem
    assert (result.scenarios[0].result is None) is (problem is not None)


def test_a_total_column_breaks_the_periods() -> None:
    totals = ["Total", 600, 270, 150, 270, 180]
    lines = [[*line, total] for line, total in zip(YEARLY, totals, strict=True)]
    wide = {name: reference.replace("E", "F") for name, reference in FULL.items()}

    result = run(lines, answer(**wide))

    assert (result.problem, result.base, result.scenarios) == ("periods_broken", None, [])
    assert {check.model_value for check in result.form} == {None}


def test_missing_rows_or_step_are_named() -> None:
    assert run(YEARLY, answer(None)).problem == "rows_missing"
    assert run(YEARLY, answer(None, net_cash_flow="B6:E6")).problem == "step_unknown"


def test_files_that_cannot_be_counted_have_a_code() -> None:
    with pytest.raises(ModelFileError, match=r"ai\.file_unreadable"):
        open_sheets(b"PK broken")
    with pytest.raises(ModelFileError, match=r"ai\.file_without_values"):
        open_sheets(rows_workbook([1, "=A1*2"]))


def test_the_model_sees_addresses_and_short_runs_of_numbers() -> None:
    sheets = open_sheets(rows_workbook(["Revenue", *range(1, 13)], ["Note", None, 5]))

    assert sheets_text(sheets).sheets == [
        ("Model", ['A1 "Revenue"; B1:M1 = 1, 2, 3, ..., 12', 'A2 "Note"; C2 = 5'])
    ]


def test_a_long_workbook_is_shortened_and_marked() -> None:
    sheets = open_sheets(rows_workbook(*[[f"Row {number}", number] for number in range(100)]))

    shown = sheets_text(sheets, limit=500)

    assert shown.truncated is True
    assert sum(len(line) + 1 for _, lines in shown.sheets for line in lines) <= 500

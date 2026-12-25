from uuid import uuid4

import pytest

from app.modules.ai.draft_facts import DraftInput, RuleLine
from app.modules.ai.model_reading import PeriodCheck
from app.modules.ai.schemas import (
    ComparisonResult,
    ComparisonRow,
    FinancialModelResult,
    FlowIndicators,
    FormCheck,
    ScenarioRead,
)
from app.modules.applications.public import ApplicationFacts, ApplicationStatus

FACTS = ApplicationFacts(
    id=uuid4(),
    status=ApplicationStatus.IN_REVIEW,
    number="APP-000002",
    title="Small hydro plant",
    description=None,
    goals=None,
    sector_code="energy",
    requested_amount=450_000,
    total_project_cost=1_000_000,
    new_jobs_count=25,
    implementation_months=24,
    investment_term_months=60,
    projected_annual_revenue=900_000,
    payback_months=48,
)
PASSED = RuleLine("Доля фонда 45% не превышает предел 49%", "pass")
FAILED = RuleLine("Срок инвестиции 90 мес. превышает предел 84 мес.", "fail")


def flow(irr: float | None, payback: float | None) -> FlowIndicators:
    return FlowIndicators(irr_percent=irr, irr_reason=None, payback_months=payback, total=0)


def model(irr: float | None, payback: float | None) -> FinancialModelResult:
    return FinancialModelResult(
        document_id=uuid4(),
        truncated=False,
        step=None,
        periods=PeriodCheck.UNKNOWN,
        rows=[],
        flow_source=None,
        problem=None,
        base=flow(irr, payback),
        scenarios=[ScenarioRead(code="revenue_down", result=flow(-13.87, None))],
        minimum_irr_percent=8,
        below_minimum=None,
        tolerance_percent=5,
        form=[
            FormCheck(
                field="projected_annual_revenue",
                form_value=900_000,
                model_value=500_000,
                status="mismatch",
                deviation_percent=-44.4,
            )
        ],
    )


def row(field: str, form: float, plan: float | None) -> ComparisonRow:
    return ComparisonRow(
        field=field,
        form_value=form,
        document_value=plan,
        unit="USD" if field == "requested_amount" else "months",
        status="missing_in_document" if plan is None else "match" if plan == form else "mismatch",
        deviation_percent=None if plan is None else (plan - form) / form * 100,
        quote=None,
        page=None,
        verified=True,
    )


def draft_input(
    rule: RuleLine = PASSED,
    risk: str | None = None,
    model: FinancialModelResult | None = None,
    rows: list[ComparisonRow] | None = None,
) -> DraftInput:
    comparison = (
        ComparisonResult(tolerance_percent=5, rows=rows, explanations_available=False)
        if rows
        else None
    )
    return DraftInput(FACTS, [rule], comparison, risk, model, None)


def main(data: DraftInput) -> list[str]:
    return data.user().split("\n\n")[0].splitlines()[2:]


def test_the_main_findings_are_made_by_code() -> None:
    rows = [row("requested_amount", 450_000, 520_000), row("implementation_months", 24, 30)]

    assert main(draft_input(FAILED, "high", model(3.13, 97.6), rows)) == [
        "Срок инвестиции 90 мес. превышает предел 84 мес. (не выполнено)",
        "Доходность (IRR) по модели 3,1%, это ниже минимума фонда 8%",
        "Окупаемость по модели 97,6 мес., это дольше, чем в форме: 48 мес.",
        "Уровень риска высокий",
        "Форма расходится с бизнес-планом: запрошено у фонда, срок реализации",
        "Форма расходится с финансовой моделью: плановая годовая выручка",
    ]


def test_an_application_without_findings_says_so() -> None:
    data = draft_input()

    assert main(data) == ["по выполненным проверкам замечаний нет"]
    assert "Правила фонда:\nВыполнено 1 из 1\n" in data.user()
    assert PASSED.text not in data.user()


@pytest.mark.parametrize(
    ("irr", "payback", "expected"),
    [
        (8.0, 48.0, []),
        (None, None, ["Доходность по модели не определяется", "По модели вложения не окупаются"]),
    ],
)
def test_the_model_is_judged_only_by_what_was_calculated(
    irr: float | None, payback: float | None, expected: list[str]
) -> None:
    findings = main(draft_input(model=model(irr, payback)))
    assert findings[:-1] == expected


def test_the_data_are_in_russian_without_codes() -> None:
    rows = [
        row("requested_amount", 450_000, 520_000),
        row("investment_term_months", 60, 60),
        row("payback_months", 48, None),
    ]
    text = draft_input(model=model(16.33, 40), rows=rows).user()

    assert "Запрошено у фонда: в форме 450 000 USD, в бизнес-плане 520 000 USD" in text
    assert "расхождение 15,6%" in text
    assert "Совпадает: Срок инвестиции" in text
    assert "Не указано в бизнес-плане: Окупаемость" in text
    assert "доходность (IRR) -13,9%, отрицательная, ниже минимума, вложения не окупаются" in text
    assert "Уровень риска:\nнет данных" in text
    for word in ("requested_amount", "months", "mismatch", "pass", "R-0"):
        assert word not in text

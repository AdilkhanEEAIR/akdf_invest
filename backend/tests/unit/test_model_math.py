import pytest

from app.core.returns import IrrReason, Rate
from app.modules.ai.model_math import (
    PeriodStep,
    delayed_launch,
    first_full_year,
    internal_rate,
    payback_months,
    present_value,
)

EXCEL_FLOWS = [-70_000.0, 12_000.0, 15_000.0, 18_000.0, 21_000.0, 26_000.0]


def test_the_rate_matches_the_examples_from_the_excel_manual() -> None:
    assert internal_rate(EXCEL_FLOWS, PeriodStep.YEAR) == Rate(8.66)
    assert internal_rate(EXCEL_FLOWS[:5], PeriodStep.YEAR) == Rate(-2.12)


def test_quarterly_and_monthly_rates_become_annual() -> None:
    quarterly = internal_rate([-100.0, 0.0, 0.0, 0.0, 110.0], PeriodStep.QUARTER)
    monthly = internal_rate([-100.0, *[0.0] * 11, 110.0], PeriodStep.MONTH)

    assert (quarterly, monthly) == (Rate(10.0), Rate(10.0))


@pytest.mark.parametrize(
    ("flows", "reason"),
    [
        ([10.0, 20.0, 30.0], IrrReason.NO_SIGN_CHANGE),
        ([-10.0, -20.0, 0.0], IrrReason.NO_SIGN_CHANGE),
        ([0.0, 0.0], IrrReason.NO_SIGN_CHANGE),
        ([100.0, -10.0, -120.0], IrrReason.STARTS_WITH_INCOME),
        ([-100.0, 230.0, -132.0], IrrReason.SEVERAL_RATES),
        ([-1.0, 1_000.0], IrrReason.OUT_OF_RANGE),
    ],
)
def test_an_undefined_rate_has_a_reason(flows: list[float], reason: IrrReason) -> None:
    assert internal_rate(flows, PeriodStep.YEAR) == Rate(None, reason)


def test_two_sign_changes_with_one_rate_are_still_counted() -> None:
    flows = [-100.0, 60.0, 60.0, -5.0, 40.0]

    rate = internal_rate(flows, PeriodStep.YEAR)

    assert rate.percent is not None
    assert abs(present_value(rate.percent / 100, flows)) < 0.05


def test_the_longest_monthly_series_does_not_overflow() -> None:
    assert internal_rate([-1e9, *[1e7] * 239], PeriodStep.MONTH).percent is not None


def test_payback_counts_months_from_the_first_period() -> None:
    assert payback_months([-100.0, 50.0, 100.0], PeriodStep.YEAR) == 30.0
    assert payback_months([-100.0, 50.0, 100.0], PeriodStep.QUARTER) == 7.5
    assert payback_months([-100.0, 50.0], PeriodStep.YEAR) is None
    assert payback_months([-100.0, 120.0, -50.0, 60.0], PeriodStep.YEAR) == 42.0


def test_a_late_launch_moves_income_and_keeps_the_investment() -> None:
    flows = [-100.0, 40.0, 80.0]

    yearly = delayed_launch(flows, [100.0, 0.0, 0.0], PeriodStep.YEAR, 6)
    quarterly = delayed_launch(flows, None, PeriodStep.QUARTER, 6)

    assert yearly == [-100.0, 20.0, 60.0, 40.0]
    assert quarterly == [-100.0, 0.0, 0.0, 40.0, 80.0]


def test_a_full_year_needs_all_its_periods() -> None:
    assert first_full_year([0.0, 1.0, 2.0, 3.0, 4.0], 1, PeriodStep.QUARTER) == 10.0
    assert first_full_year([0.0, 1.0, 2.0], 1, PeriodStep.QUARTER) is None

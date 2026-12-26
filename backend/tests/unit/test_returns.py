from datetime import date

import pytest

from app.core.returns import IrrReason, dated_rate


def test_the_documented_example_matches_the_spreadsheet_function() -> None:
    rate = dated_rate(
        [
            (date(2028, 1, 1), 150_000),
            (date(2024, 1, 1), -100_000),
            (date(2025, 1, 1), 10_000),
        ]
    )

    assert rate.percent == 13.25


def test_a_year_of_growth_and_a_loss() -> None:
    start, end = date(2025, 3, 1), date(2026, 3, 1)

    assert dated_rate([(start, -100), (end, 110)]).percent == 10.0
    assert dated_rate([(start, -100), (end, 60)]).percent == -40.0


@pytest.mark.parametrize(
    ("flows", "reason"),
    [
        ([], IrrReason.NO_SIGN_CHANGE),
        ([(date(2025, 1, 1), -100.0)], IrrReason.NO_SIGN_CHANGE),
        ([(date(2025, 1, 1), 5.0), (date(2026, 1, 1), -100.0)], IrrReason.STARTS_WITH_INCOME),
        ([(date(2025, 1, 1), -100.0), (date(2026, 1, 1), 1.0)], IrrReason.OUT_OF_RANGE),
    ],
)
def test_no_rate_without_a_sensible_flow(
    flows: list[tuple[date, float]], reason: IrrReason
) -> None:
    rate = dated_rate(flows)

    assert (rate.percent, rate.reason) == (None, reason)

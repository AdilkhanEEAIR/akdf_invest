from datetime import UTC, date, datetime

import pytest

from app.core.workdays import add_working_days, local_date, working_days_between

BISHKEK = 6


def utc(
    year: int, month: int, day: int, hour: int = 0, minute: int = 0, second: int = 0
) -> datetime:
    return datetime(year, month, day, hour, minute, second, tzinfo=UTC)


def test_the_term_skips_the_weekend() -> None:
    start = utc(2027, 1, 14, 4, 0)

    due = add_working_days(start, 3, [], BISHKEK)

    assert due == utc(2027, 1, 19, 17, 59, 59)
    assert local_date(due, BISHKEK) == date(2027, 1, 19)


def test_a_friday_holiday_moves_the_term_to_monday() -> None:
    start = utc(2027, 1, 13, 4, 0)

    due = add_working_days(start, 2, [date(2027, 1, 15)], BISHKEK)

    assert local_date(due, BISHKEK) == date(2027, 1, 18)


def test_a_saturday_start_counts_from_monday() -> None:
    start = utc(2027, 1, 16, 6, 0)

    due = add_working_days(start, 1, [], BISHKEK)

    assert local_date(due, BISHKEK) == date(2027, 1, 18)


def test_an_evening_start_in_utc_is_already_the_next_day_in_bishkek() -> None:
    start = utc(2027, 1, 14, 20, 0)

    assert local_date(start, BISHKEK) == date(2027, 1, 15)
    assert local_date(add_working_days(start, 1, [], BISHKEK), BISHKEK) == date(2027, 1, 18)
    assert local_date(add_working_days(start, 1, [], 0), 0) == date(2027, 1, 15)


def test_counting_back_matches_adding() -> None:
    holidays = [date(2027, 3, 8), date(2027, 3, 22)]
    start = utc(2027, 3, 1, 9, 0)

    for days in (1, 5, 10, 20, 40):
        due = add_working_days(start, days, holidays, BISHKEK)
        assert working_days_between(start, due, holidays, BISHKEK) == days


def test_days_between_skip_holidays_and_ignore_a_reversed_range() -> None:
    start = utc(2027, 1, 11, 4, 0)
    end = utc(2027, 1, 18, 4, 0)

    assert working_days_between(start, end, [], BISHKEK) == 5
    assert working_days_between(start, end, [date(2027, 1, 13)], BISHKEK) == 4
    assert working_days_between(end, start, [], BISHKEK) == 0


def test_naive_moments_and_empty_terms_are_rejected() -> None:
    with pytest.raises(ValueError, match="timezone-aware"):
        add_working_days(utc(2027, 1, 14, 10, 0).replace(tzinfo=None), 1, [], BISHKEK)
    with pytest.raises(ValueError, match="at least 1"):
        add_working_days(utc(2027, 1, 14, 10, 0), 0, [], BISHKEK)

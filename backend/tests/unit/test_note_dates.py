from datetime import date

import pytest

from app.modules.ai.note_dates import due_date

MEETING = date(2026, 12, 20)


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("до 15 января", date(2027, 1, 15)),
        ("не позднее 25-го декабря", date(2026, 12, 25)),
        ("20 декабря", date(2026, 12, 20)),
        ("до 15 января 2028 года", date(2028, 1, 15)),
        ("до 3 мая", date(2027, 5, 3)),
        ("до 15.01", date(2027, 1, 15)),
        ("до 15.01.", date(2027, 1, 15)),
        ("до 15.01.2027", date(2027, 1, 15)),
        ("2027-02-01", date(2027, 2, 1)),
        ("15-январга чейин", date(2027, 1, 15)),
        ("2027-жылдын 15-январына чейин", date(2027, 1, 15)),
        ("5-майга чейин", date(2027, 5, 5)),
        ("by January 15th", date(2027, 1, 15)),
        ("by Jan 15, 2027", date(2027, 1, 15)),
        ("on the 3rd of March", date(2027, 3, 3)),
        ("с 10 по 15 января", date(2027, 1, 15)),
        ("15 января, то есть 15.01", date(2027, 1, 15)),
    ],
)
def test_a_named_day_becomes_a_date(text: str, expected: date) -> None:
    assert due_date(text, MEETING) == expected


@pytest.mark.parametrize(
    "text",
    [
        "до пятницы",
        "через неделю",
        "в январе",
        "до конца месяца",
        "31 февраля",
        "15 января 2026 года",
        "10 января или 20 января",
        "1.50 млн",
        "15.30",
        "49.05%",
        "",
    ],
)
def test_other_words_do_not_become_a_date(text: str) -> None:
    assert due_date(text, MEETING) is None

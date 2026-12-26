import re
from datetime import date

RUSSIAN = ("январ", "феврал", "март", "апрел", "ма[йя]", "июн", "июл", "август")
RUSSIAN_AUTUMN = ("сентябр", "октябр", "ноябр", "декабр")
ENGLISH = (
    "jan(?:uary)?",
    "feb(?:ruary)?",
    "mar(?:ch)?",
    "apr(?:il)?",
    "may",
    "june?",
    "july?",
    "aug(?:ust)?",
    "sept?(?:ember)?",
    "oct(?:ober)?",
    "nov(?:ember)?",
    "dec(?:ember)?",
)
MONTHS = [
    re.compile(rf"(?:{cyrillic}[а-яёңөү]*|{english})")
    for cyrillic, english in zip(RUSSIAN + RUSSIAN_AUTUMN, ENGLISH, strict=True)
]
MONTH = "|".join(month.pattern for month in MONTHS)
ISO = re.compile(r"(?<!\d)(?P<year>\d{4})-(?P<month>\d{2})-(?P<day>\d{2})(?!\d)")
DOTTED = re.compile(
    r"(?<![\d.,])(?P<day>\d{1,2})\.(?P<month>\d{2})(?:\.(?P<year>\d{4}))?(?![\d,]|\.\d)"
    r"(?!\s*(?:%|млн|млрд|тыс|миң))"
)
DAY_FIRST = re.compile(
    r"(?:(?P<early>\d{4})[-\s]*жыл\w*\s+)?(?<!\d)(?P<day>\d{1,2})(?:-?(?:го|е|th|st|nd|rd))?"
    rf"(?:\s+of)?[\s-]+(?P<month>{MONTH})\b\.?(?:,?\s+(?P<year>\d{{4}}))?(?!\d)"
)
MONTH_FIRST = re.compile(
    rf"\b(?P<month>{MONTH})\b\.?\s+(?P<day>\d{{1,2}})(?:th|st|nd|rd)?(?!\d)"
    r"(?:,?\s+(?P<year>\d{4}))?(?!\d)"
)


def _month(text: str) -> int:
    if text.isdigit():
        return int(text)
    return next(number for number, month in enumerate(MONTHS, start=1) if month.fullmatch(text))


def _date(match: re.Match[str], meeting: date) -> date | None:
    found = match.groupdict()
    named = found.get("year") or found.get("early")
    month, day = _month(found["month"]), int(found["day"])
    for year in [int(named)] if named else [meeting.year, meeting.year + 1]:
        try:
            due = date(year, month, day)
        except ValueError:
            return None
        if due >= meeting:
            return due
    return None


def due_date(text: str, meeting: date) -> date | None:
    lowered = text.casefold()
    matches = [
        match
        for pattern in (ISO, DOTTED, DAY_FIRST, MONTH_FIRST)
        for match in pattern.finditer(lowered)
    ]
    dates = {_date(match, meeting) for match in matches}
    return dates.pop() if len(dates) == 1 else None

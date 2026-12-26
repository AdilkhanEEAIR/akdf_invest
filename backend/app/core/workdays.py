from collections.abc import Collection
from datetime import UTC, date, datetime, time, timedelta, timezone

END_OF_DAY = time(23, 59, 59)
SATURDAY = 5


def fund_zone(utc_offset_hours: int) -> timezone:
    return timezone(timedelta(hours=utc_offset_hours))


def local_date(moment: datetime, utc_offset_hours: int) -> date:
    if moment.tzinfo is None:
        msg = "moment must be timezone-aware"
        raise ValueError(msg)
    return moment.astimezone(fund_zone(utc_offset_hours)).date()


def end_of_day(day: date, utc_offset_hours: int) -> datetime:
    end = datetime.combine(day, END_OF_DAY, tzinfo=fund_zone(utc_offset_hours))
    return end.astimezone(UTC)


def is_working_day(day: date, holidays: Collection[date]) -> bool:
    return day.weekday() < SATURDAY and day not in holidays


def add_working_days(
    start: datetime, days: int, holidays: Collection[date], utc_offset_hours: int
) -> datetime:
    if days < 1:
        msg = "days must be at least 1"
        raise ValueError(msg)
    day = local_date(start, utc_offset_hours)
    counted = 0
    while counted < days:
        day += timedelta(days=1)
        if is_working_day(day, holidays):
            counted += 1
    return end_of_day(day, utc_offset_hours)


def working_days_between(
    start: datetime, end: datetime, holidays: Collection[date], utc_offset_hours: int
) -> int:
    first = local_date(start, utc_offset_hours)
    last = local_date(end, utc_offset_hours)
    count = 0
    day = first + timedelta(days=1)
    while day <= last:
        if is_working_day(day, holidays):
            count += 1
        day += timedelta(days=1)
    return count

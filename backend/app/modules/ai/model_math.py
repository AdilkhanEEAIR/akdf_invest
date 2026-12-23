from dataclasses import dataclass
from enum import StrEnum
from itertools import pairwise

MONTHS_IN_YEAR = 12
LOWEST_RATE = -0.9
HIGHEST_RATE = 10.0
GRID_POINTS = 600
BISECTION_STEPS = 200


class PeriodStep(StrEnum):
    YEAR = "year"
    QUARTER = "quarter"
    MONTH = "month"


PERIODS_PER_YEAR = {PeriodStep.YEAR: 1, PeriodStep.QUARTER: 4, PeriodStep.MONTH: 12}


class IrrReason(StrEnum):
    NO_SIGN_CHANGE = "no_sign_change"
    STARTS_WITH_INCOME = "starts_with_income"
    SEVERAL_RATES = "several_rates"
    OUT_OF_RANGE = "out_of_range"


@dataclass(frozen=True)
class Rate:
    percent: float | None
    reason: IrrReason | None = None


def present_value(rate: float, flows: list[float]) -> float:
    return sum(flow / (1 + rate) ** index for index, flow in enumerate(flows))


def _grid() -> list[float]:
    ratio = (1 + HIGHEST_RATE) / (1 + LOWEST_RATE)
    return [
        (1 + LOWEST_RATE) * ratio ** (index / GRID_POINTS) - 1 for index in range(GRID_POINTS + 1)
    ]


def _bisect(flows: list[float], low: float, high: float) -> float:
    positive_at_low = present_value(low, flows) > 0
    for _ in range(BISECTION_STEPS):
        middle = (low + high) / 2
        if (present_value(middle, flows) > 0) == positive_at_low:
            low = middle
        else:
            high = middle
    return (low + high) / 2


def internal_rate(flows: list[float], step: PeriodStep) -> Rate:
    signs = [flow > 0 for flow in flows if flow != 0]
    if len(set(signs)) < len((True, False)):
        return Rate(None, IrrReason.NO_SIGN_CHANGE)
    if signs[0]:
        return Rate(None, IrrReason.STARTS_WITH_INCOME)
    points = [(rate, present_value(rate, flows) > 0) for rate in _grid()]
    brackets = [(low, high) for (low, before), (high, after) in pairwise(points) if before != after]
    if not brackets:
        return Rate(None, IrrReason.OUT_OF_RANGE)
    if len(brackets) > 1:
        return Rate(None, IrrReason.SEVERAL_RATES)
    rate = _bisect(flows, *brackets[0])
    annual = (1 + rate) ** PERIODS_PER_YEAR[step] - 1
    return Rate(round(annual * 100, 2))


def payback_months(flows: list[float], step: PeriodStep) -> float | None:
    months = MONTHS_IN_YEAR / PERIODS_PER_YEAR[step]
    total = 0.0
    found: float | None = None
    for index, flow in enumerate(flows):
        if total < 0 <= total + flow:
            found = (index - total / flow) * months
        elif total + flow < 0:
            found = None
        total += flow
    return None if found is None else round(found, 1)


def _leading_investment(flows: list[float]) -> list[float]:
    investment = []
    started = False
    for flow in flows:
        started = started or flow > 0
        investment.append(0.0 if started else -flow)
    return investment


def delayed_launch(
    flows: list[float], capital: list[float] | None, step: PeriodStep, months: int
) -> list[float]:
    spent = capital if capital is not None else _leading_investment(flows)
    operating = [flow + cost for flow, cost in zip(flows, spent, strict=True)]
    whole, rest = divmod(months * PERIODS_PER_YEAR[step], MONTHS_IN_YEAR)
    part = rest / MONTHS_IN_YEAR
    tail = whole + (1 if rest else 0)
    result = [-cost for cost in spent] + [0.0] * tail
    for index, flow in enumerate(operating):
        result[index + whole] += flow * (1 - part)
        if rest:
            result[index + whole + 1] += flow * part
    return result


def first_full_year(values: list[float], start: int, step: PeriodStep) -> float | None:
    year = values[start : start + PERIODS_PER_YEAR[step]]
    return sum(year) if len(year) == PERIODS_PER_YEAR[step] else None

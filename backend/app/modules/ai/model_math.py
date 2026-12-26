from enum import StrEnum

from app.core.returns import Rate, find_rate

MONTHS_IN_YEAR = 12


class PeriodStep(StrEnum):
    YEAR = "year"
    QUARTER = "quarter"
    MONTH = "month"


PERIODS_PER_YEAR = {PeriodStep.YEAR: 1, PeriodStep.QUARTER: 4, PeriodStep.MONTH: 12}


def present_value(rate: float, flows: list[float]) -> float:
    return sum(flow / (1 + rate) ** index for index, flow in enumerate(flows))


def internal_rate(flows: list[float], step: PeriodStep) -> Rate:
    return find_rate(flows, lambda rate: present_value(rate, flows), PERIODS_PER_YEAR[step])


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

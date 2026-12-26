import math
from collections.abc import Callable
from dataclasses import dataclass
from datetime import date
from enum import StrEnum
from itertools import pairwise

LOWEST_RATE = -0.9
HIGHEST_RATE = 10.0
GRID_POINTS = 600
BISECTION_STEPS = 200
DAYS_IN_YEAR = 365


class IrrReason(StrEnum):
    NO_SIGN_CHANGE = "no_sign_change"
    STARTS_WITH_INCOME = "starts_with_income"
    SEVERAL_RATES = "several_rates"
    OUT_OF_RANGE = "out_of_range"


@dataclass(frozen=True)
class Rate:
    percent: float | None
    reason: IrrReason | None = None


def _grid() -> list[float]:
    ratio = (1 + HIGHEST_RATE) / (1 + LOWEST_RATE)
    return [
        (1 + LOWEST_RATE) * ratio ** (index / GRID_POINTS) - 1 for index in range(GRID_POINTS + 1)
    ]


def _bisect(value_at: Callable[[float], float], low: float, high: float) -> float:
    positive_at_low = value_at(low) > 0
    for _ in range(BISECTION_STEPS):
        middle = (low + high) / 2
        if (value_at(middle) > 0) == positive_at_low:
            low = middle
        else:
            high = middle
    return (low + high) / 2


def find_rate(
    flows: list[float], value_at: Callable[[float], float], periods_per_year: int = 1
) -> Rate:
    signs = [flow > 0 for flow in flows if flow != 0]
    if len(set(signs)) < len((True, False)):
        return Rate(None, IrrReason.NO_SIGN_CHANGE)
    if signs[0]:
        return Rate(None, IrrReason.STARTS_WITH_INCOME)
    points = [(rate, value_at(rate) > 0) for rate in _grid()]
    brackets = [(low, high) for (low, before), (high, after) in pairwise(points) if before != after]
    if not brackets:
        return Rate(None, IrrReason.OUT_OF_RANGE)
    if len(brackets) > 1:
        return Rate(None, IrrReason.SEVERAL_RATES)
    rate = _bisect(value_at, *brackets[0])
    return Rate(round(((1 + rate) ** periods_per_year - 1) * 100, 2))


def dated_rate(flows: list[tuple[date, float]]) -> Rate:
    ordered = sorted(flows)
    if not ordered:
        return Rate(None, IrrReason.NO_SIGN_CHANGE)
    first = ordered[0][0]

    def value_at(rate: float) -> float:
        discounts = (math.pow(1 + rate, (day - first).days / DAYS_IN_YEAR) for day, _ in ordered)
        return sum(
            amount / discount for (_, amount), discount in zip(ordered, discounts, strict=True)
        )

    return find_rate([amount for _, amount in ordered], value_at)

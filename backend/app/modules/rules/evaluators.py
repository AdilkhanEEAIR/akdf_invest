from collections.abc import Mapping
from dataclasses import dataclass
from fractions import Fraction
from typing import Literal

RuleStatus = Literal["pass", "fail", "not_applicable"]
Actual = float | str | list[str] | None


@dataclass(frozen=True)
class Outcome:
    status: RuleStatus
    actual: Actual


NOT_APPLICABLE = Outcome(status="not_applicable", actual=None)


def value_in_list(value: str | None, allowed: list[str]) -> Outcome:
    if not value:
        return NOT_APPLICABLE
    return Outcome(status="pass" if value in allowed else "fail", actual=value)


def _share(numerator: int | None, denominator: int | None) -> Fraction | None:
    if numerator is None or denominator is None or denominator <= 0 or numerator < 0:
        return None
    return Fraction(numerator * 100, denominator)


def ratio_max_percent(numerator: int | None, denominator: int | None, limit: float) -> Outcome:
    share = _share(numerator, denominator)
    if share is None:
        return NOT_APPLICABLE
    status: RuleStatus = "pass" if share <= Fraction(str(limit)) else "fail"
    return Outcome(status=status, actual=round(float(share), 2))


def ratio_min_percent(numerator: int | None, denominator: int | None, limit: float) -> Outcome:
    share = _share(numerator, denominator)
    if share is None:
        return NOT_APPLICABLE
    status: RuleStatus = "pass" if share >= Fraction(str(limit)) else "fail"
    return Outcome(status=status, actual=round(float(share), 2))


def number_max(value: int | None, limit: float) -> Outcome:
    if value is None:
        return NOT_APPLICABLE
    return Outcome(status="pass" if value <= limit else "fail", actual=float(value))


def number_min(value: int | None, limit: float) -> Outcome:
    if value is None:
        return NOT_APPLICABLE
    return Outcome(status="pass" if value >= limit else "fail", actual=float(value))


def no_flags_set(flags: Mapping[str, bool] | None, codes: list[str]) -> Outcome:
    if flags is None:
        return NOT_APPLICABLE
    raised = [code for code in codes if flags.get(code)]
    return Outcome(status="fail" if raised else "pass", actual=raised)

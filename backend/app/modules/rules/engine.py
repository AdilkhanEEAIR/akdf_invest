from typing import Literal

from pydantic import BaseModel, ConfigDict

from app.core.i18n.translator import Locale, has_message, translate
from app.modules.rules.evaluators import (
    Actual,
    Outcome,
    RuleStatus,
    no_flags_set,
    number_max,
    number_min,
    ratio_max_percent,
    ratio_min_percent,
    value_in_list,
)
from app.modules.rules.schemas import FundProfileConfig, RuleDefinition

Overall = Literal["eligible", "eligible_with_warnings", "not_eligible"]
Unit = Literal["code", "percent", "number", "flags"]

NO_BREAK_SPACE = "\u00a0"
UNITS: dict[str, Unit] = {
    "value_in_list": "code",
    "ratio_max_percent": "percent",
    "ratio_min_percent": "percent",
    "number_max": "number",
    "number_min": "number",
    "no_flags_set": "flags",
}


class RuleInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    country_code: str | None = None
    financing_type: str | None = None
    requested_amount: int | None = None
    own_contribution: int | None = None
    total_project_cost: int | None = None
    investment_term_months: int | None = None
    prohibited_flags: dict[str, bool] | None = None
    sector_code: str | None = None


class RuleResult(BaseModel):
    code: str
    status: RuleStatus
    severity: Literal["blocking", "warning"]
    actual: Actual
    threshold: float | list[str]
    unit: Unit
    explanation: str


class EvaluationResult(BaseModel):
    overall: Overall
    results: list[RuleResult]


def _outcome(rule: RuleDefinition, data: RuleInput, threshold: float | list[str]) -> Outcome:
    values = [getattr(data, name, None) for name in rule.inputs]
    match rule.kind:
        case "value_in_list" if isinstance(threshold, list):
            return value_in_list(values[0], threshold)
        case "ratio_max_percent" if not isinstance(threshold, list):
            return ratio_max_percent(values[0], values[1], threshold)
        case "ratio_min_percent" if not isinstance(threshold, list):
            return ratio_min_percent(values[0], values[1], threshold)
        case "number_max" if not isinstance(threshold, list):
            return number_max(values[0], threshold)
        case "number_min" if not isinstance(threshold, list):
            return number_min(values[0], threshold)
        case "no_flags_set" if isinstance(threshold, list):
            return no_flags_set(values[0], threshold)
        case _:
            msg = f"{rule.code}: parameter does not fit {rule.kind}"
            raise ValueError(msg)


def _display(value: float | str | list[str], locale: Locale) -> str:
    if isinstance(value, list):
        return ", ".join(value)
    if isinstance(value, str):
        return value
    if value != int(value):
        return f"{value:g}"
    grouped = f"{int(value):,}"
    return grouped if locale == "en" else grouped.replace(",", NO_BREAK_SPACE)


def _explanation(
    config: FundProfileConfig, rule: RuleDefinition, outcome: Outcome, locale: Locale
) -> str:
    if outcome.status == "not_applicable" or outcome.actual is None:
        return translate("rules.not_applicable", locale)
    key = f"rules.{rule.code}.{outcome.status}"
    if not has_message(key):
        key = f"rules.kind.{rule.kind}.{outcome.status}"
    return translate(
        key,
        locale,
        {
            "actual": _display(outcome.actual, locale),
            "threshold": _display(config.parameters[rule.parameter], locale),
            "currency": config.currency,
        },
    )


def evaluate(config: FundProfileConfig, data: RuleInput, locale: Locale) -> EvaluationResult:
    results: list[RuleResult] = []
    for rule in config.rules:
        if not rule.enabled:
            continue
        threshold = config.parameters[rule.parameter]
        outcome = _outcome(rule, data, threshold)
        results.append(
            RuleResult(
                code=rule.code,
                status=outcome.status,
                severity=rule.severity,
                actual=outcome.actual,
                threshold=threshold,
                unit=UNITS[rule.kind],
                explanation=_explanation(config, rule, outcome, locale),
            )
        )
    return EvaluationResult(overall=_overall(results), results=results)


def _overall(results: list[RuleResult]) -> Overall:
    failed = {result.severity for result in results if result.status == "fail"}
    if "blocking" in failed:
        return "not_eligible"
    if "warning" in failed:
        return "eligible_with_warnings"
    return "eligible"

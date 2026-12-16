import json
from typing import Any

import pytest

from app.core.i18n.translator import Locale
from app.modules.rules.evaluators import (
    no_flags_set,
    number_max,
    number_min,
    ratio_max_percent,
    ratio_min_percent,
    value_in_list,
)
from app.modules.rules.public import FundProfileConfig, RuleInput, evaluate
from tests.paths import BACKEND_DIR

FLAGS_CLEAR = {
    "defense_dual_use": False,
    "gambling": False,
    "forced_or_child_labor": False,
    "political_parties": False,
}


def default_config() -> FundProfileConfig:
    folder = BACKEND_DIR / "alembic" / "data"
    config = json.loads((folder / "0004_reference_data.json").read_text("utf-8"))["fund_profile"][
        "config"
    ]
    limits = json.loads((folder / "0023_investment_limits.json").read_text("utf-8"))
    return FundProfileConfig.model_validate(
        config
        | {
            "parameters": config["parameters"] | limits["parameters"],
            "rules": config["rules"] + limits["rules"],
        }
    )


def eligible_input(**overrides: Any) -> RuleInput:
    values: dict[str, Any] = {
        "country_code": "KG",
        "financing_type": "equity",
        "requested_amount": 400_000,
        "own_contribution": 600_000,
        "total_project_cost": 1_000_000,
        "investment_term_months": 60,
        "prohibited_flags": FLAGS_CLEAR,
        "sector_code": "agro_industry",
    }
    return RuleInput.model_validate(values | overrides)


def statuses(data: RuleInput) -> dict[str, str]:
    return {result.code: result.status for result in evaluate(default_config(), data, "ru").results}


@pytest.mark.parametrize(
    ("requested", "total", "status"),
    [(4_900, 10_000, "pass"), (4_901, 10_000, "fail"), (49, 100, "pass"), (0, 100, "pass")],
)
def test_fund_share_boundary(requested: int, total: int, status: str) -> None:
    data = eligible_input(requested_amount=requested, total_project_cost=total)

    assert statuses(data)["R-003"] == status


@pytest.mark.parametrize(
    ("requested", "minimum", "maximum"),
    [
        (199_999, "fail", "pass"),
        (200_000, "pass", "pass"),
        (20_000_000, "pass", "pass"),
        (20_000_001, "pass", "fail"),
    ],
)
def test_investment_amount_boundaries(requested: int, minimum: str, maximum: str) -> None:
    data = eligible_input(requested_amount=requested, total_project_cost=100_000_000)

    assert statuses(data)["R-007"] == minimum
    assert statuses(data)["R-008"] == maximum


@pytest.mark.parametrize(
    ("own", "status"),
    [(5_099, "fail"), (5_100, "pass"), (10_000, "pass"), (0, "fail"), (None, "not_applicable")],
)
def test_own_contribution_boundary(own: int | None, status: str) -> None:
    data = eligible_input(own_contribution=own, total_project_cost=10_000)

    assert statuses(data)["R-009"] == status


def test_own_contribution_is_checked_apart_from_the_fund_share() -> None:
    result = evaluate(default_config(), eligible_input(own_contribution=500_000), "ru")

    assert result.overall == "not_eligible"
    assert [rule.code for rule in result.results if rule.status == "fail"] == ["R-009"]


@pytest.mark.parametrize(("months", "status"), [(84, "pass"), (85, "fail"), (1, "pass")])
def test_investment_term_boundary(months: int, status: str) -> None:
    assert statuses(eligible_input(investment_term_months=months))["R-004"] == status


@pytest.mark.parametrize(
    ("overrides", "code"),
    [
        ({"country_code": "KZ"}, "R-001"),
        ({"financing_type": "loan"}, "R-002"),
        ({"financing_type": "grant"}, "R-002"),
        ({"prohibited_flags": FLAGS_CLEAR | {"gambling": True}}, "R-005"),
    ],
)
def test_blocking_rules_make_the_application_not_eligible(
    overrides: dict[str, Any], code: str
) -> None:
    result = evaluate(default_config(), eligible_input(**overrides), "ru")

    assert result.overall == "not_eligible"
    failed = [rule.code for rule in result.results if rule.status == "fail"]
    assert failed == [code]


def test_clean_application_is_eligible() -> None:
    result = evaluate(default_config(), eligible_input(), "ru")

    assert result.overall == "eligible"
    assert {rule.status for rule in result.results} == {"pass"}
    assert [rule.code for rule in result.results] == [f"R-00{index}" for index in range(1, 10)]


def test_non_priority_sector_is_only_a_warning() -> None:
    result = evaluate(default_config(), eligible_input(sector_code="other"), "ru")

    assert result.overall == "eligible_with_warnings"
    warning = next(rule for rule in result.results if rule.code == "R-006")
    assert (warning.status, warning.severity) == ("fail", "warning")


def test_result_reports_actual_value_threshold_and_explanation() -> None:
    result = evaluate(default_config(), eligible_input(requested_amount=600_000), "ru")
    share = next(rule for rule in result.results if rule.code == "R-003")

    assert share.actual == 60.0
    assert share.threshold == 49
    assert share.unit == "percent"
    assert share.explanation == "Доля фонда 60% превышает предел 49% от стоимости проекта"


@pytest.mark.parametrize(
    ("locale", "text"),
    [
        ("en", "Investment term of 85 months exceeds the 84-month limit"),
        ("ky", "Инвестиция мөөнөтү 85 ай чектен 84 ай ашат"),
    ],
)
def test_explanations_follow_the_locale(locale: Locale, text: str) -> None:
    result = evaluate(default_config(), eligible_input(investment_term_months=85), locale)

    term = next(rule for rule in result.results if rule.code == "R-004")
    assert term.explanation == text


@pytest.mark.parametrize(
    ("locale", "text"),
    [
        (
            "ru",
            "Запрошенная сумма 20\u00a0000\u00a0001 USD больше максимума "
            "20\u00a0000\u00a0000 USD на один проект",
        ),
        (
            "en",
            "The requested amount of 20,000,001 USD exceeds the maximum of "
            "20,000,000 USD per project",
        ),
    ],
)
def test_amounts_are_written_in_full_with_the_currency(locale: Locale, text: str) -> None:
    data = eligible_input(requested_amount=20_000_001, total_project_cost=100_000_000)

    result = evaluate(default_config(), data, locale)

    assert next(rule for rule in result.results if rule.code == "R-008").explanation == text


@pytest.mark.parametrize("locale", ["ru", "ky", "en"])
@pytest.mark.parametrize("country", ["KG", "AZ"])
def test_the_country_rule_explains_without_country_codes(locale: Locale, country: str) -> None:
    result = evaluate(default_config(), eligible_input(country_code=country), locale)

    rule = next(rule for rule in result.results if rule.code == "R-001")
    assert rule.actual == country
    assert country not in rule.explanation
    assert "KG" not in rule.explanation


def test_missing_data_is_not_applicable_and_does_not_fail() -> None:
    result = evaluate(default_config(), RuleInput(country_code="KG"), "ru")

    assert result.overall == "eligible"
    assert statuses(RuleInput(country_code="KG"))["R-003"] == "not_applicable"
    explanations = {rule.explanation for rule in result.results if rule.status == "not_applicable"}
    assert explanations == {"Недостаточно данных для проверки"}


def test_disabled_rules_are_skipped_and_unknown_codes_use_generic_text() -> None:
    config = default_config().model_copy(deep=True)
    config.rules[0].enabled = False
    config.rules[3].code = "R-104"

    result = evaluate(config, eligible_input(investment_term_months=90), "en")

    assert "R-001" not in {rule.code for rule in result.results}
    custom = next(rule for rule in result.results if rule.code == "R-104")
    assert custom.explanation == "Value 90 exceeds 84"


def test_evaluation_is_deterministic() -> None:
    data = eligible_input(requested_amount=550_000, sector_code="other")

    assert evaluate(default_config(), data, "ru") == evaluate(default_config(), data, "ru")


def test_evaluators_handle_edge_cases() -> None:
    assert value_in_list(None, ["KG"]).status == "not_applicable"
    assert ratio_max_percent(10, 0, 49).status == "not_applicable"
    assert ratio_max_percent(-1, 10, 49).status == "not_applicable"
    assert ratio_min_percent(10, 0, 51).status == "not_applicable"
    assert ratio_min_percent(-1, 10, 51).status == "not_applicable"
    assert number_max(None, 84).status == "not_applicable"
    assert number_min(None, 84).status == "not_applicable"
    assert no_flags_set(None, ["gambling"]).status == "not_applicable"
    assert no_flags_set({"gambling": True, "other": True}, ["gambling"]).actual == ["gambling"]


def test_parameter_of_the_wrong_type_is_reported() -> None:
    config = default_config()
    broken = config.model_copy(
        update={"parameters": config.parameters | {"allowed_country_codes": 49.0}}
    )

    with pytest.raises(ValueError, match="R-001: parameter does not fit value_in_list"):
        evaluate(broken, eligible_input(), "ru")

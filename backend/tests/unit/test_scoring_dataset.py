import math
from dataclasses import replace
from datetime import date

import pytest

from app.modules.scoring.dataset import generate, latent_risk
from app.modules.scoring.features import FEATURE_NAMES, FeatureInput, build_features

APPLICATION = FeatureInput(
    requested_amount=400_000,
    total_project_cost=1_000_000,
    own_contribution=600_000,
    investment_term_months=60,
    payback_months=48,
    registration_date=date(2018, 3, 1),
    submitted_on=date(2026, 3, 1),
    employees_count=20,
    current_annual_revenue=300_000,
    projected_annual_revenue=900_000,
    projected_annual_net_profit=150_000,
    new_jobs_count=25,
    sector_code="agro_industry",
    is_priority_sector=True,
)


def test_features_follow_the_documented_formulas() -> None:
    features = build_features(APPLICATION)

    assert tuple(features) == FEATURE_NAMES
    assert features["fund_share"] == 0.4
    assert features["log_requested_amount"] == pytest.approx(math.log(400_000))
    assert features["payback_to_term_ratio"] == 0.8
    assert features["company_age_years"] == pytest.approx(8.0, abs=0.01)
    assert features["log_employees_count"] == pytest.approx(math.log(21))
    assert features["revenue_to_cost_ratio"] == 0.3
    assert features["projected_margin"] == pytest.approx(1 / 6)
    assert features["revenue_growth_ratio"] == 3.0
    assert features["own_contribution_share"] == 0.6
    assert features["log_cost_per_job"] == pytest.approx(math.log(40_000))
    assert (features["is_priority_sector"], features["sector"]) == (1.0, "agro_industry")


def test_edge_values_do_not_break_the_features() -> None:
    zero = replace(
        APPLICATION,
        projected_annual_revenue=0,
        current_annual_revenue=0,
        new_jobs_count=0,
        employees_count=0,
        registration_date=date(2027, 1, 1),
    )

    features = build_features(zero)

    assert features["projected_margin"] == 0.0
    assert features["revenue_growth_ratio"] == 0.0
    assert features["company_age_years"] == 0.0
    assert features["log_cost_per_job"] == pytest.approx(math.log(1_000_000))


def test_the_same_seed_gives_the_same_dataset() -> None:
    first = generate(2000, 42)
    second = generate(2000, 42)
    other = generate(2000, 7)

    assert first.fingerprint() == second.fingerprint()
    assert first.features == second.features
    assert first.fingerprint() != other.fingerprint()


def test_about_a_quarter_of_rows_are_problems() -> None:
    dataset = generate(5000, 42)

    assert len(dataset.features) == len(dataset.labels) == 5000
    assert set(dataset.labels) == {0, 1}
    assert dataset.meta.positive_share == pytest.approx(0.25, abs=0.02)
    assert dataset.meta.positive_share == sum(dataset.labels) / 5000


def test_latent_risk_grows_with_the_fund_share() -> None:
    low = build_features(APPLICATION)
    high = {**low, "fund_share": 0.6}

    assert latent_risk(high) - latent_risk(low) == pytest.approx(6.0 * 0.2)

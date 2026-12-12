import math
from dataclasses import dataclass
from datetime import date

DAYS_PER_YEAR = 365.25
MAX_GROWTH_RATIO = 20.0

NUMERIC_FEATURES = (
    "fund_share",
    "log_requested_amount",
    "investment_term_months",
    "payback_to_term_ratio",
    "company_age_years",
    "log_employees_count",
    "revenue_to_cost_ratio",
    "projected_margin",
    "revenue_growth_ratio",
    "own_contribution_share",
    "log_cost_per_job",
    "is_priority_sector",
)
CATEGORICAL_FEATURES = ("sector",)
FEATURE_NAMES = NUMERIC_FEATURES + CATEGORICAL_FEATURES

FeatureValue = float | str
Features = dict[str, FeatureValue]


@dataclass(frozen=True)
class FeatureInput:
    requested_amount: float
    total_project_cost: float
    own_contribution: float
    investment_term_months: int
    payback_months: int
    registration_date: date
    submitted_on: date
    employees_count: int
    current_annual_revenue: float
    projected_annual_revenue: float
    projected_annual_net_profit: float
    new_jobs_count: int
    sector_code: str
    is_priority_sector: bool


def build_features(data: FeatureInput) -> Features:
    cost = max(data.total_project_cost, 1.0)
    age_days = max((data.submitted_on - data.registration_date).days, 0)
    revenue = data.projected_annual_revenue
    return {
        "fund_share": data.requested_amount / cost,
        "log_requested_amount": math.log(max(data.requested_amount, 1.0)),
        "investment_term_months": float(data.investment_term_months),
        "payback_to_term_ratio": data.payback_months / max(data.investment_term_months, 1),
        "company_age_years": age_days / DAYS_PER_YEAR,
        "log_employees_count": math.log1p(max(data.employees_count, 0)),
        "revenue_to_cost_ratio": data.current_annual_revenue / cost,
        "projected_margin": data.projected_annual_net_profit / revenue if revenue > 0 else 0.0,
        "revenue_growth_ratio": min(
            revenue / max(data.current_annual_revenue, 1.0), MAX_GROWTH_RATIO
        ),
        "own_contribution_share": data.own_contribution / cost,
        "log_cost_per_job": math.log(cost / max(data.new_jobs_count, 1)),
        "is_priority_sector": 1.0 if data.is_priority_sector else 0.0,
        "sector": data.sector_code,
    }

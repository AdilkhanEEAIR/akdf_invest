import hashlib
import json
from dataclasses import dataclass, field
from datetime import date, timedelta

import numpy as np

from app.modules.scoring.features import FeatureInput, Features, build_features

SECTOR_SHARES = {
    "agro_industry": 0.14,
    "energy": 0.09,
    "horticulture": 0.07,
    "textile": 0.06,
    "tourism": 0.09,
    "manufacturing": 0.09,
    "trade": 0.07,
    "construction": 0.07,
    "it_services": 0.05,
    "healthcare": 0.04,
    "transport": 0.04,
    "water_supply": 0.03,
    "infrastructure": 0.03,
    "mining_metallurgy": 0.03,
    "chemicals": 0.02,
    "automotive": 0.02,
    "entrepreneurship": 0.02,
    "gas_industry": 0.01,
    "science_technology": 0.01,
    "other": 0.02,
}
PRIORITY_SECTORS = frozenset(SECTOR_SHARES) - {"other"}
RISK_WEIGHTS = {
    "fund_share": 6.0,
    "payback_to_term_ratio": 1.6,
    "log_cost_per_job": 0.8,
    "company_age_years": -0.12,
    "own_contribution_share": -2.5,
    "revenue_to_cost_ratio": -1.2,
    "projected_margin": -3.0,
    "is_priority_sector": -0.6,
}
RISK_CENTERS = {
    "fund_share": 0.35,
    "payback_to_term_ratio": 1.0,
    "log_cost_per_job": 10.0,
    "company_age_years": 8.0,
    "own_contribution_share": 0.45,
    "revenue_to_cost_ratio": 0.5,
    "projected_margin": 0.12,
    "is_priority_sector": 0.6,
}
NOISE_SCALE = 0.9
POSITIVE_SHARE = 0.25
FLIP_SHARE = 0.05
REFERENCE_DATE = date(2026, 12, 1)


@dataclass(frozen=True)
class DatasetMeta:
    rows: int
    seed: int
    positive_share: float
    flip_share: float = FLIP_SHARE


@dataclass(frozen=True)
class Dataset:
    features: list[Features]
    labels: list[int]
    meta: DatasetMeta
    weights: dict[str, float] = field(default_factory=lambda: dict(RISK_WEIGHTS))

    def fingerprint(self) -> str:
        payload = json.dumps([self.features, self.labels], sort_keys=True)
        return hashlib.sha256(payload.encode()).hexdigest()


def _sample_input(
    rng: np.random.Generator, sectors: list[str], shares: list[float]
) -> FeatureInput:
    total = float(np.clip(rng.lognormal(np.log(800_000), 0.6), 100_000, 10_000_000))
    share = float(rng.uniform(0.1, 0.65))
    own = total * float(rng.uniform(0.2, 1 - share))
    current = total * float(rng.lognormal(np.log(0.4), 0.8))
    projected = current * float(rng.uniform(1.0, 4.0))
    sector = str(rng.choice(sectors, p=shares))
    age_days = int(rng.uniform(0.5, 20) * 365.25)
    return FeatureInput(
        requested_amount=round(total * share),
        total_project_cost=round(total),
        own_contribution=round(own),
        investment_term_months=int(rng.integers(24, 97)),
        payback_months=int(rng.integers(18, 121)),
        registration_date=REFERENCE_DATE - timedelta(days=age_days),
        submitted_on=REFERENCE_DATE,
        employees_count=int(np.clip(rng.lognormal(np.log(25), 1.0), 1, 500)),
        current_annual_revenue=round(current),
        projected_annual_revenue=round(projected),
        projected_annual_net_profit=round(projected * float(rng.uniform(-0.05, 0.3))),
        new_jobs_count=int(rng.integers(3, 151)),
        sector_code=sector,
        is_priority_sector=sector in PRIORITY_SECTORS,
    )


def latent_risk(features: Features) -> float:
    total = 0.0
    for name, weight in RISK_WEIGHTS.items():
        value = features[name]
        if not isinstance(value, float):
            raise TypeError(name)
        total += weight * (value - RISK_CENTERS[name])
    return total


def generate(rows: int, seed: int) -> Dataset:
    rng = np.random.default_rng(seed)
    sectors = list(SECTOR_SHARES)
    shares = list(SECTOR_SHARES.values())
    features = [build_features(_sample_input(rng, sectors, shares)) for _ in range(rows)]
    risk = np.array([latent_risk(item) for item in features])
    noisy = risk + rng.normal(0.0, NOISE_SCALE, size=rows)
    before_flips = (POSITIVE_SHARE - FLIP_SHARE) / (1 - 2 * FLIP_SHARE)
    threshold = float(np.quantile(noisy, 1 - before_flips))
    labels = (noisy > threshold).astype(int)
    flips = rng.random(rows) < FLIP_SHARE
    labels = np.where(flips, 1 - labels, labels)
    values = [int(label) for label in labels]
    return Dataset(
        features=features,
        labels=values,
        meta=DatasetMeta(rows=rows, seed=seed, positive_share=round(sum(values) / rows, 4)),
    )

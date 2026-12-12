import math
from dataclasses import dataclass
from pathlib import Path

import joblib
import numpy as np
from sklearn.pipeline import Pipeline

from app.modules.scoring.features import NUMERIC_FEATURES, Features
from app.modules.scoring.models import RiskBand
from app.modules.scoring.registry import file_sha256
from app.modules.scoring.training import to_matrix

LOW_BELOW = 0.33
MEDIUM_BELOW = 0.66


class ModelIntegrityError(Exception):
    pass


@dataclass(frozen=True)
class Contribution:
    feature: str
    value: float | str
    contribution: float


@dataclass(frozen=True)
class Explanation:
    score: float
    band: RiskBand
    base_value: float
    contributions: list[Contribution]


_loaded: dict[tuple[str, str], Pipeline] = {}


def load_pipeline(path: Path, expected_sha256: str) -> Pipeline:
    key = (str(path.resolve()), expected_sha256)
    if key in _loaded:
        return _loaded[key]
    if not path.exists() or file_sha256(path) != expected_sha256:
        message = f"model file {path.name} does not match its checksum"
        raise ModelIntegrityError(message)
    pipeline: Pipeline = joblib.load(path)
    _loaded[key] = pipeline
    return pipeline


def sigmoid(value: float) -> float:
    return 1 / (1 + math.exp(-value))


def band_of(score: float) -> RiskBand:
    if score < LOW_BELOW:
        return RiskBand.LOW
    if score < MEDIUM_BELOW:
        return RiskBand.MEDIUM
    return RiskBand.HIGH


def explain(pipeline: Pipeline, features: Features) -> Explanation:
    prepare = pipeline.named_steps["prepare"]
    model = pipeline.named_steps["model"]
    transformed = prepare.transform(to_matrix([features]))
    dense = transformed.toarray() if hasattr(transformed, "toarray") else transformed
    row = np.asarray(dense, dtype=float)[0]
    weights = np.asarray(model.coef_, dtype=float)[0]
    base_value = float(np.asarray(model.intercept_, dtype=float)[0])
    parts = row * weights
    numeric = len(NUMERIC_FEATURES)
    contributions = [
        Contribution(name, features[name], float(parts[index]))
        for index, name in enumerate(NUMERIC_FEATURES)
    ]
    contributions.append(Contribution("sector", features["sector"], float(parts[numeric:].sum())))
    contributions.sort(key=lambda item: abs(item.contribution), reverse=True)
    score = sigmoid(base_value + sum(item.contribution for item in contributions))
    return Explanation(
        score=score, band=band_of(score), base_value=base_value, contributions=contributions
    )

from pathlib import Path

import numpy as np
import pytest
from sqlalchemy.orm import Session

from app.modules.scoring.explain import (
    ModelIntegrityError,
    band_of,
    explain,
    load_pipeline,
    sigmoid,
)
from app.modules.scoring.features import build_features
from app.modules.scoring.registry import TrainingRun, train_and_register
from app.modules.scoring.training import to_matrix
from tests.unit.test_scoring_dataset import APPLICATION


@pytest.fixture
def trained(db_session: Session, tmp_path: Path) -> TrainingRun:
    return train_and_register(db_session, tmp_path / "models", rows=1500, seed=42)


def test_contributions_and_base_value_reproduce_the_score(
    trained: TrainingRun, tmp_path: Path
) -> None:
    model = trained.model
    pipeline = load_pipeline(tmp_path / "models" / model.artifact_path, model.artifact_sha256)
    features = build_features(APPLICATION)

    explanation = explain(pipeline, features)

    total = explanation.base_value + sum(item.contribution for item in explanation.contributions)
    assert sigmoid(total) == pytest.approx(explanation.score, abs=1e-9)
    expected = float(np.asarray(pipeline.predict_proba(to_matrix([features])))[0, 1])
    assert explanation.score == pytest.approx(expected, abs=1e-9)
    names = [item.feature for item in explanation.contributions]
    assert sorted(names) == sorted(features)
    sizes = [abs(item.contribution) for item in explanation.contributions]
    assert sizes == sorted(sizes, reverse=True)
    assert next(item for item in explanation.contributions if item.feature == "sector").value == (
        "agro_industry"
    )


def test_a_larger_fund_share_raises_the_risk(trained: TrainingRun, tmp_path: Path) -> None:
    model = trained.model
    pipeline = load_pipeline(tmp_path / "models" / model.artifact_path, model.artifact_sha256)
    base = build_features(APPLICATION)

    low = explain(pipeline, base)
    high = explain(pipeline, {**base, "fund_share": 0.6, "own_contribution_share": 0.4})

    share = {item.feature: item.contribution for item in high.contributions}["fund_share"]
    assert high.score > low.score
    assert share > 0
    assert high.contributions[0].feature == "fund_share"


def test_a_file_with_another_checksum_is_not_loaded(trained: TrainingRun, tmp_path: Path) -> None:
    copy = tmp_path / "tampered.joblib"
    copy.write_bytes((tmp_path / "models" / trained.model.artifact_path).read_bytes() + b"x")

    with pytest.raises(ModelIntegrityError):
        load_pipeline(copy, trained.model.artifact_sha256)
    with pytest.raises(ModelIntegrityError):
        load_pipeline(tmp_path / "missing.joblib", trained.model.artifact_sha256)


@pytest.mark.parametrize(
    ("score", "band"),
    [(0.0, "low"), (0.3299, "low"), (0.33, "medium"), (0.66, "high"), (1, "high")],
)
def test_bands_follow_the_thresholds(score: float, band: str) -> None:
    assert band_of(score).value == band

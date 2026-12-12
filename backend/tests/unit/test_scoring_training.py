import json
from pathlib import Path

import pytest
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modules.scoring import training
from app.modules.scoring.features import FEATURE_NAMES
from app.modules.scoring.models import RiskModel
from app.modules.scoring.registry import file_sha256, train_and_register


def test_training_registers_an_active_model_with_its_card(
    db_session: Session, tmp_path: Path
) -> None:
    run = train_and_register(db_session, tmp_path / "models", rows=2000, seed=42)

    model = run.model
    assert (model.version, model.algorithm, model.is_active) == (
        "risk-v1",
        "logistic_regression",
        True,
    )
    assert run.result.metrics.roc_auc >= 0.75
    assert run.result.baseline.roc_auc > 0.5
    assert model.artifact_path == "risk-v1.joblib"
    assert model.artifact_sha256 == file_sha256(tmp_path / "models" / model.artifact_path)
    assert model.feature_names == list(FEATURE_NAMES)
    assert model.dataset_meta["rows"] == 2000
    assert len(run.result.calibration) <= 10
    assert sum(sum(row) for row in run.result.confusion) == 400
    card = json.loads(run.card_path.read_text(encoding="utf-8"))
    assert card["artifact"]["sha256"] == model.artifact_sha256
    assert card["acceptance"] == {"min_roc_auc": 0.75, "passed": True}
    assert card["metrics"]["baseline"]["algorithm"] == "hist_gradient_boosting"
    assert len(card["limitations"]) == 4


def test_a_new_version_takes_over_and_a_weak_one_stays_inactive(
    db_session: Session, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    folder = tmp_path / "models"
    train_and_register(db_session, folder, rows=1000, seed=1)
    train_and_register(db_session, folder, rows=1000, seed=2)
    monkeypatch.setattr(training, "MIN_ROC_AUC", 0.999)
    weak = train_and_register(db_session, folder, rows=1000, seed=3)

    states = {row.version: row.is_active for row in db_session.scalars(select(RiskModel))}
    assert states == {"risk-v1": False, "risk-v2": True, "risk-v3": False}
    assert weak.result.accepted is False
    assert sorted(path.name for path in folder.iterdir()) == [
        "risk-v1.joblib",
        "risk-v1.json",
        "risk-v2.joblib",
        "risk-v2.json",
        "risk-v3.joblib",
        "risk-v3.json",
    ]

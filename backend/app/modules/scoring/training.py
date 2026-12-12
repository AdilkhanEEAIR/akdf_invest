from dataclasses import dataclass

import numpy as np
from numpy.typing import NDArray
from sklearn.calibration import calibration_curve
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    average_precision_score,
    brier_score_loss,
    confusion_matrix,
    roc_auc_score,
)
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

from app.modules.scoring.dataset import Dataset
from app.modules.scoring.features import FEATURE_NAMES, NUMERIC_FEATURES, Features

ALGORITHM = "logistic_regression"
BASELINE = "hist_gradient_boosting"
HOLDOUT_SHARE = 0.2
MIN_ROC_AUC = 0.75
CALIBRATION_BINS = 10
DECISION_THRESHOLD = 0.5


@dataclass(frozen=True)
class Metrics:
    roc_auc: float
    pr_auc: float
    brier: float

    def as_dict(self) -> dict[str, float]:
        return {"roc_auc": self.roc_auc, "pr_auc": self.pr_auc, "brier": self.brier}


@dataclass(frozen=True)
class TrainingResult:
    pipeline: Pipeline
    metrics: Metrics
    baseline: Metrics
    calibration: list[dict[str, float]]
    confusion: list[list[int]]
    holdout_rows: int

    @property
    def accepted(self) -> bool:
        return self.metrics.roc_auc >= MIN_ROC_AUC

    def report(self) -> dict[str, object]:
        return {
            **self.metrics.as_dict(),
            "baseline": {"algorithm": BASELINE, **self.baseline.as_dict()},
            "calibration": self.calibration,
            "confusion_matrix": self.confusion,
            "decision_threshold": DECISION_THRESHOLD,
            "holdout_rows": self.holdout_rows,
            "min_roc_auc": MIN_ROC_AUC,
        }


def to_matrix(rows: list[Features]) -> NDArray[np.object_]:
    return np.array([[row[name] for name in FEATURE_NAMES] for row in rows], dtype=object)


def _prepare() -> ColumnTransformer:
    numeric = list(range(len(NUMERIC_FEATURES)))
    return ColumnTransformer(
        [
            ("numbers", StandardScaler(), numeric),
            ("sector", OneHotEncoder(handle_unknown="ignore"), [len(NUMERIC_FEATURES)]),
        ]
    )


def build_pipeline() -> Pipeline:
    return Pipeline([("prepare", _prepare()), ("model", LogisticRegression(max_iter=1000))])


def _metrics(labels: NDArray[np.int_], scores: NDArray[np.float64]) -> Metrics:
    return Metrics(
        roc_auc=round(float(roc_auc_score(labels, scores)), 4),
        pr_auc=round(float(average_precision_score(labels, scores)), 4),
        brier=round(float(brier_score_loss(labels, scores)), 4),
    )


def train(dataset: Dataset, seed: int) -> TrainingResult:
    matrix = to_matrix(dataset.features)
    labels = np.array(dataset.labels, dtype=int)
    train_x, test_x, train_y, test_y = train_test_split(
        matrix, labels, test_size=HOLDOUT_SHARE, stratify=labels, random_state=seed
    )
    pipeline = build_pipeline().fit(train_x, train_y)
    scores = np.asarray(pipeline.predict_proba(test_x)[:, 1], dtype=float)
    baseline = Pipeline(
        [("prepare", _prepare()), ("model", HistGradientBoostingClassifier(random_state=seed))]
    ).fit(train_x, train_y)
    baseline_scores = np.asarray(baseline.predict_proba(test_x)[:, 1], dtype=float)
    observed, predicted = calibration_curve(
        test_y, scores, n_bins=CALIBRATION_BINS, strategy="uniform"
    )
    predictions = (scores >= DECISION_THRESHOLD).astype(int)
    confusion = confusion_matrix(test_y, predictions, labels=[0, 1])
    return TrainingResult(
        pipeline=pipeline,
        metrics=_metrics(test_y, scores),
        baseline=_metrics(test_y, baseline_scores),
        calibration=[
            {"predicted": round(float(p), 4), "observed": round(float(o), 4)}
            for p, o in zip(predicted, observed, strict=True)
        ],
        confusion=[[int(value) for value in row] for row in confusion],
        holdout_rows=len(test_y),
    )

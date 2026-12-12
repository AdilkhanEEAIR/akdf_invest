import hashlib
import json
from dataclasses import dataclass
from pathlib import Path

import joblib
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.core import clock
from app.modules.scoring.dataset import RISK_WEIGHTS, generate
from app.modules.scoring.features import FEATURE_NAMES
from app.modules.scoring.models import RiskModel
from app.modules.scoring.training import ALGORITHM, MIN_ROC_AUC, TrainingResult, train

LIMITATIONS = (
    "The model is trained on synthetic data and does not describe real applications.",
    "Logistic regression captures only linear effects of standardized features.",
    "The score is a hint for the analyst, not a decision.",
    "Unknown sectors are encoded as zeros and fall back to the average sector effect.",
)


@dataclass(frozen=True)
class TrainingRun:
    model: RiskModel
    result: TrainingResult
    card_path: Path


def file_sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def next_version(session: Session) -> str:
    count = session.scalar(select(func.count()).select_from(RiskModel)) or 0
    return f"risk-v{count + 1}"


def train_and_register(session: Session, models_dir: Path, rows: int, seed: int) -> TrainingRun:
    dataset = generate(rows, seed)
    result = train(dataset, seed)
    version = next_version(session)
    models_dir.mkdir(parents=True, exist_ok=True)
    artifact = models_dir / f"{version}.joblib"
    joblib.dump(result.pipeline, artifact)
    digest = file_sha256(artifact)
    dataset_meta: dict[str, object] = {
        "rows": rows,
        "seed": seed,
        "positive_share": dataset.meta.positive_share,
        "flip_share": dataset.meta.flip_share,
        "fingerprint": dataset.fingerprint(),
    }
    model = RiskModel(
        version=version,
        algorithm=ALGORITHM,
        metrics=result.report(),
        feature_names=list(FEATURE_NAMES),
        dataset_meta=dataset_meta,
        artifact_path=str(artifact),
        artifact_sha256=digest,
        is_active=False,
    )
    session.add(model)
    if result.accepted:
        session.execute(update(RiskModel).values(is_active=False))
        model.is_active = True
    session.commit()
    card = {
        "version": version,
        "algorithm": ALGORITHM,
        "trained_at": clock.utc_now().isoformat(),
        "active": model.is_active,
        "features": list(FEATURE_NAMES),
        "dataset": dataset_meta,
        "generator_weights": RISK_WEIGHTS,
        "metrics": result.report(),
        "acceptance": {"min_roc_auc": MIN_ROC_AUC, "passed": result.accepted},
        "limitations": list(LIMITATIONS),
        "artifact": {"file": artifact.name, "sha256": digest},
    }
    card_path = models_dir / f"{version}.json"
    card_path.write_text(json.dumps(card, indent=2) + "\n", encoding="utf-8")
    return TrainingRun(model=model, result=result, card_path=card_path)

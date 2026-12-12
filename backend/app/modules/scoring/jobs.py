import hashlib
import json
from pathlib import Path
from typing import Any
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import events
from app.core.jobs.public import Job, JobRegistry, NewJob, PermanentJobError, enqueue
from app.modules.scoring.explain import ModelIntegrityError
from app.modules.scoring.service import (
    ScoringUnavailableError,
    active_model,
    application_features,
    score_application,
)

SCORE_APPLICATION = "scoring.score_application"
SCORE_ATTEMPTS = 3


def _features_hash(session: Session, application_id: UUID) -> str:
    features = application_features(session, application_id)
    return hashlib.sha256(json.dumps(features, sort_keys=True).encode()).hexdigest()


def enqueue_scoring(
    session: Session,
    application_id: UUID,
    *,
    created_by_id: UUID | None = None,
    manual: bool = False,
) -> Job:
    model = active_model(session)
    if model is None:
        raise ScoringUnavailableError("risk.model_missing")
    key = f"score:{application_id}:{_features_hash(session, application_id)}:{model.version}"
    if manual:
        runs = session.scalar(
            select(func.count())
            .select_from(Job)
            .where(Job.application_id == application_id, Job.kind == SCORE_APPLICATION)
        )
        key = f"{key}:run{(runs or 0) + 1}"
    return enqueue(
        session,
        NewJob(
            kind=SCORE_APPLICATION,
            payload={"application_id": str(application_id)},
            max_attempts=SCORE_ATTEMPTS,
            dedupe_key=key,
            application_id=application_id,
            created_by_id=created_by_id,
        ),
    )


def on_prescreening_completed(session: Session, event: events.PrescreeningCompleted) -> None:
    try:
        enqueue_scoring(session, event.application_id)
    except ScoringUnavailableError:
        return


def register_jobs(registry: JobRegistry, models_dir: Path) -> None:
    def handle(session: Session, job: Job) -> dict[str, Any]:
        try:
            score = score_application(session, UUID(str(job.payload["application_id"])), models_dir)
        except ScoringUnavailableError as error:
            raise PermanentJobError(error.code) from error
        except ModelIntegrityError as error:
            raise PermanentJobError("risk.model_integrity", str(error)) from error
        session.commit()
        return {"score_id": str(score.id), "score": score.score, "band": score.band}

    registry.register(SCORE_APPLICATION, handle)

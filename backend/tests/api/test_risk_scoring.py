from pathlib import Path
from uuid import UUID

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.jobs.public import Job
from app.modules.scoring.explain import sigmoid
from app.modules.scoring.registry import train_and_register
from app.modules.scoring.service import ScoringUnavailableError, latest_score, score_application
from tests.api.application_helpers import create, submitted
from tests.api.auth_helpers import CLIENT
from tests.api.test_text_extraction import run_jobs

MODELS = "models"


def test_a_submitted_application_gets_an_explained_score(
    applicant: TestClient, db_session: Session, tmp_path: Path
) -> None:
    model = train_and_register(db_session, tmp_path / MODELS, rows=1000, seed=42).model
    application_id = submitted(applicant, db_session)

    first = score_application(db_session, UUID(application_id), tmp_path / MODELS)
    db_session.commit()

    stored = latest_score(db_session, UUID(application_id))
    assert stored is not None
    assert stored.id == first.id
    assert stored.risk_model_id == model.id
    assert 0 <= stored.score <= 1
    assert stored.band in {"low", "medium", "high"}
    assert len(stored.contributions) == 13
    assert stored.features["fund_share"] == 0.4
    assert set(stored.contributions[0]) == {"feature", "value", "contribution"}


def test_scoring_explains_why_it_cannot_run(
    applicant: TestClient, db_session: Session, tmp_path: Path
) -> None:
    draft = UUID(create(applicant))

    with pytest.raises(ScoringUnavailableError) as missing_model:
        score_application(db_session, draft, tmp_path)
    train_and_register(db_session, tmp_path / MODELS, rows=1000, seed=42)
    with pytest.raises(ScoringUnavailableError) as incomplete:
        score_application(db_session, draft, tmp_path / MODELS)

    assert missing_model.value.code == "risk.model_missing"
    assert incomplete.value.code == "risk.input_missing"


@pytest.fixture
def risk_model(db_session: Session, settings: Settings) -> str:
    return train_and_register(db_session, settings.models_dir, rows=1000, seed=42).model.version


def test_submission_scores_the_application_in_the_background(
    app: FastAPI,
    applicant: TestClient,
    analyst: TestClient,
    db_session: Session,
    risk_model: str,
) -> None:
    application_id = submitted(applicant, db_session)
    url = f"/api/v1/applications/{application_id}/risk-score"
    assert analyst.get(url).status_code == 404

    run_jobs(app)
    body = analyst.get(url).json()

    assert body["model_version"] == risk_model
    assert body["band"] in {"low", "medium", "high"}
    assert len(body["contributions"]) == 13
    assert sigmoid(
        body["base_value"] + sum(item["contribution"] for item in body["contributions"])
    ) == pytest.approx(body["score"], abs=1e-9)
    assert applicant.get(url).status_code == 403


def test_an_analyst_recalculates_the_score(
    app: FastAPI,
    applicant: TestClient,
    analyst: TestClient,
    db_session: Session,
    risk_model: str,
) -> None:
    application_id = submitted(applicant, db_session)
    run_jobs(app)
    first = analyst.get(f"/api/v1/applications/{application_id}/risk-score").json()

    response = analyst.post(f"/api/v1/applications/{application_id}/risk-score", headers=CLIENT)
    run_jobs(app)

    assert response.status_code == 202
    job = db_session.get(Job, UUID(response.json()["job_id"]))
    assert job is not None
    assert job.dedupe_key is not None
    assert job.dedupe_key.endswith(f":{risk_model}:run2")
    second = analyst.get(f"/api/v1/applications/{application_id}/risk-score").json()
    assert second["id"] != first["id"]
    assert second["score"] == pytest.approx(first["score"])


def test_recalculation_explains_what_is_missing(
    applicant: TestClient, analyst: TestClient, db_session: Session, settings: Settings
) -> None:
    application_id = submitted(applicant, db_session)
    draft = create(applicant)

    no_model = analyst.post(f"/api/v1/applications/{application_id}/risk-score", headers=CLIENT)
    assert analyst.get("/api/v1/risk-model").status_code == 404
    train_and_register(db_session, settings.models_dir, rows=1000, seed=42)
    on_draft = analyst.post(f"/api/v1/applications/{draft}/risk-score", headers=CLIENT)

    assert (no_model.status_code, no_model.json()["error"]["code"]) == (409, "risk.model_missing")
    assert on_draft.json()["error"]["code"] == "application.invalid_transition"


def test_the_model_card_is_available_to_reviewers(
    analyst: TestClient, applicant: TestClient, risk_model: str
) -> None:
    card = analyst.get("/api/v1/risk-model").json()

    assert card["version"] == risk_model
    assert card["metrics"]["roc_auc"] >= 0.75
    assert card["feature_names"][0] == "fund_share"
    assert len(card["limitations"]) == 4
    assert applicant.get("/api/v1/risk-model").status_code == 403

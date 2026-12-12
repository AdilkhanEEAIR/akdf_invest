from pathlib import Path
from uuid import UUID

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.modules.scoring.registry import train_and_register
from app.modules.scoring.service import ScoringUnavailableError, latest_score, score_application
from tests.api.application_helpers import create, submitted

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

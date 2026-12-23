from datetime import timedelta

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.jobs.public import Job, JobRegistry, Worker
from app.core.storage import FileStorage
from app.modules.ai.analysis_service import register_jobs
from app.modules.ai.models import AIAnalysis
from app.modules.ai.public import Gateway
from tests.api.application_helpers import create, fields
from tests.api.auth_helpers import CLIENT
from tests.api.document_helpers import upload, xlsx_bytes
from tests.pdf_factory import text_pdf

PLAN = text_pdf(["Small hydro plant. The company asks the fund for 520,000 USD.", "40 new jobs."])


def run_jobs(worker: Worker) -> None:
    while worker.run_once():
        pass


def prepared(client: TestClient, db_session: Session) -> str:
    application_id = create(client)
    client.patch(f"/api/v1/applications/{application_id}", json=fields(db_session), headers=CLIENT)
    upload(client, application_id, content=PLAN)
    upload(client, application_id, kind="financial_model", filename="m.xlsx", content=xlsx_bytes())
    return application_id


def submit(client: TestClient, application_id: str) -> None:
    response = client.post(
        f"/api/v1/applications/{application_id}/submit",
        json={"consent_accepted": True},
        headers=CLIENT,
    )
    assert response.status_code == 200


def analyses(session: Session, kind: str = "extraction") -> list[AIAnalysis]:
    session.expire_all()
    return list(session.scalars(select(AIAnalysis).where(AIAnalysis.kind == kind)))


def test_extraction_waits_for_submission_and_then_runs(
    app: FastAPI, applicant: TestClient, db_session: Session
) -> None:
    application_id = prepared(applicant, db_session)
    run_jobs(app.state.worker)
    assert analyses(db_session) == []

    submit(applicant, application_id)
    run_jobs(app.state.worker)

    [analysis] = analyses(db_session)
    assert (analysis.kind, analysis.status, analysis.is_current) == (
        "extraction",
        "succeeded",
        True,
    )
    assert (analysis.provider, analysis.model, analysis.prompt_version) == (
        "stub",
        "stub",
        "extraction-v1",
    )
    assert analysis.result is not None
    indicators = analysis.result["indicators"]
    assert isinstance(indicators, dict)
    assert indicators["requested_amount"]["value"] is None
    job = db_session.scalars(select(Job).where(Job.kind == "ai.extract_indicators")).one()
    assert job.dedupe_key == f"ai.extraction:{application_id}:{analysis.input_hash}"
    assert job.max_attempts == 5


def test_text_extracted_after_submission_starts_the_analysis(
    app: FastAPI, applicant: TestClient, db_session: Session
) -> None:
    application_id = prepared(applicant, db_session)
    submit(applicant, application_id)
    assert analyses(db_session) == []

    run_jobs(app.state.worker)

    assert [item.status for item in analyses(db_session)] == ["succeeded"]
    [classification] = analyses(db_session, "classification")
    assert classification.status == "succeeded"
    assert classification.result == {
        "sector_code": None,
        "sector_confidence": 0.0,
        "form_sector_code": "agro_industry",
        "matches_form": None,
        "signals": [],
    }


@pytest.fixture
def failing_worker(app: FastAPI, settings: Settings) -> Worker:
    registry = JobRegistry()
    worker: Worker = app.state.worker
    for kind in worker.registry.kinds():
        handler = worker.registry.handler_for(kind)
        if handler is not None:
            registry.register(kind, handler)
    gateway = Gateway({}, app.state.database.session_factory)
    register_jobs(registry, gateway, FileStorage(settings.storage_dir))
    return Worker(
        app.state.database.session_factory,
        registry,
        poll_interval=0.1,
        lock_timeout=timedelta(minutes=10),
    )


def test_a_failing_chain_is_retried_and_finally_marked_unavailable(
    applicant: TestClient, db_session: Session, failing_worker: Worker
) -> None:
    application_id = prepared(applicant, db_session)
    submit(applicant, application_id)
    run_jobs(failing_worker)

    [analysis] = analyses(db_session)
    job = db_session.scalars(select(Job).where(Job.kind == "ai.extract_indicators")).one()
    assert (analysis.status, job.status, job.attempts) == ("pending", "queued", 1)

    job.attempts = job.max_attempts - 1
    job.run_after = job.created_at
    db_session.commit()
    run_jobs(failing_worker)

    [analysis] = analyses(db_session)
    db_session.refresh(job)
    assert (analysis.status, analysis.error_code) == ("failed", "ai.unavailable")
    assert (job.status, job.error_code) == ("failed", "ai.unavailable")

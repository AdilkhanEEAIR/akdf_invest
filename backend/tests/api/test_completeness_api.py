from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.jobs.public import Job, Worker
from tests.api.test_ai_analysis_jobs import analyses, failing_worker, prepared, submit
from tests.api.test_ai_analysis_jobs import run_jobs as run_worker
from tests.api.test_text_extraction import run_jobs

__all__ = ["failing_worker"]


def test_the_plan_is_checked_after_the_main_analyses(
    app: FastAPI, applicant: TestClient, db_session: Session
) -> None:
    application_id = prepared(applicant, db_session)
    submit(applicant, application_id)
    run_jobs(app)

    [analysis] = analyses(db_session, "completeness")
    job = db_session.scalars(select(Job).where(Job.kind == "ai.check_plan")).one()
    summary = db_session.scalars(select(Job).where(Job.kind == "ai.summarize")).one()
    assert analysis.status == "succeeded"
    assert analysis.result is not None
    assert analysis.result["counts"] == {
        "present": 0,
        "partial": 0,
        "missing": 0,
        "unverified": 12,
    }
    assert job.dedupe_key == f"ai.completeness:{application_id}:{analysis.input_hash}"
    assert job.priority > summary.priority
    assert job.started_at is not None
    assert summary.finished_at is not None
    assert job.started_at >= summary.finished_at


def test_a_provider_failure_leaves_no_answer_about_sections(
    applicant: TestClient, db_session: Session, failing_worker: Worker
) -> None:
    submit(applicant, prepared(applicant, db_session))
    run_worker(failing_worker)
    job = db_session.scalars(select(Job).where(Job.kind == "ai.check_plan")).one()
    job.attempts = job.max_attempts - 1
    job.run_after = job.created_at
    db_session.commit()
    run_worker(failing_worker)

    [analysis] = analyses(db_session, "completeness")
    assert (analysis.status, analysis.error_code, analysis.result) == (
        "failed",
        "ai.unavailable",
        None,
    )

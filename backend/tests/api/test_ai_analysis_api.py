from uuid import UUID

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.jobs.public import Job
from tests.api.application_helpers import create, fields
from tests.api.auth_helpers import CLIENT
from tests.api.conftest import StaffLogin
from tests.api.test_ai_analysis_jobs import prepared, submit
from tests.api.test_text_extraction import run_jobs


def analysed(app: FastAPI, applicant: TestClient, db_session: Session) -> str:
    application_id = prepared(applicant, db_session)
    submit(applicant, application_id)
    run_jobs(app)
    return application_id


def test_reviewers_see_every_kind_of_analysis(
    app: FastAPI, applicant: TestClient, analyst: TestClient, db_session: Session
) -> None:
    application_id = analysed(app, applicant, db_session)

    response = analyst.get(f"/api/v1/applications/{application_id}/ai-analysis")

    items = response.json()["items"]
    assert [item["kind"] for item in items] == [
        "extraction",
        "classification",
        "comparison",
        "summary",
        "financial_model",
        "completeness",
    ]
    assert {item["status"] for item in items} == {"succeeded"}
    comparison = items[2]["result"]
    assert comparison["tolerance_percent"] == 5
    assert {row["status"] for row in comparison["rows"]} == {"missing_in_document"}
    assert items[3]["result"]["summary"].startswith("Ответ заглушки")
    assert applicant.get(f"/api/v1/applications/{application_id}/ai-analysis").status_code == 403


def test_an_analyst_reruns_one_kind_without_the_cache(
    app: FastAPI, applicant: TestClient, analyst: TestClient, db_session: Session
) -> None:
    application_id = analysed(app, applicant, db_session)

    response = analyst.post(
        f"/api/v1/applications/{application_id}/ai-analysis/run",
        json={"kinds": ["summary", "summary"]},
        headers=CLIENT,
    )

    assert response.status_code == 202
    [job_id] = response.json()["job_ids"]
    job = db_session.get(Job, UUID(job_id))
    assert job is not None
    assert job.payload["use_cache"] is False
    assert job.dedupe_key is not None
    assert job.dedupe_key.endswith(":run2")
    status = analyst.get(f"/api/v1/applications/{application_id}/ai-analysis").json()
    assert status["items"][3]["status"] == "pending"
    run_jobs(app)
    db_session.expire_all()
    assert db_session.scalars(select(Job).where(Job.id == job.id)).one().status == "succeeded"


def test_a_full_rerun_queues_every_available_kind(
    app: FastAPI, applicant: TestClient, analyst: TestClient, db_session: Session
) -> None:
    application_id = analysed(app, applicant, db_session)

    response = analyst.post(
        f"/api/v1/applications/{application_id}/ai-analysis/run", json={}, headers=CLIENT
    )

    assert len(response.json()["job_ids"]) == 6


def test_runs_need_a_submitted_application_with_text(
    applicant: TestClient, analyst: TestClient, staff_login: StaffLogin, db_session: Session
) -> None:
    draft = create(applicant)
    applicant.patch(f"/api/v1/applications/{draft}", json=fields(db_session), headers=CLIENT)
    url = f"/api/v1/applications/{draft}/ai-analysis/run"

    assert analyst.post(url, json={}, headers=CLIENT).json()["error"]["code"] == (
        "application.invalid_transition"
    )
    without_text = prepared(applicant, db_session)
    submit(applicant, without_text)
    missing = analyst.post(
        f"/api/v1/applications/{without_text}/ai-analysis/run",
        json={"kinds": ["extraction", "summary"]},
        headers=CLIENT,
    )
    assert (missing.status_code, missing.json()["error"]["code"]) == (409, "ai.input_missing")
    board = staff_login("board", "board@example.test")
    assert board.post(url, json={}, headers=CLIENT).status_code == 403


def test_the_comparison_screen_reads_rows_or_explains_their_absence(
    app: FastAPI,
    applicant: TestClient,
    analyst: TestClient,
    staff_login: StaffLogin,
    db_session: Session,
) -> None:
    application_id = analysed(app, applicant, db_session)
    without_text = prepared(applicant, db_session)
    submit(applicant, without_text)
    board = staff_login("board", "board@example.test")

    ready = board.get(f"/api/v1/applications/{application_id}/comparison").json()
    empty = analyst.get(f"/api/v1/applications/{without_text}/comparison").json()

    assert ready["status"] == "succeeded"
    assert ready["tolerance_percent"] == 5
    assert ready["explanations_available"] is True
    assert [row["field"] for row in ready["rows"]][-1] == "sector"
    assert empty == {
        "status": "not_started",
        "rows": [],
        "tolerance_percent": None,
        "explanations_available": None,
        "error_code": None,
    }
    denied = applicant.get(f"/api/v1/applications/{application_id}/comparison")
    assert denied.status_code == 403

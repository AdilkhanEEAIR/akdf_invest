from typing import Any

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from openpyxl import Workbook
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.jobs.public import Job
from tests.api.application_helpers import create
from tests.api.conftest import StaffLogin
from tests.api.document_helpers import PDF_BYTES, broken_xlsx, upload
from tests.api.test_text_extraction import run_jobs
from tests.workbook_factory import healthy_model, workbook_bytes


@pytest.fixture
def admin(staff_login: StaffLogin) -> TestClient:
    return staff_login("admin", "admin@example.test")


def model_version(client: TestClient, application_id: str) -> dict[str, Any]:
    items = client.get(f"/api/v1/applications/{application_id}/document-items").json()["items"]
    [item] = [item for item in items if item["requirement"]["code"] == "financial_model"]
    version: dict[str, Any] = item["versions"][0]
    return version


def send_model(client: TestClient, content: bytes, filename: str = "model.xlsx") -> str:
    application_id = create(client)
    response = upload(client, application_id, "financial_model", filename, content)
    assert response.status_code == 201
    return application_id


def test_a_model_is_checked_in_the_background(
    app: FastAPI, applicant: TestClient, admin: TestClient, db_session: Session
) -> None:
    application_id = send_model(applicant, healthy_model())
    waiting = model_version(admin, application_id)["check"]
    assert (waiting["status"], waiting["checked_at"]) == ("pending", None)

    run_jobs(app)

    check = model_version(admin, application_id)["check"]
    job = db_session.scalars(select(Job)).one()
    assert (check["status"], check["findings"]) == ("done", [])
    assert check["checked_at"] is not None
    assert job.kind == "document.check_workbook"
    assert job.dedupe_key == f"document.check_workbook:{job.payload['document_id']}"


def test_findings_reach_the_staff_and_not_the_applicant(
    app: FastAPI, applicant: TestClient, admin: TestClient
) -> None:
    def fill(workbook: Workbook) -> None:
        workbook.create_sheet("Notes").sheet_state = "hidden"

    application_id = send_model(applicant, workbook_bytes(fill))
    run_jobs(app)

    assert model_version(admin, application_id)["check"]["findings"] == [
        {"code": "hidden_sheets", "details": {"count": 1, "total": None, "places": ["Notes"]}}
    ]
    assert model_version(applicant, application_id)["check"] is None


def test_a_model_in_pdf_is_not_checked(
    applicant: TestClient, admin: TestClient, db_session: Session
) -> None:
    application_id = send_model(applicant, PDF_BYTES, "model.pdf")

    kinds = [job.kind for job in db_session.scalars(select(Job))]
    assert model_version(admin, application_id)["check"]["status"] == "not_applicable"
    assert kinds == ["document.extract_text"]


def test_a_file_that_does_not_open_fails_once(
    app: FastAPI, applicant: TestClient, admin: TestClient, db_session: Session
) -> None:
    application_id = send_model(applicant, broken_xlsx())
    run_jobs(app)

    job = db_session.scalars(select(Job)).one()
    assert model_version(admin, application_id)["check"]["status"] == "failed"
    assert (job.status, job.error_code, job.attempts) == ("failed", "document.unreadable", 1)

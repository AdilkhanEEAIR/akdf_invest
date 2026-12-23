from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.jobs.public import Job, Worker
from app.modules.documents.models import DocumentText
from tests.api.application_helpers import create
from tests.api.document_helpers import upload, xlsx_bytes
from tests.pdf_factory import blank_pdf, text_pdf


def run_jobs(app: FastAPI) -> None:
    worker: Worker = app.state.worker
    while worker.run_once():
        pass


def document_of(client: TestClient, application_id: str) -> dict[str, object]:
    items: list[dict[str, object]] = client.get(
        f"/api/v1/applications/{application_id}/documents"
    ).json()["items"]
    return items[0]


def test_text_is_extracted_page_by_page_in_the_background(
    app: FastAPI, applicant: TestClient, db_session: Session
) -> None:
    application_id = create(applicant)
    document_id = upload(
        applicant, application_id, content=text_pdf(["Business plan page one", "Revenue 900000"])
    ).json()["id"]

    assert document_of(applicant, application_id)["text_status"] == "pending"
    run_jobs(app)

    document = document_of(applicant, application_id)
    text = db_session.scalars(select(DocumentText)).one()
    job = db_session.scalars(select(Job)).one()
    assert document["text_status"] == "extracted"
    assert document["page_count"] == 2
    assert text.pages[1].strip() == "Revenue 900000"
    assert str(text.document_id) == document_id
    assert job.status == "succeeded"
    assert job.result == {
        "pages": 2,
        "chars": len("Business plan page one") + len("Revenue 900000"),
    }


def test_a_scan_without_a_text_layer_fails_with_a_reason(
    app: FastAPI, applicant: TestClient, db_session: Session
) -> None:
    application_id = create(applicant)
    upload(applicant, application_id, content=blank_pdf())

    run_jobs(app)

    document = document_of(applicant, application_id)
    job = db_session.scalars(select(Job)).one()
    assert document["text_status"] == "failed"
    assert document["text_error"] == "no_text_layer"
    assert document["page_count"] == 2
    assert (job.status, job.error_code, job.attempts) == ("failed", "document.no_text_layer", 1)


def test_a_broken_pdf_is_marked_unreadable(app: FastAPI, applicant: TestClient) -> None:
    application_id = create(applicant)
    upload(applicant, application_id, content=b"%PDF-1.4\nthis is not really a pdf")

    run_jobs(app)

    assert document_of(applicant, application_id)["text_error"] == "unreadable"


def test_spreadsheets_do_not_go_to_text_extraction(
    app: FastAPI, applicant: TestClient, db_session: Session
) -> None:
    application_id = create(applicant)
    upload(
        applicant, application_id, kind="financial_model", filename="m.xlsx", content=xlsx_bytes()
    )

    assert [job.kind for job in db_session.scalars(select(Job))] == ["document.check_workbook"]
    run_jobs(app)

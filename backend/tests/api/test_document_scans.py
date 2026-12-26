from collections.abc import Iterator
from datetime import timedelta
from typing import Any

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core import clock
from app.core.jobs.models import Job
from app.core.jobs.public import NewJob, enqueue
from app.modules.audit.models import AuditLog
from app.modules.documents.scanning import RESCAN, Scanner, configure_scanning, find_threat
from tests.api.auth_helpers import CLIENT
from tests.api.document_helpers import PDF_BYTES, accept_all, upload
from tests.api.test_ai_analysis_jobs import prepared, run_jobs
from tests.scanner import VIRUS_MARK, closed_port, fake_scanner

INFECTED_PDF = PDF_BYTES + VIRUS_MARK


@pytest.fixture(autouse=True)
def _scanning_off_afterwards(app: FastAPI) -> Iterator[None]:
    assert app
    yield
    configure_scanning("", 0)


def latest(client: TestClient, application_id: str, code: str = "business_plan") -> Any:
    items = client.get(f"/api/v1/applications/{application_id}/document-items").json()["items"]
    [found] = [item for item in items if item["requirement"]["code"] == code]
    return found["status"], found["versions"][0]


def download(client: TestClient, document_id: str) -> Any:
    return client.get(f"/api/v1/documents/{document_id}/download")


def code_of(response: Any) -> str:
    return str(response.json()["error"]["code"])


def run_all(app: FastAPI, session: Session) -> None:
    session.execute(update(Job).values(run_after=clock.utc_now() - timedelta(minutes=1)))
    session.commit()
    run_jobs(app.state.worker)
    session.expire_all()


def test_the_scanner_is_asked_in_parts() -> None:
    with fake_scanner() as port:
        scanner = Scanner("127.0.0.1", port)
        assert find_threat(scanner, b"a" * 200_000) is None
        assert find_threat(scanner, b"a" * 200_000 + VIRUS_MARK) == "Fake.Test.Virus"


def test_a_file_opens_only_after_a_clean_answer(
    app: FastAPI, applicant: TestClient, db_session: Session
) -> None:
    with fake_scanner() as port:
        configure_scanning("127.0.0.1", port)
        application_id = prepared(applicant, db_session)
        _, version = latest(applicant, application_id)
        assert version["scan_status"] == "pending"
        assert code_of(download(applicant, version["id"])) == "document.not_scanned"

        run_all(app, db_session)

    _, version = latest(applicant, application_id)
    assert version["scan_status"] == "clean"
    assert download(applicant, version["id"]).status_code == 200


def test_an_infected_file_is_closed_and_asked_again(
    app: FastAPI, applicant: TestClient, db_session: Session
) -> None:
    with fake_scanner() as port:
        configure_scanning("127.0.0.1", port)
        application_id = prepared(applicant, db_session)
        upload(applicant, application_id, content=INFECTED_PDF)
        run_all(app, db_session)

    status, version = latest(applicant, application_id)
    assert (status, version["scan_status"]) == ("requested", "infected")
    assert code_of(download(applicant, version["id"])) == "document.infected"
    submitted = applicant.post(
        f"/api/v1/applications/{application_id}/submit",
        json={"consent_accepted": True},
        headers=CLIENT,
    )
    assert submitted.status_code == 422
    entry = db_session.scalars(select(AuditLog).where(AuditLog.action == "document.infected")).one()
    assert entry.details == {"threat": "Fake.Test.Virus"}

    configure_scanning("", 0)
    assert code_of(download(applicant, version["id"])) == "document.infected"
    upload(applicant, application_id, content=PDF_BYTES)
    assert latest(applicant, application_id)[0] == "received"


def test_an_unavailable_service_does_not_stop_the_upload(
    app: FastAPI, applicant: TestClient, db_session: Session
) -> None:
    configure_scanning("127.0.0.1", closed_port())
    application_id = prepared(applicant, db_session)
    run_all(app, db_session)
    _, plan = latest(applicant, application_id)
    assert plan["scan_status"] == "failed"
    assert code_of(download(applicant, plan["id"])) == "document.not_scanned"
    configure_scanning("", 0)
    assert latest(applicant, application_id)[1]["scan_status"] == "off"
    assert download(applicant, plan["id"]).status_code == 200

    with fake_scanner() as port:
        configure_scanning("127.0.0.1", port)
        run_all(app, db_session)
        run_all(app, db_session)

    for code in ("business_plan", "financial_model"):
        assert latest(applicant, application_id, code)[1]["scan_status"] == "clean"


def test_files_open_without_a_service_and_are_checked_when_it_appears(
    app: FastAPI, applicant: TestClient, db_session: Session
) -> None:
    application_id = prepared(applicant, db_session)
    run_all(app, db_session)
    _, version = latest(applicant, application_id)
    assert version["scan_status"] == "off"
    assert download(applicant, version["id"]).status_code == 200
    assert RESCAN in app.state.worker.daily_kinds

    with fake_scanner() as port:
        configure_scanning("127.0.0.1", port)
        enqueue(db_session, NewJob(kind=RESCAN, payload={}, max_attempts=1))
        db_session.commit()
        run_all(app, db_session)
        run_all(app, db_session)

    assert latest(applicant, application_id)[1]["scan_status"] == "clean"


def test_an_unscanned_file_cannot_be_accepted(
    app: FastAPI, applicant: TestClient, analyst: TestClient, db_session: Session
) -> None:
    application_id = prepared(applicant, db_session)
    applicant.post(
        f"/api/v1/applications/{application_id}/submit",
        json={"consent_accepted": True},
        headers=CLIENT,
    )
    run_all(app, db_session)
    analyst.post(f"/api/v1/applications/{application_id}/assign", headers=CLIENT)
    configure_scanning("127.0.0.1", closed_port())
    enqueue(db_session, NewJob(kind=RESCAN, payload={}, max_attempts=1))
    db_session.commit()
    run_all(app, db_session)
    run_all(app, db_session)

    accept_all(analyst, application_id)

    status, version = latest(analyst, application_id)
    assert (status, version["scan_status"]) == ("received", "failed")

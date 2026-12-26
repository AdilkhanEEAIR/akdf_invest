import hashlib
import io
import zipfile
from datetime import timedelta
from uuid import UUID

from docx import Document
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import clock
from app.core.config import Settings
from app.core.storage import FileStorage
from app.modules.documents.models import Document as StoredDocument
from app.modules.reports.models import GeneratedReport
from app.modules.reports.service import delete_old_dossiers
from tests.api.application_helpers import submitted
from tests.api.auth_helpers import CLIENT
from tests.api.document_helpers import accept_all
from tests.api.test_reports_api import generate
from tests.api.test_review_api import SUMMARY, conclude, to_committee, url
from tests.api.test_voting_api import PROPOSAL, RATIONALE, vote


def unpacked(client: TestClient, report_id: str) -> dict[str, bytes]:
    response = client.get(f"/api/v1/reports/{report_id}/download")
    assert response.status_code == 200
    assert response.headers["content-type"] == "application/zip"
    with zipfile.ZipFile(io.BytesIO(response.content)) as archive:
        return {name: archive.read(name) for name in archive.namelist()}


def word_text(content: bytes) -> str:
    document = Document(io.BytesIO(content))
    cells = [cell.text for table in document.tables for row in table.rows for cell in row.cells]
    return "\n".join([paragraph.text for paragraph in document.paragraphs] + cells)


def test_a_dossier_holds_accepted_documents_and_a_matching_inventory(
    app: FastAPI, applicant: TestClient, analyst: TestClient, db_session: Session
) -> None:
    application_id = submitted(applicant, db_session)
    conclude(analyst, application_id)
    accept_all(analyst, application_id)

    started = generate(app, analyst, application_id, "dossier")
    files = unpacked(analyst, started["report_id"])

    listed = analyst.get(url(application_id, "/reports")).json()["items"][0]
    assert listed["filename"].endswith("-dossier.zip")
    made = [name for name in files if not name.startswith("documents/")]
    assert made == [
        "00-inventory.docx",
        "01-application.xlsx",
        "02-memorandum.docx",
        "03-history.docx",
    ]
    assert "documents/01-business_plan.pdf" in files
    assert len(files) == len(made) + 5
    inventory = word_text(files["00-inventory.docx"])
    for name, content in files.items():
        if name != "00-inventory.docx":
            assert name in inventory
            assert hashlib.sha256(content).hexdigest() in inventory
    assert "Все документы приняты" in inventory
    assert "{{" not in inventory + word_text(files["03-history.docx"])
    assert SUMMARY in word_text(files["02-memorandum.docx"])


def test_documents_that_are_not_accepted_are_only_named(
    app: FastAPI, applicant: TestClient, analyst: TestClient, db_session: Session
) -> None:
    application_id = submitted(applicant, db_session)

    started = generate(app, analyst, application_id, "dossier")
    files = unpacked(analyst, started["report_id"])

    assert not [name for name in files if name.startswith("documents/")]
    assert "Бизнес-план" in word_text(files["00-inventory.docx"])


def test_a_decided_application_brings_the_decision_and_the_protocol(
    app: FastAPI,
    applicant: TestClient,
    analyst: TestClient,
    members: list[TestClient],
    voting: None,
    db_session: Session,
) -> None:
    assert voting is None
    application_id = submitted(applicant, db_session)
    conclude(analyst, application_id, **PROPOSAL)
    to_committee(analyst, application_id)
    analyst.post(
        url(application_id, "/comments"), json={"body": "Служебная заметка"}, headers=CLIENT
    )
    for member in members[:3]:
        vote(member, application_id, "for")

    started = generate(app, analyst, application_id, "dossier")
    files = unpacked(members[0], started["report_id"])

    history = word_text(files["03-history.docx"])
    assert "одобрена" in history
    assert RATIONALE in history
    assert "Сотрудник analyst" in history
    assert "Голос" in word_text(files["04-board-protocol.docx"])
    words = [word_text(content) for name, content in files.items() if name.endswith(".docx")]
    assert not any("Служебная заметка" in text for text in words)


def test_a_changed_document_stops_the_build(
    app: FastAPI,
    applicant: TestClient,
    analyst: TestClient,
    db_session: Session,
    settings: Settings,
) -> None:
    application_id = submitted(applicant, db_session)
    accept_all(analyst, application_id)
    db_session.expire_all()
    document = db_session.scalars(
        select(StoredDocument).where(StoredDocument.kind == "business_plan")
    ).one()
    FileStorage(settings.storage_dir).path_for(document.storage_key).write_bytes(b"other")

    started = generate(app, analyst, application_id, "dossier")

    listed = analyst.get(url(application_id, "/reports")).json()["items"][0]
    assert (listed["id"], listed["status"]) == (started["report_id"], "failed")


def test_only_the_analyst_builds_and_old_dossiers_disappear(
    app: FastAPI,
    applicant: TestClient,
    analyst: TestClient,
    board: TestClient,
    db_session: Session,
    settings: Settings,
) -> None:
    application_id = submitted(applicant, db_session)
    refused = [
        client.post(url(application_id, "/reports"), json={"kind": "dossier"}, headers=CLIENT)
        for client in (applicant, board)
    ]
    dossier = generate(app, analyst, application_id, "dossier")
    export = generate(app, analyst, application_id, "excel_export")
    storage = FileStorage(settings.storage_dir)
    db_session.expire_all()
    row = db_session.get_one(GeneratedReport, UUID(dossier["report_id"]))
    assert row.storage_key is not None
    path = storage.path_for(row.storage_key)
    now = clock.utc_now()

    kept = delete_old_dossiers(db_session, storage, now + timedelta(days=6))
    still_there = path.exists()
    deleted = delete_old_dossiers(db_session, storage, now + timedelta(days=8))

    assert [response.status_code for response in refused] == [403, 403]
    assert (kept, still_there) == ({"deleted": 0}, True)
    assert (deleted, path.exists()) == ({"deleted": 1}, False)
    left = analyst.get(url(application_id, "/reports")).json()["items"]
    assert [item["id"] for item in left] == [export["report_id"]]
    assert "report.cleanup" in app.state.worker.daily_kinds

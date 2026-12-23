from typing import Any
from uuid import UUID

from alembic import command
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.modules.documents.models import Document, DocumentText
from app.modules.documents.public import business_plan_text
from app.modules.rules.public import active_profile
from tests.api.application_helpers import create
from tests.api.auth_helpers import CLIENT
from tests.api.conftest import StaffLogin
from tests.api.document_helpers import upload, xlsx_bytes
from tests.db import alembic_config

NEW_REQUIREMENT = {
    "code": "environment_permit",
    "group_code": "permits",
    "name_ru": "Экологическое заключение",
    "name_ky": "Экологиялык корутунду",
    "name_en": "Environmental clearance",
    "kind": "other",
    "required_for": "committee",
    "extensions": ["pdf"],
    "position": 12,
}


def items(client: TestClient, application_id: str) -> dict[str, dict[str, Any]]:
    response = client.get(
        f"/api/v1/applications/{application_id}/document-items",
        headers={"Accept-Language": "en"},
    )
    assert response.status_code == 200
    return {item["requirement"]["code"]: item for item in response.json()["items"]}


def test_a_new_application_gets_the_checklist(applicant: TestClient) -> None:
    application_id = create(applicant)

    checklist = items(applicant, application_id)
    body = applicant.get(f"/api/v1/applications/{application_id}/document-items").json()

    assert list(checklist) == [
        "credit_history_consent",
        "anticorruption_declaration",
        "business_plan",
        "financial_model",
        "budget_and_quotes",
        "financial_statements",
        "bank_statements",
        "registration_certificate",
        "charter",
        "land_rights",
        "construction_permit",
    ]
    assert checklist["business_plan"]["status"] == "requested"
    assert checklist["charter"]["requirement"] == {
        "code": "charter",
        "group_code": "legal",
        "name": "Charter",
        "hint": "Upload fictional data only.",
        "required_for": "committee",
        "extensions": ["pdf"],
        "kind": "charter",
    }
    assert body["ready"] == {"accepted": 0, "required": 5}


def test_a_second_upload_is_version_two_and_ai_reads_the_latest(
    applicant: TestClient, db_session: Session
) -> None:
    application_id = create(applicant)
    item_id = str(items(applicant, application_id)["business_plan"]["id"])

    first = applicant.post(
        f"/api/v1/applications/{application_id}/documents",
        data={"item_id": item_id},
        files={"file": ("plan.pdf", b"%PDF-1.4\n%%EOF\n", "application/pdf")},
        headers=CLIENT,
    )
    second = upload(applicant, application_id)

    assert (first.status_code, second.status_code) == (201, 201)
    plan = items(applicant, application_id)["business_plan"]
    assert plan["status"] == "received"
    assert [version["version_no"] for version in plan["versions"]] == [2, 1]
    for document in db_session.scalars(
        select(Document).where(Document.application_id == UUID(application_id))
    ):
        document.text_status = "extracted"
        db_session.add(
            DocumentText(document_id=document.id, pages=["план"], char_count=4, text_sha256="0")
        )
    db_session.commit()
    latest = business_plan_text(db_session, UUID(application_id))
    assert latest is not None
    assert str(latest.document_id) == second.json()["id"]


def test_deleting_the_last_file_returns_the_item_and_formats_are_checked(
    applicant: TestClient,
) -> None:
    application_id = create(applicant)
    charter = upload(applicant, application_id, kind="charter").json()["id"]
    wrong = applicant.post(
        f"/api/v1/applications/{application_id}/documents",
        data={"item_id": str(items(applicant, application_id)["business_plan"]["id"])},
        files={"file": ("model.xlsx", xlsx_bytes(), "application/octet-stream")},
        headers=CLIENT,
    )

    assert items(applicant, application_id)["charter"]["status"] == "received"
    assert applicant.delete(f"/api/v1/documents/{charter}", headers=CLIENT).status_code == 204
    assert items(applicant, application_id)["charter"]["status"] == "requested"
    assert wrong.status_code == 415
    assert wrong.json()["error"]["code"] == "document.type_not_allowed"


def test_a_new_requirement_reaches_new_applications_only(
    applicant: TestClient, staff_login: StaffLogin, db_session: Session
) -> None:
    admin = staff_login("admin", "admin@example.test")
    old = create(applicant)

    created = admin.post(
        "/api/v1/admin/references/document-requirements", json=NEW_REQUIREMENT, headers=CLIENT
    )
    fresh = create(applicant)
    switched = admin.patch(
        f"/api/v1/admin/references/document-requirements/{created.json()['id']}",
        json={"required_for": "submission"},
        headers=CLIENT,
    )

    assert created.status_code == 201
    assert switched.json()["required_for"] == "submission"
    assert "environment_permit" not in items(applicant, old)
    assert "environment_permit" in items(applicant, fresh)
    kinds = active_profile(db_session).config.required_document_kinds
    assert [str(kind) for kind in kinds] == ["business_plan", "financial_model", "other"]
    assert applicant.get("/api/v1/admin/references/document-requirements").status_code == 403


def test_a_requirement_keeps_formats_that_its_kind_accepts(staff_login: StaffLogin) -> None:
    admin = staff_login("admin", "admin@example.test")
    path = "/api/v1/admin/references/document-requirements"
    listed = admin.get(path).json()["items"]
    charter = next(item for item in listed if item["code"] == "charter")

    wrong = admin.patch(
        f"{path}/{charter['id']}", json={"extensions": ["pdf", "xlsx"]}, headers=CLIENT
    )
    cleared = admin.patch(f"{path}/{charter['id']}", json={"hint_ru": None}, headers=CLIENT)

    assert wrong.status_code == 422
    assert wrong.json()["error"]["details"][0]["field"] == "extensions"
    assert cleared.json()["hint_ru"] is None
    assert cleared.json()["extensions"] == ["pdf"]


def test_the_migration_links_old_files_to_items(
    applicant: TestClient, db_session: Session, settings: Settings
) -> None:
    application_id = create(applicant)
    upload(applicant, application_id)
    upload(applicant, application_id, kind="budget_and_quotes")
    db_session.close()

    config = alembic_config(settings.database_url)
    command.downgrade(config, "0028")
    command.upgrade(config, "head")

    checklist = items(applicant, application_id)
    assert checklist["business_plan"]["status"] == "received"
    assert checklist["budget_and_quotes"]["status"] == "received"
    assert checklist["charter"]["status"] == "requested"

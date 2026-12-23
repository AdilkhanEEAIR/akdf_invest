from typing import Any
from uuid import UUID

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.modules.applications.public import run_prescreening
from tests.api.auth_helpers import CLIENT
from tests.api.document_helpers import upload, xlsx_bytes
from tests.unit.test_application_service import complete_fields


def fields(db_session: Session, **overrides: object) -> dict[str, Any]:
    return complete_fields(db_session, **overrides).model_dump(mode="json", exclude_none=True)


def create(client: TestClient) -> str:
    response = client.post("/api/v1/applications", headers=CLIENT)
    assert response.status_code == 201
    application_id: str = response.json()["id"]
    return application_id


def attach_documents(client: TestClient, application_id: str) -> None:
    plan = upload(client, application_id)
    model = upload(
        client, application_id, kind="financial_model", filename="model.xlsx", content=xlsx_bytes()
    )
    assert (plan.status_code, model.status_code) == (201, 201)
    for code in ("financial_statements", "registration_certificate", "charter"):
        assert upload(client, application_id, kind=code).status_code == 201


def submitted(client: TestClient, db_session: Session, **overrides: object) -> str:
    application_id = create(client)
    patched = client.patch(
        f"/api/v1/applications/{application_id}",
        json=fields(db_session, **overrides),
        headers=CLIENT,
    )
    assert patched.status_code == 200
    attach_documents(client, application_id)
    response = client.post(
        f"/api/v1/applications/{application_id}/submit",
        json={"consent_accepted": True},
        headers=CLIENT,
    )
    assert response.status_code == 200
    run_prescreening(db_session, UUID(application_id))
    return application_id

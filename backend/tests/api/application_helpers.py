from typing import Any

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from tests.api.auth_helpers import CLIENT
from tests.unit.test_application_service import complete_fields


def fields(db_session: Session, **overrides: object) -> dict[str, Any]:
    return complete_fields(db_session, **overrides).model_dump(mode="json", exclude_none=True)


def create(client: TestClient) -> str:
    response = client.post("/api/v1/applications", headers=CLIENT)
    assert response.status_code == 201
    application_id: str = response.json()["id"]
    return application_id


def submitted(client: TestClient, db_session: Session, **overrides: object) -> str:
    application_id = create(client)
    patched = client.patch(
        f"/api/v1/applications/{application_id}",
        json=fields(db_session, **overrides),
        headers=CLIENT,
    )
    assert patched.status_code == 200
    response = client.post(
        f"/api/v1/applications/{application_id}/submit",
        json={"consent_accepted": True},
        headers=CLIENT,
    )
    assert response.status_code == 200
    return application_id

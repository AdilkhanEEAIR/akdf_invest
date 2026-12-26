from datetime import date, timedelta
from typing import Any
from uuid import UUID, uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import clock
from app.core.workdays import local_date
from app.modules.admin.models import ApiKey
from app.modules.audit.models import AuditLog
from tests.api.auth_helpers import CLIENT

KEYS = "/api/v1/admin/api-keys"
OVERVIEW = "/api/v1/external/overview"


def in_days(days: int) -> date:
    return local_date(clock.utc_now(), 6) + timedelta(days=days)


def issue(admin: TestClient, days: int = 90) -> Any:
    data = {"name": "Таблица руководителя", "expires_on": in_days(days).isoformat()}
    return admin.post(KEYS, json=data, headers=CLIENT)


def read(client: TestClient, key: str) -> Any:
    return client.get(OVERVIEW, headers={"Authorization": f"Bearer {key}"})


def test_a_key_reads_the_overview_without_people(
    client: TestClient, admin: TestClient, db_session: Session
) -> None:
    issued = issue(admin)
    assert issued.status_code == 201
    key = issued.json()["key"]

    response = read(client, key)

    assert response.status_code == 200
    assert response.json()["submitted"] == 0
    assert "workload" not in response.json()
    [listed] = admin.get(KEYS).json()["items"]
    assert (listed["prefix"], listed["state"]) == (key[:12], "active")
    assert listed["last_used_at"]
    assert "key" not in listed
    stored = db_session.scalars(select(ApiKey)).one()
    assert key not in stored.key_hash
    entry = db_session.scalars(select(AuditLog).where(AuditLog.action == "api_key.issued")).one()
    assert key not in str(entry.details)


def test_a_revoked_or_expired_key_is_refused(
    client: TestClient, admin: TestClient, db_session: Session
) -> None:
    revoked = issue(admin).json()
    assert admin.post(f"{KEYS}/{revoked['id']}/revoke", headers=CLIENT).json()["state"] == "revoked"
    assert admin.post(f"{KEYS}/{revoked['id']}/revoke", headers=CLIENT).status_code == 409
    assert admin.post(f"{KEYS}/{uuid4()}/revoke", headers=CLIENT).status_code == 404

    expired = issue(admin, days=0).json()
    assert read(client, expired["key"]).status_code == 200
    db_session.get_one(ApiKey, UUID(expired["id"])).expires_on = in_days(-1)
    db_session.commit()

    for key in (revoked["key"], expired["key"], "akdf_wrong"):
        response = read(client, key)
        assert response.status_code == 401
        assert response.json()["error"]["code"] == "api_key.invalid"
    assert client.get(OVERVIEW).status_code == 401


def test_a_key_opens_nothing_else(client: TestClient, admin: TestClient) -> None:
    headers = {"Authorization": f"Bearer {issue(admin).json()['key']}"}

    for path in ("/api/v1/overview", "/api/v1/applications", KEYS):
        assert client.get(path, headers=headers).status_code == 401


@pytest.mark.parametrize("days", [-1, 367])
def test_the_term_is_limited_to_a_year(admin: TestClient, days: int) -> None:
    assert issue(admin, days).status_code == 422


def test_only_the_administrator_issues_keys(analyst: TestClient, board: TestClient) -> None:
    for person in (analyst, board):
        assert person.get(KEYS).status_code == 403
        assert issue(person).status_code == 403

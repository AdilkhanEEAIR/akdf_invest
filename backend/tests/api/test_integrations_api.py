from typing import Any

from fastapi.testclient import TestClient

from tests.api.auth_helpers import CLIENT

BASE = "/api/v1/admin/integrations"


def systems(client: TestClient) -> dict[str, dict[str, Any]]:
    return {item["system"]: item for item in client.get(BASE).json()["items"]}


def switch(client: TestClient, system: str, *, enabled: bool) -> int:
    body = {"is_enabled": enabled}
    return client.put(f"{BASE}/{system}", json=body, headers=CLIENT).status_code


def check(client: TestClient, system: str) -> int:
    return client.post(f"{BASE}/{system}/check", headers=CLIENT).status_code


def test_the_admin_checks_and_switches_every_system(admin: TestClient) -> None:
    start = systems(admin)
    assert list(start) == ["company_registry", "credit_bureau", "accounting", "e_signature"]
    assert all(item["is_enabled"] and item["simulated"] for item in start.values())

    assert [check(admin, system) for system in start] == [200] * 4
    assert switch(admin, "accounting", enabled=False) == 200
    assert check(admin, "accounting") == 409

    after = systems(admin)
    assert after["accounting"]["is_enabled"] is False
    assert after["accounting"]["last_outcome"] == "ok"
    journal = admin.get(f"{BASE}/exchanges").json()
    assert journal["total"] == 4
    only = admin.get(f"{BASE}/exchanges", params={"system": "accounting"}).json()
    assert [row["system"] for row in only["items"]] == ["accounting"]
    assert "answer" not in only["items"][0]


def test_only_the_admin_manages_systems(
    applicant: TestClient, analyst: TestClient, board: TestClient
) -> None:
    for client in (applicant, analyst, board):
        assert client.get(BASE).status_code == 403
        assert switch(client, "accounting", enabled=False) == 403
        assert check(client, "accounting") == 403
        assert client.get(f"{BASE}/exchanges").status_code == 403

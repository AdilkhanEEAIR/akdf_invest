from fastapi import FastAPI
from fastapi.testclient import TestClient

from tests.api.auth_helpers import CLIENT, PASSWORD, register

NEW_PASSWORD = "new-correct-horse-battery"


def login(client: TestClient, password: str) -> int:
    response = client.post(
        "/api/v1/auth/login",
        json={"email": "owner@example.test", "password": password},
        headers=CLIENT,
    )
    return response.status_code


def test_user_updates_name_and_locale(client: TestClient) -> None:
    register(client)

    response = client.patch(
        "/api/v1/users/me", json={"full_name": "  Асель Т.  ", "locale": "ky"}, headers=CLIENT
    )

    assert response.status_code == 200
    assert response.json()["full_name"] == "Асель Т."
    assert response.json()["locale"] == "ky"
    assert client.get("/api/v1/auth/me").json()["user"]["locale"] == "ky"


def test_profile_update_rejects_unknown_fields(client: TestClient) -> None:
    register(client)

    response = client.patch("/api/v1/users/me", json={"role": "admin"}, headers=CLIENT)

    assert response.status_code == 422


def test_password_change_revokes_other_sessions_and_keeps_this_one(
    app: FastAPI, client: TestClient
) -> None:
    register(client)
    with TestClient(app) as other_device:
        assert login(other_device, PASSWORD) == 200

        response = client.post(
            "/api/v1/users/me/password",
            json={"current_password": PASSWORD, "new_password": NEW_PASSWORD},
            headers=CLIENT,
        )

        assert response.status_code == 204
        assert client.post("/api/v1/auth/refresh", headers=CLIENT).status_code == 200
        assert other_device.post("/api/v1/auth/refresh", headers=CLIENT).status_code == 401
        assert login(other_device, PASSWORD) == 401
        assert login(other_device, NEW_PASSWORD) == 200


def test_password_change_needs_the_current_password(client: TestClient) -> None:
    register(client)

    response = client.post(
        "/api/v1/users/me/password",
        json={"current_password": "wrong-password", "new_password": NEW_PASSWORD},
        headers=CLIENT,
    )

    assert response.status_code == 401
    assert response.json()["error"]["code"] == "auth.invalid_credentials"


def test_applicant_reads_and_updates_own_organization(client: TestClient) -> None:
    register(client)

    assert client.get("/api/v1/organizations/me").json()["inn"] == "01234567890123"
    response = client.patch(
        "/api/v1/organizations/me", json={"employees_count": 40}, headers=CLIENT
    )

    assert response.status_code == 200
    assert response.json()["employees_count"] == 40


def test_organization_inn_cannot_take_another_companys_value(client: TestClient) -> None:
    register(client, email="first@example.test", inn="11111111111111")
    client.cookies.clear()
    register(client, email="second@example.test", inn="22222222222222")

    response = client.patch(
        "/api/v1/organizations/me", json={"inn": "11111111111111"}, headers=CLIENT
    )

    assert response.status_code == 409
    assert response.json()["error"]["details"][0]["field"] == "inn"


def test_organization_profile_is_for_applicants_only(client: TestClient) -> None:
    assert client.get("/api/v1/organizations/me").status_code == 401


def test_company_region_cannot_be_removed(client: TestClient) -> None:
    register(client)

    response = client.patch("/api/v1/organizations/me", json={"region_id": None}, headers=CLIENT)

    assert response.status_code == 422
    assert client.get("/api/v1/organizations/me").json()["region_id"] is not None

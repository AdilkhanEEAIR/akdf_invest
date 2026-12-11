from datetime import date
from typing import Annotated, Any

import pytest
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient

from app.modules.auth.public import require_roles
from app.modules.users.public import UserRead, UserRole

CLIENT = {"X-Requested-With": "akdf-web"}
PASSWORD = "correct-horse-battery"


def registration(email: str = "owner@example.test") -> dict[str, Any]:
    return {
        "user": {"email": email, "password": PASSWORD, "full_name": "Асель Токтогулова"},
        "organization": {
            "legal_name": "ОсОО «Ала-Тоо Агро»",
            "legal_form": "llc",
            "inn": "01234567890123",
            "registration_date": date(2019, 3, 14).isoformat(),
            "address": "Бишкек, ул. Примерная, 1",
            "director_full_name": "Токтогулова Асель",
            "contact_phone": "+996555000111",
            "contact_email": "office@example.test",
            "employees_count": 25,
        },
    }


def register(client: TestClient) -> None:
    response = client.post("/api/v1/auth/register", json=registration(), headers=CLIENT)
    assert response.status_code == 201


def test_register_sets_http_only_cookies_and_me_returns_the_user(client: TestClient) -> None:
    response = client.post("/api/v1/auth/register", json=registration(), headers=CLIENT)

    assert response.status_code == 201
    cookies = response.headers.get_list("set-cookie")
    access = next(cookie for cookie in cookies if cookie.startswith("akdf_access="))
    refresh = next(cookie for cookie in cookies if cookie.startswith("akdf_refresh="))
    assert "HttpOnly" in access
    assert "samesite=lax" in access.lower()
    assert "Path=/api/v1/auth" in refresh

    me = client.get("/api/v1/auth/me").json()
    assert me["user"]["email"] == "owner@example.test"
    assert me["user"]["role"] == "applicant"
    assert me["organization"]["inn"] == "01234567890123"


def test_me_without_session_is_unauthenticated(client: TestClient) -> None:
    response = client.get("/api/v1/auth/me")

    assert response.status_code == 401
    assert response.json()["error"]["code"] == "auth.unauthenticated"


def test_login_with_wrong_password_is_rejected(client: TestClient) -> None:
    register(client)
    client.cookies.clear()

    response = client.post(
        "/api/v1/auth/login",
        json={"email": "owner@example.test", "password": "wrong-password"},
        headers=CLIENT,
    )

    assert response.status_code == 401
    assert response.json()["error"]["code"] == "auth.invalid_credentials"


@pytest.mark.parametrize(
    "headers",
    [{}, {"X-Requested-With": "other"}, {**CLIENT, "Origin": "https://evil.example"}],
)
def test_state_changing_requests_need_the_client_header_and_a_known_origin(
    client: TestClient, headers: dict[str, str]
) -> None:
    response = client.post(
        "/api/v1/auth/login", json={"email": "a@example.test", "password": "x"}, headers=headers
    )

    assert response.status_code == 403
    assert response.json()["error"]["code"] == "auth.csrf_failed"


def test_known_origin_is_accepted(client: TestClient) -> None:
    response = client.post(
        "/api/v1/auth/login",
        json={"email": "a@example.test", "password": "x"},
        headers={**CLIENT, "Origin": "http://localhost:3000"},
    )

    assert response.status_code == 401


def test_refresh_replaces_the_session_and_logout_ends_it(client: TestClient) -> None:
    register(client)
    first_refresh = client.cookies.get("akdf_refresh")

    refreshed = client.post("/api/v1/auth/refresh", headers=CLIENT)
    assert refreshed.status_code == 200
    assert client.cookies.get("akdf_refresh") != first_refresh

    logout = client.post("/api/v1/auth/logout", headers=CLIENT)
    assert logout.status_code == 204
    assert client.get("/api/v1/auth/me").status_code == 401
    assert client.post("/api/v1/auth/refresh", headers=CLIENT).status_code == 401


def test_login_is_rate_limited(client: TestClient) -> None:
    body = {"email": "a@example.test", "password": "x"}
    statuses = [
        client.post("/api/v1/auth/login", json=body, headers=CLIENT).status_code for _ in range(11)
    ]

    assert statuses[:10] == [401] * 10
    assert statuses[10] == 429
    limited = client.post("/api/v1/auth/login", json=body, headers=CLIENT)
    assert int(limited.headers["Retry-After"]) > 0


def test_role_guard_forbids_other_roles(app: FastAPI, client: TestClient) -> None:
    def analyst_only(user: Annotated[UserRead, Depends(require_roles(UserRole.ANALYST))]) -> str:
        return user.email

    app.add_api_route("/api/v1/test/analyst-only", analyst_only)
    register(client)

    response = client.get("/api/v1/test/analyst-only")

    assert response.status_code == 403
    assert response.json()["error"]["code"] == "auth.forbidden"

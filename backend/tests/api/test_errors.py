from typing import Any

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.core.errors import AppError, conflict_error


@pytest.fixture
def app_with_failing_routes(app: FastAPI) -> FastAPI:
    def raise_app_error() -> None:
        raise AppError("resource.not_found", 404)

    def require_number(value: int) -> dict[str, int]:
        return {"value": value}

    def raise_conflict() -> None:
        raise conflict_error("user.email")

    def crash() -> None:
        raise RuntimeError("secret internal detail")

    app.add_api_route("/test/app-error", raise_app_error)
    app.add_api_route("/test/number", require_number)
    app.add_api_route("/test/conflict", raise_conflict)
    app.add_api_route("/test/crash", crash)
    return app


@pytest.fixture
def failing_client(app_with_failing_routes: FastAPI) -> TestClient:
    return TestClient(app_with_failing_routes, raise_server_exceptions=False)


def error_of(body: Any) -> dict[str, Any]:
    assert set(body) == {"error"}
    error: dict[str, Any] = body["error"]
    return error


def test_unknown_path_returns_not_found_in_unified_format(client: TestClient) -> None:
    response = client.get("/api/v1/missing")
    error = error_of(response.json())

    assert response.status_code == 404
    assert error["code"] == "resource.not_found"
    assert error["message"] == "Запрошенный ресурс не найден"
    assert error["request_id"] == response.headers["X-Request-ID"]
    assert "details" not in error


@pytest.mark.parametrize(
    ("accept_language", "expected_message"),
    [
        ("en-US,en;q=0.9", "The requested resource was not found"),
        ("ky", "Суралган ресурс табылган жок"),
        ("de-DE, en;q=0.5", "The requested resource was not found"),
        ("de", "Запрошенный ресурс не найден"),
    ],
)
def test_error_message_follows_accept_language(
    client: TestClient, accept_language: str, expected_message: str
) -> None:
    response = client.get("/api/v1/missing", headers={"Accept-Language": accept_language})

    assert error_of(response.json())["message"] == expected_message


def test_wrong_method_returns_method_not_allowed(client: TestClient) -> None:
    response = client.post("/api/v1/health")

    assert response.status_code == 405
    assert error_of(response.json())["code"] == "http.method_not_allowed"


def test_app_error_is_rendered(failing_client: TestClient) -> None:
    response = failing_client.get("/test/app-error")

    assert response.status_code == 404
    assert error_of(response.json())["code"] == "resource.not_found"


def test_validation_error_lists_fields(failing_client: TestClient) -> None:
    response = failing_client.get("/test/number", params={"value": "abc"})
    error = error_of(response.json())

    assert response.status_code == 422
    assert error["code"] == "validation.failed"
    assert [detail["field"] for detail in error["details"]] == ["value"]


def test_unhandled_error_hides_details(failing_client: TestClient) -> None:
    response = failing_client.get("/test/crash")
    error = error_of(response.json())

    assert response.status_code == 500
    assert error["code"] == "internal.error"
    assert "secret" not in response.text
    assert error["request_id"] == response.headers["X-Request-ID"]


def test_conflict_error_names_the_field(failing_client: TestClient) -> None:
    response = failing_client.get("/test/conflict", headers={"Accept-Language": "en"})
    error = error_of(response.json())

    assert response.status_code == 409
    assert error["message"] == "This data already exists in the system"
    assert error["details"] == [
        {"field": "user.email", "code": "already_exists", "message": "already exists"}
    ]

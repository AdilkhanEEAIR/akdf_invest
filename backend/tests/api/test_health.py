import json
from uuid import UUID

import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app


def test_health_returns_ok(client: TestClient) -> None:
    response = client.get("/api/v1/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_response_gets_generated_request_id(client: TestClient) -> None:
    response = client.get("/api/v1/health")

    assert UUID(response.headers["X-Request-ID"]).version == 4


def test_valid_incoming_request_id_is_kept(client: TestClient) -> None:
    request_id = "0f6c1c5e-7c1b-4a53-9a44-4f1f6d0d2a11"

    response = client.get("/api/v1/health", headers={"X-Request-ID": request_id})

    assert response.headers["X-Request-ID"] == request_id


def test_invalid_incoming_request_id_is_replaced(client: TestClient) -> None:
    response = client.get("/api/v1/health", headers={"X-Request-ID": "not-a-uuid"})

    assert response.headers["X-Request-ID"] != "not-a-uuid"
    assert UUID(response.headers["X-Request-ID"])


def test_request_is_logged_with_request_id(
    settings: Settings, capsys: pytest.CaptureFixture[str]
) -> None:
    app = create_app(settings.model_copy(update={"log_level": "INFO"}))
    with TestClient(app) as client:
        response = client.get("/api/v1/health")

    events = [json.loads(line) for line in capsys.readouterr().out.splitlines()]
    request_events = [event for event in events if event["event"] == "http.request"]

    assert request_events == [
        {
            "event": "http.request",
            "level": "info",
            "method": "GET",
            "path": "/api/v1/health",
            "status": 200,
            "duration_ms": request_events[0]["duration_ms"],
            "request_id": response.headers["X-Request-ID"],
            "timestamp": request_events[0]["timestamp"],
        }
    ]

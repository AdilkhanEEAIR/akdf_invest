from collections.abc import Iterator
from typing import Any

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.modules.auth.public import AuthService, StaffUserCreate
from tests.api.auth_helpers import CLIENT, PASSWORD, register
from tests.unit.test_application_service import complete_fields


def fields(db_session: Session, **overrides: object) -> dict[str, Any]:
    return complete_fields(db_session, **overrides).model_dump(mode="json", exclude_none=True)


def create(client: TestClient) -> str:
    response = client.post("/api/v1/applications", headers=CLIENT)
    assert response.status_code == 201
    application_id: str = response.json()["id"]
    return application_id


@pytest.fixture
def applicant(client: TestClient) -> TestClient:
    register(client)
    return client


@pytest.fixture
def analyst(app: FastAPI, db_session: Session, settings: Settings) -> Iterator[TestClient]:
    AuthService(db_session, settings).create_staff_user(
        StaffUserCreate(
            email="analyst@example.test", password=PASSWORD, full_name="Аналитик", role="analyst"
        )
    )
    with TestClient(app) as staff_client:
        response = staff_client.post(
            "/api/v1/auth/login",
            json={"email": "analyst@example.test", "password": PASSWORD},
            headers=CLIENT,
        )
        assert response.status_code == 200
        yield staff_client


def test_applicant_fills_and_submits_an_application(
    applicant: TestClient, db_session: Session
) -> None:
    application_id = create(applicant)
    patched = applicant.patch(
        f"/api/v1/applications/{application_id}", json=fields(db_session), headers=CLIENT
    )
    assert patched.status_code == 200
    assert patched.json()["version"] == 2

    submitted = applicant.post(
        f"/api/v1/applications/{application_id}/submit",
        json={"consent_accepted": True},
        headers=CLIENT,
    )

    body = submitted.json()
    assert submitted.status_code == 200
    assert body["status"] == "in_review"
    assert body["number"].startswith("APP-")
    assert body["decision_due_at"] is not None
    evaluation = applicant.get(
        f"/api/v1/applications/{application_id}/rule-evaluation",
        headers={"Accept-Language": "en"},
    ).json()
    assert evaluation["overall"] == "eligible"
    assert evaluation["results"][0]["explanation"].startswith("The company is registered")
    history = applicant.get(f"/api/v1/applications/{application_id}/history").json()
    assert [item["transition_code"] for item in history["items"]] == ["T01", "T02", "T03"]


def test_incomplete_submission_returns_the_missing_fields(applicant: TestClient) -> None:
    application_id = create(applicant)

    response = applicant.post(
        f"/api/v1/applications/{application_id}/submit",
        json={"consent_accepted": False},
        headers=CLIENT,
    )

    assert response.status_code == 422
    error = response.json()["error"]
    assert error["code"] == "application.incomplete"
    assert {"title", "consent_accepted"} <= {detail["field"] for detail in error["details"]}


def test_draft_rejects_unknown_fields(applicant: TestClient) -> None:
    application_id = create(applicant)

    response = applicant.patch(
        f"/api/v1/applications/{application_id}", json={"status": "approved"}, headers=CLIENT
    )

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation.failed"


def test_withdrawn_application_cannot_be_withdrawn_again(applicant: TestClient) -> None:
    application_id = create(applicant)
    url = f"/api/v1/applications/{application_id}/withdraw"

    first = applicant.post(url, json={"reason": "Передумали"}, headers=CLIENT)
    second = applicant.post(url, json={}, headers=CLIENT)

    assert first.json()["status"] == "withdrawn"
    assert first.json()["withdrawal_reason"] == "Передумали"
    assert second.status_code == 409
    assert second.json()["error"]["code"] == "application.invalid_transition"


def test_list_is_paginated(applicant: TestClient) -> None:
    created = [create(applicant) for _ in range(3)]

    first = applicant.get("/api/v1/applications", params={"page_size": 2}).json()
    second = applicant.get("/api/v1/applications", params={"page": 2, "page_size": 2}).json()

    assert first["total"] == 3
    assert len(first["items"]) == 2
    assert len(second["items"]) == 1
    seen = {item["id"] for item in first["items"] + second["items"]}
    assert seen == set(created)
    assert applicant.get("/api/v1/applications", params={"page_size": 500}).status_code == 422


def test_analyst_sees_submitted_applications_and_reruns_the_rules(
    applicant: TestClient, analyst: TestClient, db_session: Session
) -> None:
    draft_id = create(applicant)
    submitted_id = create(applicant)
    applicant.patch(f"/api/v1/applications/{submitted_id}", json=fields(db_session), headers=CLIENT)
    applicant.post(
        f"/api/v1/applications/{submitted_id}/submit",
        json={"consent_accepted": True},
        headers=CLIENT,
    )

    listed = analyst.get("/api/v1/applications", params={"status": "in_review"}).json()
    assert [item["id"] for item in listed["items"]] == [submitted_id]
    assert analyst.get(f"/api/v1/applications/{draft_id}").status_code == 404
    rerun = analyst.post(f"/api/v1/applications/{submitted_id}/rule-evaluation", headers=CLIENT)
    assert rerun.status_code == 201
    assert rerun.json()["overall"] == "eligible"
    forbidden = applicant.post(
        f"/api/v1/applications/{submitted_id}/rule-evaluation", headers=CLIENT
    )
    assert forbidden.status_code == 403


def test_analyst_cannot_create_applications(analyst: TestClient) -> None:
    assert analyst.post("/api/v1/applications", headers=CLIENT).status_code == 403


def test_applications_need_a_session(client: TestClient) -> None:
    assert client.get("/api/v1/applications").status_code == 401


def test_stale_version_returns_a_localized_conflict(applicant: TestClient) -> None:
    application_id = create(applicant)
    url = f"/api/v1/applications/{application_id}"
    applicant.patch(url, json={"version": 1, "title": "Первая вкладка"}, headers=CLIENT)

    response = applicant.patch(
        url,
        json={"version": 1, "title": "Вторая вкладка"},
        headers={**CLIENT, "Accept-Language": "en"},
    )

    assert response.status_code == 409
    error = response.json()["error"]
    assert error["code"] == "application.version_conflict"
    assert error["message"].startswith("The application was changed in another window")
    assert applicant.get(url).json()["title"] == "Первая вкладка"


def test_moving_forward_with_an_empty_step_is_refused(applicant: TestClient) -> None:
    application_id = create(applicant)

    response = applicant.patch(
        f"/api/v1/applications/{application_id}",
        json={"version": 1, "current_step": "finance"},
        headers=CLIENT,
    )

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "application.incomplete"
    assert "title" in {detail["field"] for detail in response.json()["error"]["details"]}

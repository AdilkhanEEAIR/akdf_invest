from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from tests.api.application_helpers import attach_documents, create, fields
from tests.api.auth_helpers import CLIENT
from tests.api.document_helpers import upload, xlsx_bytes
from tests.api.test_text_extraction import run_jobs


def test_applicant_fills_and_submits_an_application(
    app: FastAPI, applicant: TestClient, db_session: Session
) -> None:
    application_id = create(applicant)
    patched = applicant.patch(
        f"/api/v1/applications/{application_id}", json=fields(db_session), headers=CLIENT
    )
    assert patched.status_code == 200
    assert patched.json()["version"] == 2
    attach_documents(applicant, application_id)

    submitted = applicant.post(
        f"/api/v1/applications/{application_id}/submit",
        json={"consent_accepted": True},
        headers=CLIENT,
    )

    body = submitted.json()
    assert submitted.status_code == 200
    assert body["status"] == "submitted"
    assert body["number"].startswith("APP-")
    assert body["decision_due_at"] is not None
    run_jobs(app)
    assert applicant.get(f"/api/v1/applications/{application_id}").json()["status"] == ("in_review")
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
    app: FastAPI, applicant: TestClient, analyst: TestClient, db_session: Session
) -> None:
    draft_id = create(applicant)
    submitted_id = create(applicant)
    applicant.patch(f"/api/v1/applications/{submitted_id}", json=fields(db_session), headers=CLIENT)
    attach_documents(applicant, submitted_id)
    applicant.post(
        f"/api/v1/applications/{submitted_id}/submit",
        json={"consent_accepted": True},
        headers=CLIENT,
    )
    run_jobs(app)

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


def test_submission_needs_the_required_documents(
    applicant: TestClient, db_session: Session
) -> None:
    application_id = create(applicant)
    applicant.patch(
        f"/api/v1/applications/{application_id}", json=fields(db_session), headers=CLIENT
    )
    upload(
        applicant, application_id, kind="financial_model", filename="m.xlsx", content=xlsx_bytes()
    )

    response = applicant.post(
        f"/api/v1/applications/{application_id}/submit",
        json={"consent_accepted": True},
        headers=CLIENT,
    )

    assert response.status_code == 422
    fields_missing = [detail["field"] for detail in response.json()["error"]["details"]]
    assert fields_missing == ["documents.business_plan"]


def test_leaving_the_documents_step_checks_the_files(
    applicant: TestClient, db_session: Session
) -> None:
    application_id = create(applicant)
    url = f"/api/v1/applications/{application_id}"
    applicant.patch(url, json=fields(db_session), headers=CLIENT)
    version = applicant.get(url).json()["version"]

    refused = applicant.patch(
        url, json={"version": version, "current_step": "review"}, headers=CLIENT
    )
    attach_documents(applicant, application_id)
    allowed = applicant.patch(
        url, json={"version": version, "current_step": "review"}, headers=CLIENT
    )

    assert refused.status_code == 422
    assert {detail["field"] for detail in refused.json()["error"]["details"]} == {
        "documents.business_plan",
        "documents.financial_model",
    }
    assert allowed.json()["current_step"] == "review"


def test_fund_conditions_name_the_required_documents(client: TestClient) -> None:
    conditions = client.get("/api/v1/fund/conditions").json()

    assert conditions["required_document_kinds"] == ["business_plan", "financial_model"]

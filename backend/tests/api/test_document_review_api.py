from typing import Any

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from tests.api.application_helpers import submitted
from tests.api.auth_helpers import CLIENT
from tests.api.document_helpers import upload

NOTE = "В модели нет расчёта на 2029 год"


def items(client: TestClient, application_id: str) -> dict[str, dict[str, Any]]:
    response = client.get(f"/api/v1/applications/{application_id}/document-items")
    assert response.status_code == 200
    return {item["requirement"]["code"]: item for item in response.json()["items"]}


def accept(client: TestClient, item: dict[str, Any], document_id: str | None = None) -> Any:
    return client.post(
        f"/api/v1/document-items/{item['id']}/accept",
        json={"document_id": document_id or item["versions"][0]["id"]},
        headers=CLIENT,
    )


def give_back(client: TestClient, application_id: str, entries: list[dict[str, str]]) -> Any:
    return client.post(
        f"/api/v1/applications/{application_id}/document-items/return",
        json={"items": entries, "message": "Жду до пятницы"},
        headers=CLIENT,
    )


def test_only_the_analyst_accepts_a_document(
    applicant: TestClient, analyst: TestClient, db_session: Session
) -> None:
    application_id = submitted(applicant, db_session)
    plan = items(analyst, application_id)["business_plan"]

    assert accept(applicant, plan).status_code == 403
    accepted = accept(analyst, plan)

    assert accepted.status_code == 200
    assert accepted.json()["status"] == "accepted"
    assert items(applicant, application_id)["business_plan"]["status"] == "accepted"
    ready = analyst.get(f"/api/v1/applications/{application_id}/document-items").json()["ready"]
    assert ready == {"accepted": 1, "required": 5}


def test_an_outdated_version_is_not_accepted(
    applicant: TestClient, analyst: TestClient, db_session: Session
) -> None:
    application_id = submitted(applicant, db_session)
    model = items(analyst, application_id)["financial_model"]
    give_back(analyst, application_id, [{"id": model["id"], "note": NOTE}])
    upload(applicant, application_id, kind="financial_model", filename="model.pdf")
    request_id = applicant.get(f"/api/v1/applications/{application_id}/info-requests").json()[
        "items"
    ][0]["id"]
    applicant.post(
        f"/api/v1/applications/{application_id}/info-requests/{request_id}/respond",
        json={"response_message": "Новая версия загружена"},
        headers=CLIENT,
    )

    stale = accept(analyst, model, model["versions"][0]["id"])
    fresh = items(analyst, application_id)["financial_model"]

    assert stale.status_code == 409
    assert stale.json()["error"]["code"] == "document.version_outdated"
    assert fresh["status"] == "received"
    assert [version["version_no"] for version in fresh["versions"]] == [2, 1]
    assert accept(analyst, fresh).status_code == 200


def test_returned_items_share_one_request_and_hide_the_analyst(
    applicant: TestClient, analyst: TestClient, db_session: Session
) -> None:
    application_id = submitted(applicant, db_session)
    checklist = items(analyst, application_id)

    empty = give_back(
        analyst, application_id, [{"id": checklist["business_plan"]["id"], "note": ""}]
    )
    returned = give_back(
        analyst,
        application_id,
        [
            {"id": checklist["business_plan"]["id"], "note": "Нет раздела о рынке"},
            {"id": checklist["financial_model"]["id"], "note": NOTE},
        ],
    )
    second = give_back(
        analyst, application_id, [{"id": checklist["charter"]["id"], "note": "Нужен устав"}]
    )

    assert empty.status_code == 422
    assert returned.status_code == 200
    assert len({item["info_request_id"] for item in returned.json()["items"]}) == 1
    assert second.status_code == 409
    requests = applicant.get(f"/api/v1/applications/{application_id}/info-requests").json()
    assert len(requests["items"]) == 1
    assert "Финансовая модель: " + NOTE in requests["items"][0]["message"]
    own = items(applicant, application_id)["financial_model"]
    assert own["status"] == "returned"
    assert own["note"] == NOTE
    assert "reviewed_by_id" not in own
    assert "Сотрудник" not in str(own)

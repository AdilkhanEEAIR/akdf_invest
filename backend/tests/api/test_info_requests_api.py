from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from tests.api.application_helpers import submitted
from tests.api.auth_helpers import CLIENT


def ask(analyst: TestClient, application_id: str, message: str = "Уточните срок поставки") -> str:
    response = analyst.post(
        f"/api/v1/applications/{application_id}/info-requests",
        json={"message": message, "due_at": "2027-01-10T00:00:00Z"},
        headers=CLIENT,
    )
    assert response.status_code == 201
    request_id: str = response.json()["id"]
    return request_id


def notification_types(client: TestClient) -> list[str]:
    return [item["type"] for item in client.get("/api/v1/notifications").json()["items"]]


def test_request_and_answer_move_the_application_back_and_forth(
    applicant: TestClient, analyst: TestClient, db_session: Session
) -> None:
    application_id = submitted(applicant, db_session)
    request_id = ask(analyst, application_id)

    card = applicant.get(f"/api/v1/applications/{application_id}").json()
    assert card["status"] == "info_requested"
    assert card["assigned_analyst_id"] is not None
    assert "application.info_requested" in notification_types(applicant)

    answer = applicant.post(
        f"/api/v1/applications/{application_id}/info-requests/{request_id}/respond",
        json={"response_message": "Поставка в марте"},
        headers=CLIENT,
    )

    assert answer.status_code == 200
    assert answer.json()["status"] == "answered"
    assert applicant.get(f"/api/v1/applications/{application_id}").json()["status"] == "in_review"
    assert "application.info_answered" in notification_types(analyst)
    items = analyst.get(f"/api/v1/applications/{application_id}/info-requests").json()["items"]
    assert [item["response_message"] for item in items] == ["Поставка в марте"]


def test_only_one_request_is_open_at_a_time(
    applicant: TestClient, analyst: TestClient, db_session: Session
) -> None:
    application_id = submitted(applicant, db_session)
    ask(analyst, application_id)

    second = analyst.post(
        f"/api/v1/applications/{application_id}/info-requests",
        json={"message": "Ещё вопрос"},
        headers=CLIENT,
    )

    assert second.status_code == 409
    assert second.json()["error"]["code"] == "application.invalid_transition"


def test_analyst_cancels_a_request(
    applicant: TestClient, analyst: TestClient, db_session: Session
) -> None:
    application_id = submitted(applicant, db_session)
    request_id = ask(analyst, application_id)
    url = f"/api/v1/applications/{application_id}/info-requests/{request_id}"

    cancelled = analyst.post(f"{url}/cancel", headers=CLIENT)
    again = analyst.post(f"{url}/cancel", headers=CLIENT)

    assert cancelled.json()["status"] == "cancelled"
    assert again.status_code == 409
    assert "application.info_request_cancelled" in notification_types(applicant)
    assert applicant.get(f"/api/v1/applications/{application_id}").json()["status"] == "in_review"


def test_roles_are_checked(applicant: TestClient, analyst: TestClient, db_session: Session) -> None:
    application_id = submitted(applicant, db_session)

    by_applicant = applicant.post(
        f"/api/v1/applications/{application_id}/info-requests",
        json={"message": "Сам себе вопрос"},
        headers=CLIENT,
    )
    request_id = ask(analyst, application_id)
    by_analyst = analyst.post(
        f"/api/v1/applications/{application_id}/info-requests/{request_id}/respond",
        json={"response_message": "Ответ за заявителя"},
        headers=CLIENT,
    )
    empty = applicant.post(
        f"/api/v1/applications/{application_id}/info-requests/{request_id}/respond",
        json={"response_message": "   "},
        headers=CLIENT,
    )

    assert by_applicant.status_code == 403
    assert by_analyst.status_code == 403
    assert empty.status_code == 422


def test_withdrawal_cancels_the_open_request_and_tells_the_analyst(
    applicant: TestClient, analyst: TestClient, db_session: Session
) -> None:
    application_id = submitted(applicant, db_session)
    ask(analyst, application_id)

    applicant.post(f"/api/v1/applications/{application_id}/withdraw", json={}, headers=CLIENT)

    items = applicant.get(f"/api/v1/applications/{application_id}/info-requests").json()["items"]
    assert [item["status"] for item in items] == ["cancelled"]
    assert "application.withdrawn" in notification_types(analyst)


def test_notifications_are_counted_and_marked_read(
    applicant: TestClient, analyst: TestClient, db_session: Session
) -> None:
    application_id = submitted(applicant, db_session)

    page = analyst.get("/api/v1/notifications").json()
    assert page["unread_total"] == 2
    assert {item["type"] for item in page["items"]} == {
        "application.submitted",
        "application.ready_for_review",
    }
    assert page["items"][0]["params"]["number"].startswith("APP-")
    assert page["items"][0]["application_id"] == application_id

    first = page["items"][0]["id"]
    assert analyst.post(f"/api/v1/notifications/{first}/read", headers=CLIENT).status_code == 204
    assert analyst.get("/api/v1/notifications").json()["unread_total"] == 1
    foreign = applicant.post(f"/api/v1/notifications/{first}/read", headers=CLIENT)
    assert foreign.status_code == 404
    assert analyst.post("/api/v1/notifications/read-all", headers=CLIENT).status_code == 204
    unread = analyst.get("/api/v1/notifications", params={"unread_only": True}).json()
    assert unread["unread_total"] == 0
    assert unread["items"] == []

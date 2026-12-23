from typing import Any

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from tests.api.application_helpers import submitted
from tests.api.auth_helpers import CLIENT
from tests.api.document_helpers import accept_all

SUMMARY = "Проект окупается за шесть лет, команда опытная, рынок сбыта подтверждён договорами."
APPROVAL = {
    "outcome": "approved",
    "rationale": "Проект соответствует стратегии фонда и условиям профиля.",
    "approved_amount": 400_000,
    "approved_share_percent": 40.0,
}


def url(application_id: str, path: str = "") -> str:
    return f"/api/v1/applications/{application_id}{path}"


def conclude(analyst: TestClient, application_id: str, **overrides: Any) -> Any:
    body = {"recommendation": "approve", "summary": SUMMARY} | overrides
    return analyst.put(url(application_id, "/conclusion"), json=body, headers=CLIENT)


def to_last_review_stage(analyst: TestClient, application_id: str) -> None:
    for _ in range(10):
        version = analyst.get(url(application_id), headers=CLIENT).json()["version"]
        moved = analyst.post(
            url(application_id, "/stages/advance"), json={"version": version}, headers=CLIENT
        )
        if moved.status_code != 200:
            return


def to_committee(analyst: TestClient, application_id: str) -> Any:
    to_last_review_stage(analyst, application_id)
    accept_all(analyst, application_id)
    return analyst.post(url(application_id, "/send-to-committee"), headers=CLIENT)


def notification_types(client: TestClient) -> set[str]:
    return {item["type"] for item in client.get("/api/v1/notifications").json()["items"]}


def test_full_review_ends_with_an_approval(
    applicant: TestClient, analyst: TestClient, board: TestClient, db_session: Session
) -> None:
    application_id = submitted(applicant, db_session)

    assigned = analyst.post(url(application_id, "/assign"), headers=CLIENT)
    comment = analyst.post(
        url(application_id, "/comments"), json={"body": "Проверить договоры"}, headers=CLIENT
    )
    assert assigned.json()["assigned_analyst_id"] is not None
    assert comment.json()["author_name"] == "Сотрудник analyst"
    assert conclude(analyst, application_id).status_code == 200
    assert to_committee(analyst, application_id).json()["status"] == "committee"
    assert "application.sent_to_committee" in notification_types(board)
    assert conclude(analyst, application_id).status_code == 409

    decision = board.post(url(application_id, "/decision"), json=APPROVAL, headers=CLIENT)

    assert decision.status_code == 201
    assert applicant.get(url(application_id)).json()["status"] == "approved"
    assert (
        applicant.get(url(application_id, "/decision"))
        .json()["rationale"]
        .startswith("Проект соответствует")
    )
    assert "application.approved" in notification_types(applicant)
    again = board.post(url(application_id, "/decision"), json=APPROVAL, headers=CLIENT)
    assert again.status_code == 409


def test_missing_conclusion_is_empty_not_an_error(
    applicant: TestClient, analyst: TestClient, db_session: Session
) -> None:
    application_id = submitted(applicant, db_session)

    response = analyst.get(url(application_id, "/conclusion"))

    assert response.status_code == 200
    assert response.json() is None


def test_committee_needs_a_conclusion_and_no_open_request(
    applicant: TestClient, analyst: TestClient, db_session: Session
) -> None:
    application_id = submitted(applicant, db_session)
    analyst.post(url(application_id, "/info-requests"), json={"message": "Вопрос"}, headers=CLIENT)

    without_conclusion = to_committee(analyst, application_id)

    assert without_conclusion.status_code == 409
    request_id = analyst.get(url(application_id, "/info-requests")).json()["items"][0]["id"]
    analyst.post(url(application_id, f"/info-requests/{request_id}/cancel"), headers=CLIENT)
    missing = to_committee(analyst, application_id)
    assert missing.status_code == 422
    assert [detail["field"] for detail in missing.json()["error"]["details"]] == ["conclusion"]


def test_conditional_approval_needs_conditions(
    applicant: TestClient, analyst: TestClient, db_session: Session
) -> None:
    application_id = submitted(applicant, db_session)

    response = conclude(analyst, application_id, recommendation="approve_with_conditions")

    assert response.status_code == 422


def test_decision_rules(
    applicant: TestClient, analyst: TestClient, board: TestClient, db_session: Session
) -> None:
    application_id = submitted(applicant, db_session)
    conclude(analyst, application_id)
    to_committee(analyst, application_id)

    too_big = board.post(
        url(application_id, "/decision"),
        json=APPROVAL | {"approved_share_percent": 55.0},
        headers=CLIENT,
    )
    short = board.post(
        url(application_id, "/decision"),
        json={"outcome": "rejected", "rationale": "Нет"},
        headers=CLIENT,
    )
    by_analyst = analyst.post(url(application_id, "/decision"), json=APPROVAL, headers=CLIENT)
    rejected = board.post(
        url(application_id, "/decision"),
        json={"outcome": "rejected", "rationale": "Рынок сбыта не подтверждён документами."},
        headers=CLIENT,
    )

    assert [detail["field"] for detail in too_big.json()["error"]["details"]] == ["approved_terms"]
    assert [detail["field"] for detail in short.json()["error"]["details"]] == ["rationale"]
    assert by_analyst.status_code == 403
    assert rejected.json()["approved_amount"] is None
    assert applicant.get(url(application_id)).json()["status"] == "rejected"


def test_roles_see_only_what_they_should(
    applicant: TestClient, analyst: TestClient, board: TestClient, db_session: Session
) -> None:
    application_id = submitted(applicant, db_session)
    analyst.post(url(application_id, "/comments"), json={"body": "Внутреннее"}, headers=CLIENT)

    assert applicant.get(url(application_id, "/comments")).status_code == 403
    assert applicant.get(url(application_id, "/conclusion")).status_code == 403
    assert board.get(url(application_id)).status_code == 404
    assert board.get(url(application_id, "/comments")).status_code == 404
    assert analyst.get(url(application_id, "/decision")).status_code == 404
    assert applicant.post(url(application_id, "/assign"), headers=CLIENT).status_code == 403

    conclude(analyst, application_id)
    to_committee(analyst, application_id)

    comments = board.get(url(application_id, "/comments")).json()["items"]
    assert [item["body"] for item in comments] == ["Внутреннее"]
    assert board.get(url(application_id, "/conclusion")).json()["recommendation"] == "approve"

from datetime import timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import clock
from app.core.workdays import local_date
from app.modules.applications.models import ExpertOpinion
from app.modules.audit.models import AuditLog
from app.modules.rules.models import FundProfile
from tests.api.application_helpers import submitted
from tests.api.auth_helpers import CLIENT
from tests.api.conftest import StaffLogin
from tests.api.document_helpers import accept_all
from tests.api.test_review_api import conclude, to_committee, url

BODY = "Право собственности на землю подтверждено, обременений нет."


@pytest.fixture
def expert(staff_login: StaffLogin) -> TestClient:
    return staff_login("expert", "expert@example.test")


def user_id(client: TestClient) -> str:
    return str(client.get("/api/v1/auth/me").json()["user"]["id"])


def day(offset: int) -> str:
    return (local_date(clock.utc_now(), 6) + timedelta(days=offset)).isoformat()


def ask(analyst: TestClient, application_id: str, expert: TestClient, **changes: Any) -> Any:
    body = {"expertise": "legal", "assigned_to_id": user_id(expert), "due_on": day(5)} | changes
    return analyst.post(url(application_id, "/expert-opinions"), json=body, headers=CLIENT)


def answer(expert: TestClient, opinion_id: str, verdict: str = "positive") -> Any:
    return expert.post(
        f"/api/v1/expert-opinions/{opinion_id}/submit",
        json={"verdict": verdict, "body": BODY},
        headers=CLIENT,
    )


def opinions(client: TestClient, application_id: str) -> Any:
    return client.get(url(application_id, "/expert-opinions"))


def require(session: Session, *kinds: str) -> None:
    profile = session.scalars(select(FundProfile).where(FundProfile.is_active.is_(True))).one()
    profile.config = profile.config | {"required_expertise": list(kinds)}
    session.commit()


def test_an_expert_sees_only_what_they_were_asked_about(
    applicant: TestClient, analyst: TestClient, expert: TestClient, db_session: Session
) -> None:
    application_id = submitted(applicant, db_session)
    assert expert.get(url(application_id)).status_code == 404

    asked = ask(analyst, application_id, expert, question="Проверьте право на землю").json()

    assert expert.get(url(application_id)).status_code == 200
    company = expert.get(url(application_id)).json()["company_snapshot"]
    assert "legal_name" in company
    assert {"founders", "managers", "accounts"}.isdisjoint(company)
    assert analyst.get(url(application_id)).json()["company_snapshot"]["managers"]
    assert expert.get(url(application_id, "/document-items")).status_code == 200
    assert expert.get(url(application_id, "/rule-evaluation")).status_code == 200
    closed = (
        "expert-opinions",
        "conclusion",
        "comments",
        "ai-analysis",
        "risk-score",
        "stages",
        "voting",
        "history",
        "info-requests",
        "decision",
        "contacts",
        "related",
    )
    for path in closed:
        assert expert.get(url(application_id, f"/{path}")).status_code == 403, path
    listed = expert.get("/api/v1/applications").json()["items"]
    assert [item["id"] for item in listed] == [application_id]
    own = expert.get("/api/v1/expert-opinions").json()["items"]
    assert [(item["id"], item["question"], item["can_submit"]) for item in own] == [
        (asked["id"], "Проверьте право на землю", True)
    ]
    kinds = [item["type"] for item in expert.get("/api/v1/notifications").json()["items"]]
    assert kinds == ["expert.requested"]


def test_an_answer_is_final_and_reaches_the_analyst(
    applicant: TestClient,
    analyst: TestClient,
    expert: TestClient,
    staff_login: StaffLogin,
    db_session: Session,
) -> None:
    application_id = submitted(applicant, db_session)
    opinion = ask(analyst, application_id, expert).json()
    stranger = staff_login("expert", "other@example.test")
    assert answer(stranger, opinion["id"]).status_code == 404
    short = expert.post(
        f"/api/v1/expert-opinions/{opinion['id']}/submit",
        json={"verdict": "positive", "body": "Коротко"},
        headers=CLIENT,
    )
    assert short.status_code == 422

    saved = answer(expert, opinion["id"], "with_remarks")

    assert saved.json()["status"] == "submitted"
    assert saved.json()["can_submit"] is False
    assert answer(expert, opinion["id"]).json()["error"]["code"] == "expert.not_open"
    cancel = analyst.delete(f"/api/v1/expert-opinions/{opinion['id']}", headers=CLIENT)
    assert cancel.json()["error"]["code"] == "expert.not_open"
    kinds = [item["type"] for item in analyst.get("/api/v1/notifications").json()["items"]]
    assert kinds.count("expert.submitted") == 1
    db_session.expire_all()
    details = [
        row.details
        for row in db_session.scalars(select(AuditLog))
        if row.action.startswith("expert_opinion.")
    ]
    assert BODY not in str(details)
    assert details[-1]["verdict"] == "with_remarks"


def test_requests_are_checked_and_one_open_request_per_kind_is_allowed(
    applicant: TestClient, analyst: TestClient, expert: TestClient, db_session: Session
) -> None:
    application_id = submitted(applicant, db_session)
    assert ask(analyst, application_id, expert, due_on=day(-1)).status_code == 422
    assert ask(analyst, application_id, expert, expertise="risk").status_code == 422
    assert ask(analyst, application_id, expert, assigned_to_id=user_id(analyst)).status_code == 422
    assert ask(applicant, application_id, expert).status_code == 403

    first = ask(analyst, application_id, expert).json()
    assert ask(analyst, application_id, expert).status_code == 409
    gone = analyst.delete(f"/api/v1/expert-opinions/{first['id']}", headers=CLIENT)
    assert gone.status_code == 204
    assert expert.get(url(application_id)).status_code == 404
    second = ask(analyst, application_id, expert).json()
    answer(expert, second["id"])
    assert ask(analyst, application_id, expert).status_code == 201


def test_the_committee_waits_for_required_and_requested_opinions(
    applicant: TestClient, analyst: TestClient, expert: TestClient, db_session: Session
) -> None:
    application_id = submitted(applicant, db_session)
    accept_all(analyst, application_id)
    conclude(analyst, application_id)
    require(db_session, "legal")

    refused = to_committee(analyst, application_id)
    details = refused.json()["error"]["details"]
    assert [(item["field"], item["code"]) for item in details] == [("expertise.legal", "missing")]

    opinion = ask(analyst, application_id, expert).json()
    details = to_committee(analyst, application_id).json()["error"]["details"]
    assert [(item["field"], item["code"]) for item in details] == [("expertise.legal", "waiting")]
    assert opinions(analyst, application_id).json()["ready"] is False

    answer(expert, opinion["id"], "negative")
    listed = opinions(analyst, application_id).json()
    assert (listed["required"], listed["ready"]) == (["legal"], True)
    assert to_committee(analyst, application_id).status_code == 200


def test_the_board_reads_negative_opinions_first(
    applicant: TestClient,
    analyst: TestClient,
    board: TestClient,
    expert: TestClient,
    db_session: Session,
) -> None:
    application_id = submitted(applicant, db_session)
    accept_all(analyst, application_id)
    conclude(analyst, application_id)
    for verdict in ("positive", "negative", "with_remarks"):
        answer(expert, ask(analyst, application_id, expert).json()["id"], verdict)
    assert opinions(board, application_id).status_code == 404
    assert opinions(applicant, application_id).status_code == 403
    to_committee(analyst, application_id)

    items = opinions(board, application_id).json()["items"]

    assert [item["verdict"] for item in items] == ["negative", "with_remarks", "positive"]


def test_a_late_answer_is_accepted_but_not_after_the_decision(
    applicant: TestClient, analyst: TestClient, expert: TestClient, db_session: Session
) -> None:
    application_id = submitted(applicant, db_session)
    opinion = ask(analyst, application_id, expert).json()
    row = db_session.scalars(select(ExpertOpinion)).one()
    row.due_on = local_date(clock.utc_now(), 6) - timedelta(days=2)
    db_session.commit()
    own = expert.get("/api/v1/expert-opinions").json()["items"][0]
    assert (own["is_overdue"], own["can_submit"]) == (True, True)

    applicant.post(url(application_id, "/withdraw"), json={}, headers=CLIENT)

    assert expert.get("/api/v1/expert-opinions").json()["items"][0]["can_submit"] is False
    assert answer(expert, opinion["id"]).json()["error"]["code"] == "expert.not_open"


def test_experts_are_listed_for_analysts_only(analyst: TestClient, expert: TestClient) -> None:
    items = analyst.get("/api/v1/experts").json()["items"]

    assert [(item["full_name"], item["expertise"]) for item in items] == [
        ("Сотрудник expert", "legal")
    ]
    assert expert.get("/api/v1/experts").status_code == 403

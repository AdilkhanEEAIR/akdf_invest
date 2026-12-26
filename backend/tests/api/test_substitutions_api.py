from datetime import timedelta
from typing import Any
from uuid import UUID

import pytest
from fastapi.testclient import TestClient
from httpx2 import Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import clock
from app.modules.audit.public import AuditLog
from app.modules.contracts.models import ContractStatus
from app.modules.users.models import Notification, NotificationType, User
from app.modules.users.public import notify, substitutes_of
from tests.api.application_helpers import submitted
from tests.api.auth_helpers import CLIENT
from tests.api.conftest import StaffLogin
from tests.api.test_assignments_api import act, day, give, listed, user_id
from tests.api.test_contracts_api import made
from tests.api.test_obligations_api import project

__all__ = ["project"]

BASE = "/api/v1/users/me/substitutions"


@pytest.fixture
def colleague(staff_login: StaffLogin, db_session: Session) -> TestClient:
    client = staff_login("analyst", "second@example.test")
    person = db_session.scalars(select(User).where(User.email == "second@example.test")).one()
    person.full_name = "Нурлан Осмонов"
    db_session.commit()
    return client


def replace(
    client: TestClient, session: Session, email: str, first: int = 0, last: int = 3
) -> Response:
    body = {
        "substitute_id": user_id(session, email),
        "starts_on": day(first),
        "ends_on": day(last),
    }
    return client.post(BASE, json=body, headers=CLIENT)


def code(response: Response) -> tuple[str, str]:
    detail = response.json()["error"]["details"][0]
    return detail["field"], detail["code"]


def received(session: Session, email: str) -> list[dict[str, Any]]:
    query = (
        select(Notification)
        .join(User, User.id == Notification.user_id)
        .where(User.email == email, Notification.type != NotificationType.SUBSTITUTION_SET)
    )
    return [row.params for row in session.scalars(query)]


def test_a_person_sets_and_ends_their_own_substitution(
    analyst: TestClient, colleague: TestClient, db_session: Session
) -> None:
    set_up = replace(analyst, db_session, "second@example.test")
    assert set_up.status_code == 201
    assert (set_up.json()["state"], set_up.json()["substitute_name"]) == (
        "active",
        "Нурлан Осмонов",
    )
    assert [row["full_name"] for row in colleague.get(BASE).json()["replacing"]] == [
        "Сотрудник analyst"
    ]
    assert colleague.get("/api/v1/notifications").json()["items"][0]["type"] == "substitution.set"

    ended = analyst.post(f"{BASE}/{set_up.json()['id']}/cancel", headers=CLIENT)
    assert ended.json()["state"] == "cancelled"
    assert colleague.get(BASE).json()["replacing"] == []
    again = analyst.post(f"{BASE}/{set_up.json()['id']}/cancel", headers=CLIENT)
    assert again.status_code == 409
    actions = db_session.scalars(
        select(AuditLog.action).where(AuditLog.action.startswith("substitution."))
    ).all()
    assert list(actions) == ["substitution.created", "substitution.cancelled"]


def test_only_a_colleague_with_the_same_role_can_replace(
    analyst: TestClient, board: TestClient, expert: TestClient, db_session: Session
) -> None:
    for email in ("board@example.test", "expert@example.test", "analyst@example.test"):
        assert code(replace(analyst, db_session, email)) == ("substitute_id", "invalid")
    assert board.get(BASE).json()["people"] == []
    assert expert.get(BASE).status_code == 403


@pytest.mark.parametrize(
    ("first", "last", "expected"),
    [
        (-1, 3, ("starts_on", "in_past")),
        (3, 1, ("ends_on", "before_start")),
        (0, 90, ("ends_on", "too_long")),
    ],
)
def test_wrong_dates_are_refused(
    analyst: TestClient,
    colleague: TestClient,
    db_session: Session,
    first: int,
    last: int,
    expected: tuple[str, str],
) -> None:
    assert colleague
    assert code(replace(analyst, db_session, "second@example.test", first, last)) == expected


def test_periods_do_not_cross_and_do_not_form_chains(
    analyst: TestClient,
    colleague: TestClient,
    staff_login: StaffLogin,
    db_session: Session,
) -> None:
    third = staff_login("analyst", "third@example.test")
    assert replace(analyst, db_session, "second@example.test", 2, 5).status_code == 201

    crossing = replace(analyst, db_session, "third@example.test", 5, 6)
    assert code(crossing) == ("starts_on", "overlap")
    assert code(replace(colleague, db_session, "third@example.test", 4, 8)) == ("starts_on", "busy")
    assert code(replace(third, db_session, "analyst@example.test", 3, 3)) == (
        "substitute_id",
        "busy",
    )
    assert replace(analyst, db_session, "third@example.test", 6, 7).status_code == 201


def test_notifications_are_copied_except_the_call_to_vote(
    analyst: TestClient, colleague: TestClient, db_session: Session
) -> None:
    assert colleague
    replace(analyst, db_session, "second@example.test")
    owner = UUID(user_id(db_session, "analyst@example.test"))

    notify(db_session, [owner], NotificationType.READY_FOR_REVIEW, None, {"number": "1"})
    notify(db_session, [owner], NotificationType.SENT_TO_COMMITTEE, None, {"number": "2"})

    assert received(db_session, "analyst@example.test") == [{"number": "1"}, {"number": "2"}]
    assert received(db_session, "second@example.test") == [
        {"number": "1", "instead_of": "Сотрудник analyst"}
    ]


def test_the_substitute_sees_the_tasks_until_the_last_day(
    applicant: TestClient,
    analyst: TestClient,
    colleague: TestClient,
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    application = submitted(applicant, db_session)
    analyst.post(f"/api/v1/applications/{application}/assign", headers=CLIENT)
    before = analyst.get("/api/v1/tasks").json()["items"]
    assert len(before) == 1
    assert colleague.get("/api/v1/tasks").json()["items"] == []

    replace(analyst, db_session, "second@example.test")
    shared = colleague.get("/api/v1/tasks").json()["items"]
    assert [row["instead_of"] for row in shared] == ["Сотрудник analyst"]
    assert analyst.get("/api/v1/tasks").json()["items"][0]["instead_of"] is None

    colleague.put(
        f"/api/v1/applications/{application}/conclusion",
        json={
            "summary": "Проект окупается за четыре года, сбыт подтверждён договорами",
            "strengths": "Есть договоры",
            "risks": "Один поставщик",
            "conditions": None,
            "recommendation": "approve",
        },
        headers=CLIENT,
    )
    saved = db_session.scalars(select(AuditLog).where(AuditLog.action == "conclusion.saved")).one()
    assert saved.details["instead_of"] == user_id(db_session, "analyst@example.test")

    later = clock.utc_now() + timedelta(days=4)
    monkeypatch.setattr("app.modules.users.replacing.clock.utc_now", lambda: later)
    db_session.expire_all()
    absent = UUID(user_id(db_session, "analyst@example.test"))
    assert substitutes_of(db_session, [absent]) == {}


def test_the_substitute_finishes_an_assignment_but_does_not_judge(
    board: TestClient, analyst: TestClient, colleague: TestClient, db_session: Session
) -> None:
    owner = user_id(db_session, "analyst@example.test")
    work = give(board, owner).json()["id"]
    assert colleague.get(f"/api/v1/assignments/{work}").status_code == 404

    replace(analyst, db_session, "second@example.test")
    people = board.get("/api/v1/assignments/people").json()["items"]
    absent = next(person for person in people if person["id"] == owner)
    assert absent["substitute_name"] == "Нурлан Осмонов"
    assert listed(colleague)["items"][0]["instead_of"] == "Сотрудник analyst"

    done = act(colleague, work, "finish", report="Сделано").json()
    assert (done["status"], done["done_by_name"]) == ("done", "Нурлан Осмонов")
    assert act(colleague, work, "accept").status_code == 403
    log = db_session.scalars(select(AuditLog).where(AuditLog.action == "assignment.done")).one()
    assert log.details["instead_of"] == owner


def test_the_substitute_agrees_a_contract_in_their_own_name(
    analyst: TestClient,
    board: TestClient,
    staff_login: StaffLogin,
    project: str,
    db_session: Session,
) -> None:
    deputy = staff_login("board", "deputy@example.test")
    contract = made(db_session, project, ContractStatus.DRAFT)
    chief = user_id(db_session, "board@example.test")
    analyst.post(
        f"/api/v1/contracts/{contract}/send", json={"approver_ids": [chief]}, headers=CLIENT
    )
    answer = f"/api/v1/contracts/{contract}/decide"
    body = {"decision": "approved"}
    assert deputy.post(answer, json=body, headers=CLIENT).status_code == 409

    replace(board, db_session, "deputy@example.test")
    waiting = deputy.get("/api/v1/contracts/to-approve").json()["items"]
    assert [item["can_decide"] for item in waiting] == [True]
    agreed = deputy.post(answer, json=body, headers=CLIENT).json()

    assert agreed["status"] == "approved"
    assert agreed["approvals"][0]["approver_id"] == chief
    assert agreed["approvals"][0]["decided_by_name"] == "Сотрудник board"
    log = db_session.scalars(select(AuditLog).where(AuditLog.action == "contract.approved")).one()
    assert (str(log.actor_id), log.details["instead_of"]) == (
        user_id(db_session, "deputy@example.test"),
        chief,
    )


def test_the_administrator_sets_a_substitute_for_others(
    analyst: TestClient, colleague: TestClient, admin: TestClient, db_session: Session
) -> None:
    owner = user_id(db_session, "analyst@example.test")
    base = f"/api/v1/admin/users/{owner}/substitutions"
    body = {
        "substitute_id": user_id(db_session, "second@example.test"),
        "starts_on": day(0),
        "ends_on": day(1),
    }

    assert colleague.post(base, json=body, headers=CLIENT).status_code == 403
    created = admin.post(base, json=body, headers=CLIENT).json()
    assert analyst.get(BASE).json()["items"][0]["id"] == created["id"]
    foreign = colleague.post(f"{BASE}/{created['id']}/cancel", headers=CLIENT)
    assert foreign.status_code == 404
    ended = admin.post(f"{base}/{created['id']}/cancel", headers=CLIENT)
    assert ended.json()["state"] == "cancelled"


def test_applicants_have_no_substitutes(applicant: TestClient) -> None:
    assert applicant.get(BASE).status_code == 403

from typing import Any

import pytest
from fastapi.testclient import TestClient
from httpx2 import Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import clock
from app.core.workdays import local_date
from app.modules.audit.public import AuditLog
from app.modules.users.models import Notification, User
from tests.api.auth_helpers import CLIENT
from tests.api.conftest import StaffLogin
from tests.api.document_helpers import PDF_BYTES
from tests.api.test_assignments_api import user_id
from tests.api.test_letters_api import BASE, act, listed, write
from tests.api.test_substitutions_api import replace


@pytest.fixture
def chain(
    analyst: TestClient, admin: TestClient, board: TestClient, db_session: Session
) -> list[str]:
    assert [analyst, admin, board]
    return [user_id(db_session, f"{role}@example.test") for role in ("admin", "board")]


@pytest.fixture
def letter(analyst: TestClient, chain: list[str]) -> str:
    assert chain
    made: str = write(analyst, "outgoing", body="Уважаемые коллеги!").json()["id"]
    return made


def send(client: TestClient, letter: str, approvers: list[str]) -> Response:
    return act(client, letter, "send", approver_ids=approvers)


def kinds(session: Session, email: str) -> list[str]:
    query = (
        select(Notification.type)
        .join(User, User.id == Notification.user_id)
        .where(User.email == email, Notification.type.startswith("letter."))
        .order_by(Notification.created_at)
    )
    return list(session.scalars(query))


def test_a_letter_is_agreed_in_order_and_numbered_when_sent(
    analyst: TestClient,
    admin: TestClient,
    board: TestClient,
    chain: list[str],
    letter: str,
    db_session: Session,
) -> None:
    assert act(analyst, letter, "mark-sent").status_code == 409
    assert send(analyst, letter, chain).json()["status"] == "on_approval"
    assert (admin.get(BASE).json()["waiting"], board.get(BASE).json()["waiting"]) == (1, 0)

    early = act(board, letter, "decide", decision="approved")
    assert early.json()["error"]["code"] == "letter.not_your_turn"
    first = act(admin, letter, "decide", decision="approved").json()
    assert (first["status"], first["can_decide"]) == ("on_approval", False)
    assert [item["id"] for item in listed(board, waiting=True)] == [letter]
    agreed = act(board, letter, "decide", decision="approved", note="Хорошо").json()
    assert (agreed["status"], agreed["number"]) == ("approved", None)

    assert [item["id"] for item in listed(analyst, waiting=True)] == [letter]
    sent = act(analyst, letter, "mark-sent").json()
    year = local_date(clock.utc_now(), 6).year
    assert (sent["status"], sent["number"]) == ("sent", f"OUT-{year}-0001")
    changed = analyst.patch(f"{BASE}/{letter}", json={"subject": "Новая тема"}, headers=CLIENT)
    assert changed.status_code == 409
    assert kinds(db_session, "admin@example.test") == ["letter.approval_requested"]
    assert kinds(db_session, "analyst@example.test") == ["letter.approved"]


def test_an_edit_starts_the_approval_again(
    analyst: TestClient, admin: TestClient, chain: list[str], letter: str
) -> None:
    send(analyst, letter, chain)
    act(admin, letter, "decide", decision="approved")

    same = analyst.patch(f"{BASE}/{letter}", json={"body": "Уважаемые коллеги!"}, headers=CLIENT)
    assert same.json()["status"] == "on_approval"
    edited = analyst.patch(f"{BASE}/{letter}", json={"body": "Другой текст"}, headers=CLIENT).json()

    assert (edited["status"], edited["revision"], edited["approvals"]) == ("draft", 2, [])
    assert [row["decision"] for row in edited["past_approvals"]] == ["approved", "pending"]
    assert act(admin, letter, "decide", decision="approved").status_code == 409
    again = send(analyst, letter, chain[1:]).json()
    assert (again["revision"], len(again["approvals"])) == (2, 1)

    path = f"{BASE}/{letter}/file"
    attached = analyst.post(path, files={"file": ("a.pdf", PDF_BYTES)}, headers=CLIENT).json()
    assert (attached["status"], attached["revision"]) == ("draft", 3)


def test_a_returned_letter_goes_through_the_whole_chain_again(
    analyst: TestClient, admin: TestClient, chain: list[str], letter: str, db_session: Session
) -> None:
    send(analyst, letter, chain)
    assert act(admin, letter, "decide", decision="returned").status_code == 422
    returned = act(admin, letter, "decide", decision="returned", note="Нет даты").json()

    assert (returned["status"], returned["approvals"][0]["note"]) == ("draft", "Нет даты")
    assert kinds(db_session, "analyst@example.test") == ["letter.returned"]
    again = send(analyst, letter, chain).json()
    assert (again["revision"], [row["decision"] for row in again["approvals"]]) == (
        2,
        ["pending", "pending"],
    )


def test_wrong_approvers_and_empty_letters_are_refused(
    analyst: TestClient, expert: TestClient, chain: list[str], letter: str, db_session: Session
) -> None:
    assert expert
    for email in ("analyst@example.test", "expert@example.test"):
        assert send(analyst, letter, [user_id(db_session, email)]).status_code == 422
    assert send(analyst, letter, []).status_code == 422
    empty: str = write(analyst, "outgoing").json()["id"]
    assert send(analyst, empty, chain).json()["error"]["details"][0]["field"] == "body"
    incoming: str = write(analyst).json()["id"]
    assert send(analyst, incoming, chain).status_code == 409
    assert act(analyst, incoming, "cancel").status_code == 409
    assert act(analyst, letter, "cancel").json()["status"] == "cancelled"


def test_a_substitute_answers_for_an_absent_approver(
    analyst: TestClient,
    board: TestClient,
    staff_login: StaffLogin,
    chain: list[str],
    letter: str,
    db_session: Session,
) -> None:
    deputy = staff_login("board", "deputy@example.test")
    send(analyst, letter, chain[1:])
    body: dict[str, Any] = {"decision": "approved"}
    assert act(deputy, letter, "decide", **body).status_code == 409

    replace(board, db_session, "deputy@example.test")
    assert [item["id"] for item in listed(deputy, waiting=True)] == [letter]
    assert act(deputy, letter, "decide", **body).json()["status"] == "approved"
    log = db_session.scalars(select(AuditLog).where(AuditLog.action == "letter.approved")).one()
    assert log.details["instead_of"] == chain[1]

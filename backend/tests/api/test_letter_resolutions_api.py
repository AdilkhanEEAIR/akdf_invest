from datetime import date
from typing import Any

import pytest
from fastapi.testclient import TestClient
from httpx2 import Response
from sqlalchemy import update
from sqlalchemy.orm import Session

from app.modules.assignments.public import Assignment
from tests.api.application_helpers import submitted
from tests.api.auth_helpers import CLIENT
from tests.api.test_assignments_api import act as work_act
from tests.api.test_assignments_api import day, user_id
from tests.api.test_assignments_api import listed as work_listed
from tests.api.test_letters_api import BASE, act, listed, write


@pytest.fixture
def people(
    analyst: TestClient, admin: TestClient, board: TestClient, db_session: Session
) -> list[str]:
    assert analyst
    assert admin
    assert board
    return [user_id(db_session, f"{role}@example.test") for role in ("analyst", "admin")]


def resolve(client: TestClient, letter: str, executors: list[str], **changes: Any) -> Response:
    body = {"text": "Подготовить ответ", "due_on": day(3), "executor_ids": executors, **changes}
    return client.post(f"{BASE}/{letter}/resolutions", json=body, headers=CLIENT)


def status(client: TestClient, letter: str) -> str:
    found: str = client.get(f"{BASE}/{letter}").json()["status"]
    return found


def test_a_resolution_becomes_work_for_every_executor(
    analyst: TestClient, admin: TestClient, board: TestClient, people: list[str]
) -> None:
    letter = write(analyst).json()
    assert board.get(f"{BASE}/{letter['id']}").json()["can_resolve"] is True

    done = resolve(board, letter["id"], people).json()

    assert (done["status"], done["due_on"]) == ("in_work", day(3))
    assert len(done["resolutions"][0]["executors"]) == 2
    task = work_listed(admin)["items"][0]
    assert task["text"].startswith("Подготовить ответ")
    assert letter["number"] in task["text"]
    assert board.get(BASE).json()["waiting"] == 0


def test_the_letter_is_done_when_all_work_is_accepted(
    analyst: TestClient, admin: TestClient, board: TestClient, people: list[str]
) -> None:
    letter = write(analyst).json()["id"]
    executors = resolve(board, letter, people).json()["resolutions"][0]["executors"]
    first, second = (item["assignment_id"] for item in executors)
    clients = {people[0]: analyst, people[1]: admin}
    for client in clients.values():
        own = work_listed(client)["items"][0]["id"]
        work_act(client, own, "finish", report="Готово")

    work_act(board, first, "accept")
    assert status(board, letter) == "in_work"
    work_act(board, second, "accept")
    assert status(board, letter) == "done"

    assert resolve(board, letter, people[:1]).json()["status"] == "in_work"


def test_cancelled_work_returns_the_letter_to_the_queue(
    analyst: TestClient, board: TestClient, people: list[str]
) -> None:
    letter = write(analyst).json()["id"]
    executors = resolve(board, letter, people[:1]).json()["resolutions"][0]["executors"]

    work_act(board, executors[0]["assignment_id"], "cancel")

    assert status(board, letter) == "registered"
    assert board.get(BASE).json()["waiting"] == 1


def test_only_the_board_resolves_open_incoming_letters(
    analyst: TestClient, board: TestClient, people: list[str], db_session: Session
) -> None:
    letter = write(analyst).json()["id"]
    assert resolve(analyst, letter, people[1:]).status_code == 403
    assert resolve(board, letter, []).status_code == 422
    assert resolve(board, letter, [people[0], people[0]]).status_code == 422
    myself = user_id(db_session, "board@example.test")
    assert resolve(board, letter, [people[0], myself]).status_code == 422
    assert status(board, letter) == "registered"
    assert work_listed(analyst)["items"] == []

    act(analyst, letter, "file-away", note="Реклама")
    assert resolve(board, letter, people[:1]).json()["error"]["code"] == "letter.closed"
    draft = write(analyst, "outgoing").json()["id"]
    assert resolve(board, draft, people[:1]).status_code == 409


def test_late_work_makes_the_letter_overdue(
    analyst: TestClient,
    board: TestClient,
    people: list[str],
    db_session: Session,
) -> None:
    late = write(analyst).json()["id"]
    write(analyst)
    resolve(board, late, people[:1], due_on=day(0))
    assert listed(analyst, overdue=True) == []

    db_session.execute(update(Assignment).values(due_on=date.fromisoformat(day(-1))))
    db_session.commit()
    found = listed(analyst, overdue=True)

    assert [(item["id"], item["is_overdue"]) for item in found] == [(late, True)]


def test_the_application_goes_only_to_executors_who_see_it(
    applicant: TestClient,
    analyst: TestClient,
    board: TestClient,
    people: list[str],
    db_session: Session,
) -> None:
    application = submitted(applicant, db_session)
    letter = write(analyst, application_id=application).json()["id"]

    assert resolve(board, letter, people).status_code == 200
    assert work_listed(analyst)["items"][0]["application"] is None

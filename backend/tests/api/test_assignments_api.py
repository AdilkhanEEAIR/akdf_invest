from datetime import timedelta
from typing import Any
from uuid import UUID, uuid4

import pytest
from fastapi.testclient import TestClient
from httpx2 import Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import clock
from app.core.workdays import local_date
from app.modules.assignments.models import Assignment
from app.modules.assignments.service import warn_authors
from app.modules.audit.public import AuditLog
from app.modules.users.models import Notification, User
from tests.api.application_helpers import submitted
from tests.api.auth_helpers import CLIENT
from tests.api.conftest import StaffLogin

BASE = "/api/v1/assignments"


def user_id(session: Session, email: str) -> str:
    return str(session.scalars(select(User.id).where(User.email == email)).one())


def day(shift: int) -> str:
    return (local_date(clock.utc_now(), 6) + timedelta(days=shift)).isoformat()


@pytest.fixture
def assignee(analyst: TestClient, db_session: Session) -> str:
    assert analyst
    return user_id(db_session, "analyst@example.test")


def give(client: TestClient, assignee: str, **changes: Any) -> Response:
    body = {"assignee_id": assignee, "text": "Проверить аренду земли", "due_on": day(3), **changes}
    return client.post(BASE, json=body, headers=CLIENT)


def act(client: TestClient, assignment_id: str, action: str, **body: Any) -> Response:
    return client.post(f"{BASE}/{assignment_id}/{action}", json=body, headers=CLIENT)


def listed(client: TestClient, box: str = "mine", state: str = "active") -> dict[str, Any]:
    response = client.get(BASE, params={"box": box, "state": state})
    assert response.status_code == 200
    page: dict[str, Any] = response.json()
    return page


def notices(session: Session, email: str) -> list[str]:
    query = (
        select(Notification.type)
        .join(User, User.id == Notification.user_id)
        .where(User.email == email, Notification.type.startswith("assignment."))
        .order_by(Notification.created_at)
    )
    return list(session.scalars(query))


def test_work_goes_from_the_author_to_the_assignee_and_back(
    board: TestClient, analyst: TestClient, assignee: str, db_session: Session
) -> None:
    created = give(board, assignee)
    assert created.status_code == 201
    work = created.json()["id"]

    mine = listed(analyst)
    assert mine["waiting"] == 1
    assert mine["items"][0]["author_name"] == "Сотрудник board"
    assert (mine["items"][0]["can_finish"], mine["items"][0]["can_judge"]) == (True, False)

    assert act(analyst, work, "finish", report="Договор до 2040 года").json()["status"] == "done"
    assert (listed(analyst)["waiting"], listed(board, "given")["waiting"]) == (0, 1)

    returned = act(board, work, "return", note="Приложите выписку").json()
    assert (returned["status"], returned["note"]) == ("returned", "Приложите выписку")
    act(analyst, work, "finish")
    accepted = act(board, work, "accept").json()
    assert (accepted["status"], accepted["can_cancel"]) == ("accepted", False)

    assert listed(board, "given")["items"] == []
    assert [item["id"] for item in listed(analyst, state="closed")["items"]] == [work]
    assert notices(db_session, "analyst@example.test") == [
        "assignment.given",
        "assignment.returned",
        "assignment.accepted",
    ]
    assert notices(db_session, "board@example.test") == ["assignment.done", "assignment.done"]
    actions = db_session.scalars(
        select(AuditLog.action).where(AuditLog.entity_type == "assignment")
    ).all()
    assert len(actions) == 5


def test_nobody_else_sees_an_assignment(
    board: TestClient, assignee: str, staff_login: StaffLogin, admin: TestClient
) -> None:
    work = give(board, assignee).json()["id"]
    other = staff_login("analyst", "other@example.test")

    for client in (other, admin):
        assert client.get(f"{BASE}/{work}").status_code == 404
        assert act(client, work, "finish").status_code == 404
        assert listed(client)["items"] == []


def test_each_side_has_its_own_actions(
    board: TestClient, analyst: TestClient, assignee: str
) -> None:
    work = give(board, assignee).json()["id"]

    assert act(board, work, "finish").status_code == 403
    assert act(analyst, work, "cancel").status_code == 403
    early = act(board, work, "accept")
    assert (early.status_code, early.json()["error"]["code"]) == (409, "assignment.not_active")
    act(analyst, work, "finish")
    assert act(analyst, work, "accept").status_code == 403
    assert act(board, work, "return").status_code == 422
    assert act(board, work, "cancel", note="Не нужно").json()["status"] == "cancelled"
    assert act(analyst, work, "finish").status_code == 409


@pytest.mark.parametrize(
    ("changes", "field", "code"),
    [
        ({"due_on": day(-1)}, "due_on", "in_past"),
        ({"assignee_id": str(uuid4())}, "assignee_id", "invalid"),
        ({"application_id": str(uuid4())}, "application_id", "invalid"),
    ],
)
def test_wrong_fields_are_refused(
    board: TestClient, assignee: str, changes: dict[str, str], field: str, code: str
) -> None:
    response = give(board, assignee, **changes)

    assert response.status_code == 422
    assert [(item["field"], item["code"]) for item in response.json()["error"]["details"]] == [
        (field, code)
    ]


def test_nobody_gives_work_to_themselves_or_to_an_expert(
    board: TestClient, expert: TestClient, db_session: Session
) -> None:
    for email in ("board@example.test", "expert@example.test"):
        assert give(board, user_id(db_session, email)).status_code == 422
    assert expert.get(BASE).status_code == 403


def test_applicants_have_no_assignments(applicant: TestClient) -> None:
    assert applicant.get(BASE).status_code == 403
    assert applicant.get(f"{BASE}/people").status_code == 403


def test_an_application_is_linked_only_for_those_who_see_it(
    applicant: TestClient,
    analyst: TestClient,
    board: TestClient,
    staff_login: StaffLogin,
    db_session: Session,
) -> None:
    application = submitted(applicant, db_session)
    colleague = staff_login("analyst", "second@example.test")
    second = user_id(db_session, "second@example.test")

    linked = give(analyst, second, application_id=application).json()
    assert linked["application"]["id"] == application
    assert listed(colleague)["items"][0]["application"]["number"] == "APP-000001"

    chief = user_id(db_session, "board@example.test")
    refused = give(analyst, chief, application_id=application)
    assert refused.json()["error"]["details"][0]["code"] == "no_access"
    assert give(board, second, application_id=application).status_code == 422


def test_people_are_staff_without_me(board: TestClient, assignee: str, expert: TestClient) -> None:
    assert expert
    people = board.get(f"{BASE}/people").json()["items"]

    assert [person["id"] for person in people] == [assignee]


def test_the_author_is_warned_once_after_two_working_days(
    board: TestClient, assignee: str, db_session: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    work = give(board, assignee, due_on=day(0)).json()["id"]
    now = clock.utc_now()

    monkeypatch.setattr(clock, "utc_now", lambda: now + timedelta(days=1))
    assert warn_authors(db_session) == {"warned": 0}
    monkeypatch.setattr(clock, "utc_now", lambda: now + timedelta(days=7))
    assert [warn_authors(db_session) for _ in range(2)] == [{"warned": 1}, {"warned": 0}]

    assert notices(db_session, "board@example.test") == ["assignment.overdue"]
    row = db_session.get(Assignment, UUID(work))
    assert row is not None
    assert row.overdue_at is not None

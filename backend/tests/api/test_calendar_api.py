import re
from datetime import date, timedelta
from typing import Any
from uuid import UUID

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import clock
from app.core.workdays import local_date
from app.modules.applications.models import Application
from app.modules.portfolio.models import PortfolioProject
from app.modules.users.models import User
from tests.api.application_helpers import submitted
from tests.api.auth_helpers import CLIENT
from tests.api.conftest import StaffLogin
from tests.api.test_contacts_api import STEP, finish, log
from tests.api.test_info_requests_api import ask
from tests.api.test_portfolio_creation import approved
from tests.api.test_review_api import conclude, to_committee, url
from tests.api.test_tasks_api import set_due

TITLE = "Переработка плодов"


def today() -> date:
    return local_date(clock.utc_now(), 6)


def events(client: TestClient, **params: object) -> list[dict[str, Any]]:
    period = {"from": today() - timedelta(days=30), "to": today() + timedelta(days=30)}
    query = {key: str(value) for key, value in (period | params).items()}
    response = client.get("/api/v1/calendar", params=query)
    assert response.status_code == 200
    items: list[dict[str, Any]] = response.json()["items"]
    return items


def kinds(client: TestClient, **params: object) -> list[str]:
    return [event["kind"] for event in events(client, **params)]


def subscribe(client: TestClient, locale: str = "ru") -> str:
    response = client.post("/api/v1/calendar/subscription", json={"locale": locale}, headers=CLIENT)
    assert response.status_code == 201
    token: str = response.json()["token"]
    return token


def feed(app: FastAPI, token: str) -> Any:
    return TestClient(app).get("/api/v1/calendar.ics", params={"token": token})


@pytest.fixture
def taken(applicant: TestClient, analyst: TestClient, db_session: Session) -> str:
    application_id = submitted(applicant, db_session)
    analyst.post(url(application_id, "/assign"), headers=CLIENT)
    set_due(db_session, application_id, clock.utc_now() + timedelta(days=3))
    db_session.expire_all()
    application = db_session.get_one(Application, UUID(application_id))
    application.decision_due_at = clock.utc_now() + timedelta(days=20)
    db_session.commit()
    return application_id


def test_stage_step_and_decision_stand_on_their_days(
    analyst: TestClient, taken: str, db_session: Session
) -> None:
    contact = log(
        analyst, taken, next_step=STEP, next_step_due=(today() + timedelta(days=5)).isoformat()
    ).json()

    found = events(analyst)

    assert [event["kind"] for event in found] == ["stage", "contact", "decision"]
    assert [event["day"] for event in found] == [
        (today() + timedelta(days=days)).isoformat() for days in (3, 5, 20)
    ]
    assert found[1]["text"] == STEP
    assert {event["application_id"] for event in found} == {taken}
    assert "source_id" not in found[0]
    set_due(db_session, taken, clock.utc_now() - timedelta(days=2))
    finish(analyst, contact["id"])
    late = events(analyst)
    assert [(event["kind"], event["is_overdue"]) for event in late] == [
        ("stage", True),
        ("decision", False),
    ]


def test_a_question_pauses_the_stage_and_shows_the_answer_date(
    analyst: TestClient, taken: str
) -> None:
    ask(analyst, taken)

    found = kinds(analyst, **{"from": date(2027, 1, 1), "to": date(2027, 1, 31)})
    around = kinds(analyst)

    assert "answer" in found
    assert "stage" not in found + around


def test_an_analyst_can_leave_only_own_applications(
    taken: str, analyst: TestClient, staff_login: StaffLogin
) -> None:
    colleague = staff_login("analyst", "second@example.test")

    assert len(events(analyst, mine=True)) == 2
    assert {event["application_id"] for event in events(colleague)} == {taken}
    assert events(colleague, mine=True) == []


def test_the_board_sees_the_committee_and_planned_exits(
    applicant: TestClient, analyst: TestClient, board: TestClient, db_session: Session
) -> None:
    approved(applicant, analyst, board, db_session)
    in_review = submitted(applicant, db_session)
    at_committee = submitted(applicant, db_session)
    conclude(analyst, at_committee)
    to_committee(analyst, at_committee)
    log(analyst, at_committee, next_step=STEP, next_step_due=today().isoformat())
    project = db_session.scalars(select(PortfolioProject)).one()
    project.planned_exit_date = today() + timedelta(days=10)
    db_session.commit()

    found = events(board)

    assert in_review not in {event["application_id"] for event in found}
    assert at_committee in {event["application_id"] for event in found}
    assert "contact" not in {event["kind"] for event in found}
    exits = [event for event in found if event["kind"] == "exit"]
    assert [event["project_id"] for event in exits] == [str(project.id)]


def test_the_feed_names_only_the_kind_and_the_number(
    app: FastAPI, analyst: TestClient, taken: str
) -> None:
    log(analyst, taken, next_step=STEP, next_step_due=today().isoformat())

    response = feed(app, subscribe(analyst))

    assert response.status_code == 200
    assert response.headers["content-type"] == "text/calendar; charset=utf-8"
    text = response.content.decode()
    assert text.startswith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n")
    assert text.endswith("END:VCALENDAR\r\n")
    assert text.count("BEGIN:VEVENT") == text.count("END:VEVENT") == 3
    assert "SUMMARY:Срок этапа · APP-000001" in text
    assert f"DTSTART;VALUE=DATE:{today():%Y%m%d}" in text
    assert TITLE not in text
    assert STEP not in text
    assert "Ала-Тоо" not in text
    assert all(len(line.encode()) <= 75 for line in text.split("\r\n"))
    moved = feed(app, subscribe(analyst, "en")).text
    assert "SUMMARY:Stage due · APP-000001" in moved
    assert re.findall(r"UID:.*", moved) == re.findall(r"UID:.*", text)


def test_a_new_link_or_a_block_stops_the_old_one(
    app: FastAPI, analyst: TestClient, db_session: Session
) -> None:
    first = subscribe(analyst)
    second = subscribe(analyst)

    assert feed(app, first).status_code == 404
    assert feed(app, second).status_code == 200
    assert analyst.get("/api/v1/calendar/subscription").json()["active"] is True
    user = db_session.scalars(select(User).where(User.email == "analyst@example.test")).one()
    user.is_active = False
    db_session.commit()
    assert feed(app, second).status_code == 404
    user.is_active = True
    db_session.commit()

    assert analyst.delete("/api/v1/calendar/subscription", headers=CLIENT).status_code == 204
    assert feed(app, second).status_code == 404
    assert analyst.get("/api/v1/calendar/subscription").json() == {
        "active": False,
        "created_at": None,
    }


def test_the_calendar_needs_a_role_and_a_short_period(
    applicant: TestClient, analyst: TestClient, staff_login: StaffLogin
) -> None:
    admin = staff_login("admin", "admin@example.test")
    params = {"from": "2026-12-01", "to": "2026-12-31"}

    codes = [
        client.get("/api/v1/calendar", params=params).status_code for client in (applicant, admin)
    ]
    long = analyst.get("/api/v1/calendar", params={"from": "2026-12-01", "to": "2027-12-31"})
    backwards = analyst.get("/api/v1/calendar", params={"from": "2026-12-31", "to": "2026-12-01"})

    distant = analyst.get("/api/v1/calendar", params={"from": "9999-12-01", "to": "9999-12-31"})

    assert codes == [403, 403]
    assert [answer.status_code for answer in (long, backwards, distant)] == [422, 422, 422]

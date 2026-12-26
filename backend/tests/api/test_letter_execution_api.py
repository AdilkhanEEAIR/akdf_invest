from datetime import date
from uuid import UUID

from fastapi.testclient import TestClient
from sqlalchemy import update
from sqlalchemy.orm import Session

from app.modules.assignments.public import Assignment
from tests.api.test_assignments_api import act as work_act
from tests.api.test_assignments_api import day, user_id
from tests.api.test_letter_resolutions_api import resolve
from tests.api.test_letters_api import BASE, act, listed, write

REPORT = f"{BASE}/execution"


def test_the_report_adds_up_and_matches_the_register(
    analyst: TestClient,
    admin: TestClient,
    board: TestClient,
    db_session: Session,
) -> None:
    assert admin
    people = [user_id(db_session, f"{name}@example.test") for name in ("analyst", "admin")]
    letters = [write(analyst).json()["id"] for _ in range(5)]
    act(analyst, letters[0], "file-away", note="Реклама")
    works = [
        resolve(board, letter, people[:1]).json()["resolutions"][0]["executors"][0]["assignment_id"]
        for letter in letters[1:4]
    ]
    for work in works[:2]:
        work_act(analyst, work, "finish", report="Готово")
    past = date.fromisoformat(day(-1))
    for work in works[1:]:
        db_session.execute(
            update(Assignment).where(Assignment.id.in_([UUID(work)])).values(due_on=past)
        )
    db_session.commit()
    for work in works[:2]:
        work_act(board, work, "accept")

    report = board.get(REPORT).json()

    assert (report["received"], report["filed"], report["unresolved"]) == (5, 1, 1)
    assert (report["done_on_time"], report["done_late"], report["in_work"]) == (1, 1, 1)
    assert report["overdue"] == len(listed(board, overdue=True)) == 1
    assert [
        (row["total"], row["on_time"], row["late"], row["overdue"]) for row in report["people"]
    ] == [(3, 1, 1, 1)]


def test_the_period_limits_the_letters_but_not_the_overdue_ones(
    analyst: TestClient, applicant: TestClient, board: TestClient, db_session: Session
) -> None:
    letter = write(analyst).json()["id"]
    resolve(board, letter, [user_id(db_session, "analyst@example.test")])
    db_session.execute(update(Assignment).values(due_on=date.fromisoformat(day(-1))))
    db_session.commit()

    before = board.get(REPORT, params={"date_from": "2020-01-01", "date_to": "2020-12-31"}).json()

    assert (before["received"], before["overdue"], before["people"]) == (0, 1, [])
    wrong = board.get(REPORT, params={"date_from": "2026-02-01", "date_to": "2026-01-01"})
    assert wrong.status_code == 422
    assert applicant.get(REPORT).status_code == 403

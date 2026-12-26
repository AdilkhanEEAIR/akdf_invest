from concurrent.futures import ThreadPoolExecutor
from typing import Any
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from httpx2 import Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import clock
from app.core.db import Database
from app.core.workdays import local_date
from app.modules.audit.public import AuditLog
from app.modules.correspondence.public import LetterCreate, LetterDirection, create_letter
from app.modules.users.models import Notification, User
from app.modules.users.public import UserRead
from tests.api.application_helpers import create, submitted
from tests.api.auth_helpers import CLIENT
from tests.api.document_helpers import PDF_BYTES
from tests.api.test_assignments_api import day

BASE = "/api/v1/letters"


def write(client: TestClient, direction: str = "incoming", **changes: Any) -> Response:
    body = {
        "direction": direction,
        "counterparty": "Министерство экономики",
        "subject": "О поддержке предприятий",
        **changes,
    }
    return client.post(BASE, json=body, headers=CLIENT)


def act(client: TestClient, letter: str, action: str, **body: Any) -> Response:
    return client.post(f"{BASE}/{letter}/{action}", json=body, headers=CLIENT)


def listed(client: TestClient, **params: Any) -> list[dict[str, Any]]:
    response = client.get(BASE, params=params)
    assert response.status_code == 200
    items: list[dict[str, Any]] = response.json()["items"]
    return items


def test_an_incoming_letter_gets_the_next_number_of_the_year(
    analyst: TestClient, admin: TestClient, board: TestClient, db_session: Session
) -> None:
    year = local_date(clock.utc_now(), 6).year
    first = write(analyst, their_number="12/45", their_date=day(-2)).json()
    second = write(admin).json()
    draft = write(analyst, "outgoing").json()

    assert (first["number"], second["number"]) == (f"IN-{year}-0001", f"IN-{year}-0002")
    assert (first["status"], first["registered_on"]) == ("registered", day(0))
    assert (draft["number"], draft["status"]) == (None, "draft")
    assert board.get(BASE).json()["waiting"] == 2
    kinds = db_session.scalars(select(Notification.type)).all()
    assert list(kinds) == ["letter.registered", "letter.registered"]


def test_parallel_registration_gives_no_equal_numbers(
    analyst: TestClient, migrated_database: Database, db_session: Session
) -> None:
    assert analyst
    author = UserRead.model_validate(
        db_session.scalars(select(User).where(User.email == "analyst@example.test")).one()
    )
    data = LetterCreate(direction=LetterDirection.INCOMING, counterparty="Банк", subject="О счетах")

    def register(_: int) -> str | None:
        with migrated_database.session_factory() as session:
            return create_letter(session, author, data).number

    with ThreadPoolExecutor(max_workers=8) as pool:
        numbers = list(pool.map(register, range(24)))

    year = local_date(clock.utc_now(), 6).year
    assert sorted(map(str, numbers)) == [f"IN-{year}-{index:04d}" for index in range(1, 25)]


def test_only_registrars_write_letters_and_outsiders_see_none(
    analyst: TestClient, board: TestClient, expert: TestClient, applicant: TestClient
) -> None:
    letter = write(analyst).json()["id"]

    assert write(board).status_code == 403
    for client in (expert, applicant):
        assert client.get(BASE).status_code == 403
        assert client.get(f"{BASE}/{letter}").status_code == 403
    seen = board.get(f"{BASE}/{letter}").json()
    assert (seen["can_edit"], seen["can_file"]) == (False, False)
    assert board.get(f"{BASE}/{uuid4()}").status_code == 404


def test_letters_are_found_by_number_sender_and_subject(analyst: TestClient) -> None:
    write(analyst, counterparty="Банк Развитие 100%", their_number="77-A")
    write(analyst, subject="Запрос отчёта")

    assert [item["subject"] for item in listed(analyst, q="0002")] == ["Запрос отчёта"]
    assert len(listed(analyst, q="77-A")) == 1
    assert len(listed(analyst, q="100%")) == 1
    assert listed(analyst, q="%%%") == []
    assert listed(analyst, direction="outgoing") == []
    assert len(listed(analyst, status="registered")) == 2


def test_an_application_is_shown_only_to_those_who_see_it(
    applicant: TestClient, analyst: TestClient, board: TestClient, db_session: Session
) -> None:
    application = submitted(applicant, db_session)
    letter = write(analyst, application_id=application).json()

    assert letter["application"]["number"] == "APP-000001"
    assert board.get(f"{BASE}/{letter['id']}").json()["application"] is None
    draft = create(applicant)
    assert write(analyst, application_id=draft).status_code == 422


def test_details_are_corrected_until_the_letter_is_closed(
    analyst: TestClient, db_session: Session
) -> None:
    letter = write(analyst, body="Текст").json()["id"]
    path = f"{BASE}/{letter}"

    changed = analyst.patch(path, json={"subject": "О льготах", "body": None}, headers=CLIENT)
    assert (changed.json()["subject"], changed.json()["body"]) == ("О льготах", None)
    assert analyst.patch(path, json={"subject": None}, headers=CLIENT).status_code == 422
    future = analyst.patch(path, json={"their_date": day(2)}, headers=CLIENT)
    assert future.json()["error"]["details"][0]["code"] == "in_future"
    log = db_session.scalars(select(AuditLog).where(AuditLog.action == "letter.updated")).one()
    assert log.details["fields"] == ["body", "subject"]

    assert act(analyst, letter, "file-away").status_code == 422
    filed = act(analyst, letter, "file-away", note="Рассылка, ответ не нужен").json()
    assert (filed["status"], filed["note"]) == ("filed", "Рассылка, ответ не нужен")
    closed = analyst.patch(path, json={"subject": "Другое"}, headers=CLIENT)
    assert closed.json()["error"]["code"] == "letter.closed"


def test_a_letter_keeps_one_checked_file(analyst: TestClient, board: TestClient) -> None:
    letter = write(analyst).json()["id"]
    path = f"{BASE}/{letter}/file"
    assert board.get(path).status_code == 404

    def send(client: TestClient, name: str, content: bytes) -> Response:
        return client.post(path, files={"file": (name, content)}, headers=CLIENT)

    assert send(analyst, "letter.exe", b"MZ").status_code == 415
    assert send(board, "letter.pdf", PDF_BYTES).status_code == 403
    assert send(analyst, "письмо.pdf", PDF_BYTES).json()["file_name"] == "письмо.pdf"
    assert board.get(path).content == PDF_BYTES


@pytest.mark.parametrize("field", ["counterparty", "subject"])
def test_the_sender_and_the_subject_are_required(analyst: TestClient, field: str) -> None:
    assert write(analyst, **{field: " "}).status_code == 422

from datetime import timedelta
from typing import Any

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import clock
from app.core.rate_limit import RateLimiter
from app.modules.assistant.models import SupportQuestion
from app.modules.assistant.questions import delete_old_questions
from app.modules.audit.models import AuditLog
from tests.api.auth_helpers import CLIENT, register
from tests.api.conftest import StaffLogin
from tests.api.test_assistant_api import Fixed, use

ASSISTANT = "/api/v1/assistant"
SUPPORT = "/api/v1/support/questions"
QUESTION = "Можно ли подать заявку от двух компаний?"
ANSWER = "Нет, заявку подаёт одна компания."


def ask(client: TestClient, path: str = "questions", **changes: Any) -> Any:
    body = {"question": QUESTION, "locale": "ru"} | changes
    return client.post(f"{ASSISTANT}/{path}", json=body, headers=CLIENT)


def read(client: TestClient, code: str) -> Any:
    return client.post(f"{ASSISTANT}/questions/read", json={"code": code}, headers=CLIENT)


def finish(client: TestClient, question_id: str, answer: str | None = ANSWER) -> Any:
    if answer is None:
        return client.post(f"{SUPPORT}/{question_id}/close", headers=CLIENT)
    return client.post(f"{SUPPORT}/{question_id}/answer", json={"answer": answer}, headers=CLIENT)


def test_a_guest_reads_the_answer_by_a_personal_code(
    client: TestClient, analyst: TestClient, db_session: Session
) -> None:
    created = ask(client)
    code = created.json()["code"]
    waiting = read(client, code).json()
    question = analyst.get(SUPPORT).json()["items"][0]
    answered = finish(analyst, question["id"])
    ready = read(client, code).json()

    stored = db_session.scalars(select(SupportQuestion)).one()
    assert created.status_code == 201
    assert set(created.json()) == {"code"}
    assert len(code) >= 43
    assert stored.code_hash is not None
    assert code not in stored.code_hash
    assert (waiting["question"], waiting["status"], waiting["answer"]) == (QUESTION, "new", None)
    assert "id" not in waiting
    assert (question["asked_by"], question["organization"]) == (None, None)
    assert answered.json()["handled_by"] == "Сотрудник analyst"
    assert (ready["status"], ready["answer"]) == ("answered", ANSWER)
    assert ready["handled_at"] is not None


def test_a_wrong_code_does_not_open_anything(client: TestClient) -> None:
    ask(client)

    response = read(client, "wrong-code")

    assert response.status_code == 404
    assert response.json()["error"]["code"] == "resource.not_found"


def test_an_applicant_gets_a_notification_and_sees_only_own_questions(
    client: TestClient, app: FastAPI, analyst: TestClient
) -> None:
    register(client)
    mine = ask(client, "my-questions").json()
    ask(client, "my-questions", question="Сколько времени занимает проверка?")
    with TestClient(app) as other:
        register(other, email="other@example.test", inn="01234567890124")
        others = other.get(f"{ASSISTANT}/my-questions").json()["items"]

    listed = analyst.get(SUPPORT).json()
    finish(analyst, mine["id"])
    items = client.get(f"{ASSISTANT}/my-questions").json()["items"]
    notifications = client.get("/api/v1/notifications").json()["items"]

    assert others == []
    assert [item["question"] for item in listed["items"]] == [
        QUESTION,
        "Сколько времени занимает проверка?",
    ]
    assert listed["items"][0]["asked_by"] == "Асель Токтогулова"
    assert listed["items"][0]["organization"] == "ОсОО «Ала-Тоо Агро»"
    assert [(item["status"], item["answer"]) for item in items] == [
        ("new", None),
        ("answered", ANSWER),
    ]
    assert [(item["type"], item["application_id"]) for item in notifications] == [
        ("question.answered", None)
    ]


def test_a_question_is_answered_only_once(
    client: TestClient, analyst: TestClient, staff_login: StaffLogin, db_session: Session
) -> None:
    code = ask(client).json()["code"]
    colleague = staff_login("analyst", "colleague@example.test")
    question_id = analyst.get(SUPPORT).json()["items"][0]["id"]

    first = finish(analyst, question_id)
    second = finish(colleague, question_id, "Другой ответ")
    closed = finish(colleague, question_id, None)

    assert first.status_code == 200
    assert (second.status_code, closed.status_code) == (409, 409)
    assert second.json()["error"]["code"] == "resource.conflict"
    assert read(client, code).json()["answer"] == ANSWER
    entries = db_session.scalars(
        select(AuditLog).where(AuditLog.action.startswith("question."))
    ).all()
    assert [(entry.action, entry.details) for entry in entries] == [("question.answered", {})]


def test_closing_leaves_no_answer_and_moves_the_question_to_handled(
    client: TestClient, analyst: TestClient
) -> None:
    register(client)
    question_id = ask(client, "my-questions").json()["id"]
    ask(client)

    closed = finish(analyst, question_id, None).json()
    new = analyst.get(SUPPORT).json()
    handled = analyst.get(SUPPORT, params={"handled": True}).json()

    assert (closed["status"], closed["answer"]) == ("closed", None)
    assert (new["total"], new["new_total"], len(new["items"])) == (1, 1, 1)
    assert (handled["total"], handled["new_total"]) == (1, 1)
    assert [item["id"] for item in handled["items"]] == [question_id]
    assert client.get("/api/v1/notifications").json()["items"] == []


def test_an_unknown_question_is_not_found(analyst: TestClient) -> None:
    response = finish(analyst, "00000000-0000-0000-0000-000000000000")

    assert response.status_code == 404


def test_only_analysts_work_with_questions(
    client: TestClient, board: TestClient, staff_login: StaffLogin, app: FastAPI
) -> None:
    admin = staff_login("admin", "admin@example.test")
    with TestClient(app) as guest:
        assert guest.get(SUPPORT).status_code == 401
        assert guest.get(f"{ASSISTANT}/my-questions").status_code == 401
        assert ask(guest, "my-questions").status_code == 401
    register(client)

    for user in (client, board, admin):
        assert user.get(SUPPORT).status_code == 403
        assert finish(user, "00000000-0000-0000-0000-000000000000").status_code == 403
    for user in (board, admin):
        assert ask(user, "my-questions").status_code == 403


@pytest.mark.parametrize(
    "changes",
    [{"question": "Коротко"}, {"question": "x" * 1001}, {"locale": "de"}, {"email": "a@b.test"}],
)
def test_a_wrong_question_is_refused(client: TestClient, changes: dict[str, str]) -> None:
    assert ask(client, **changes).status_code == 422


def test_answers_have_limits(client: TestClient, analyst: TestClient) -> None:
    ask(client)
    question_id = analyst.get(SUPPORT).json()["items"][0]["id"]

    assert finish(analyst, question_id, " а ").status_code == 422
    assert finish(analyst, question_id, "x" * 2001).status_code == 422


def test_five_questions_an_hour_are_allowed_from_one_address(
    client: TestClient, app: FastAPI
) -> None:
    register(client)
    app.state.rate_limiter = RateLimiter(enabled=True)

    codes = [ask(client).status_code for _ in range(3)]
    codes += [ask(client, "my-questions").status_code for _ in range(3)]

    assert codes == [201, 201, 201, 201, 201, 429]


def test_old_questions_are_deleted_ninety_days_after_the_last_event(
    client: TestClient, analyst: TestClient, db_session: Session
) -> None:
    now = clock.utc_now()
    for text in ("Давно без ответа, вопрос", "Недавно отвечен, вопрос", "Новый вопрос сегодня"):
        ask(client, question=text)
    old, answered, _ = db_session.scalars(
        select(SupportQuestion).order_by(SupportQuestion.created_at)
    ).all()
    old.created_at = answered.created_at = now - timedelta(days=91)
    db_session.commit()
    finish(analyst, str(answered.id))

    result = delete_old_questions(db_session, now)
    later = delete_old_questions(db_session, now + timedelta(days=91))

    assert (result, later) == ({"deleted": 1}, {"deleted": 2})


def test_the_cleanup_runs_every_day(app: FastAPI, client: TestClient) -> None:
    assert client.app is app
    assert "support.cleanup" in app.state.worker.daily_kinds
    assert "support.cleanup" in app.state.worker.registry.kinds()


def test_the_assistant_offers_a_person_only_within_its_topic(
    client: TestClient, app: FastAPI
) -> None:
    def chat(text: str) -> Any:
        use(app, Fixed(text))
        body = {"message": "Как связаться с сотрудником?"}
        return client.post(f"{ASSISTANT}/chat", json=body, headers=CLIENT).json()

    unknown = '"answer": "Не знаю.", "citations": [], "needs_person": true}'
    offered = chat('{"in_scope": true, ' + unknown)
    outside = chat('{"in_scope": false, ' + unknown)
    silent = chat('{"in_scope": true, "answer": "До 7 лет.", "citations": ["term"]}')

    assert offered["needs_person"] is True
    assert outside["needs_person"] is False
    assert silent["needs_person"] is False

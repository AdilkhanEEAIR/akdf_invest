from datetime import timedelta
from typing import Any
from uuid import uuid4

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import clock
from app.modules.assistant.dialogs import delete_old_dialogs
from app.modules.assistant.models import AssistantDialog
from tests.api.auth_helpers import CLIENT
from tests.api.conftest import StaffLogin
from tests.api.test_assistant_api import URL as CHAT
from tests.api.test_assistant_api import Fixed, use

URL = "/api/v1/admin/knowledge/questions"
ANSWERED = '{"in_scope": true, "answer": "До 7 лет.", "citations": ["term"]}'
UNKNOWN = '{"in_scope": true, "answer": "Не знаю.", "needs_person": true}'


@pytest.fixture
def admin(staff_login: StaffLogin) -> TestClient:
    return staff_login("admin", "admin@example.test")


def ask(client: TestClient, app: FastAPI, answer: str | None, text: str = "Какой срок?") -> Any:
    use(app, Fixed(answer))
    return client.post(CHAT, json={"message": text}, headers=CLIENT).json()


def rate(client: TestClient, dialog_id: str, rating: str) -> int:
    path = f"/api/v1/assistant/dialogs/{dialog_id}/rating"
    return client.post(path, json={"rating": rating}, headers=CLIENT).status_code


def dialogs(session: Session) -> list[AssistantDialog]:
    session.expire_all()
    return list(session.scalars(select(AssistantDialog).order_by(AssistantDialog.created_at)))


def test_the_log_keeps_outcomes_and_hides_personal_data(
    client: TestClient, app: FastAPI, db_session: Session
) -> None:
    ask(client, app, ANSWERED, "Мой телефон +996 555 000 111, почта a@example.test. Какой срок?")
    ask(client, app, UNKNOWN)
    ask(client, app, '{"in_scope": false}')
    greeting = '{"in_scope": true, "small_talk": true, "answer": "Здравствуйте!"}'
    greeted = ask(client, app, greeting, "Привет")
    ask(client, app, None)

    rows = dialogs(db_session)
    assert [row.outcome for row in rows] == ["answered", "no_answer", "off_topic", "unavailable"]
    assert rows[0].question == "Мой телефон [телефон], почта [почта]. Какой срок?"
    assert greeted["dialog_id"] is None


def test_a_rating_can_be_changed(client: TestClient, app: FastAPI, db_session: Session) -> None:
    dialog_id = ask(client, app, ANSWERED)["dialog_id"]

    codes = [rate(client, dialog_id, "up"), rate(client, dialog_id, "down")]

    assert codes == [204, 204]
    assert dialogs(db_session)[0].rating == "down"
    assert rate(client, dialog_id, "great") == 422
    assert rate(client, str(uuid4()), "up") == 404


def test_the_admin_sees_only_questions_that_need_an_article(
    client: TestClient, app: FastAPI, admin: TestClient
) -> None:
    ask(client, app, ANSWERED, "Понятный вопрос")
    ask(client, app, UNKNOWN, "Вопрос без ответа")
    disliked = ask(client, app, ANSWERED, "Ответ не помог")["dialog_id"]
    rate(client, disliked, "down")

    page = admin.get(URL).json()
    handled = admin.post(f"{URL}/{disliked}/handled", headers=CLIENT)
    again = admin.post(f"{URL}/{disliked}/handled", headers=CLIENT)
    left = admin.get(URL).json()

    assert [(item["question"], item["outcome"], item["rating"]) for item in page["items"]] == [
        ("Ответ не помог", "answered", "down"),
        ("Вопрос без ответа", "no_answer", None),
    ]
    assert (handled.status_code, again.status_code) == (204, 204)
    assert (left["total"], left["items"][0]["question"]) == (1, "Вопрос без ответа")
    assert admin.post(f"{URL}/{uuid4()}/handled", headers=CLIENT).status_code == 404


def test_other_roles_do_not_see_the_log(analyst: TestClient, client: TestClient) -> None:
    assert analyst.get(URL).status_code == 403
    assert client.get(URL).status_code == 401


def test_old_records_are_deleted_every_day(
    client: TestClient, app: FastAPI, db_session: Session
) -> None:
    ask(client, app, ANSWERED, "Старый")
    ask(client, app, ANSWERED, "Новый")
    now = clock.utc_now()
    dialogs(db_session)[0].created_at = now - timedelta(days=31)
    db_session.commit()

    assert delete_old_dialogs(db_session, now) == {"deleted": 1}
    assert [row.question for row in dialogs(db_session)] == ["Новый"]
    assert "dialog.cleanup" in app.state.worker.daily_kinds
    assert "dialog.cleanup" in app.state.worker.registry.kinds()

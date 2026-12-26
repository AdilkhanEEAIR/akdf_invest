import json
from pathlib import Path
from typing import Any
from uuid import uuid4

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from httpx2 import Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.rate_limit import RateLimiter
from app.modules.ai.models import LLMCall
from app.modules.ai.public import ChainLink, Gateway, LLMTask, ModelConfig
from tests.api.application_helpers import submitted
from tests.api.auth_helpers import CLIENT
from tests.api.test_assistant_api import Fixed

NOTES = (
    "Были Азамат Осмонов и Гульнара. Договорились, что оборудование купят после договора. "
    "Азамат пришлёт разрешение до 15 января, звонить ему по +996 555 010 203. "
    "Гульнара уточнит тариф до пятницы."
)
DEMO_NOTES = Path(__file__).resolve().parents[2] / "demo" / "meeting_notes.txt"


def answer(**changes: Any) -> str:
    return json.dumps(
        {
            "summary": "Обсудили закупку.",
            "participants": ["Осмонов Азамат, директор", "Гульнара", "Бакыт"],
            "decisions": [
                {
                    "text": "Купить оборудование после договора",
                    "quote": "договорились,  что оборудование купят после договора",
                },
                {"text": "Снизить долю фонда", "quote": "долю снизят"},
            ],
            "tasks": [
                {
                    "text": "Прислать разрешение",
                    "quote": "Азамат пришлёт разрешение до 15 января",
                    "owner": "Азамат",
                    "due_quote": "до 15 января",
                },
                {
                    "text": "Уточнить тариф",
                    "quote": "Гульнара уточнит тариф до пятницы",
                    "owner": "Бакыт",
                    "due_quote": "до пятницы",
                },
                {
                    "text": "Позвонить",
                    "quote": "звонить ему",
                    "owner": None,
                    "due_quote": "до 20 января",
                },
            ],
            **changes,
        },
        ensure_ascii=False,
    )


@pytest.fixture
def application_id(applicant: TestClient, db_session: Session) -> str:
    return submitted(applicant, db_session)


def use(app: FastAPI, text: str | None) -> Fixed:
    adapter = Fixed(text)
    link = ChainLink(adapter, ModelConfig(provider="fixed", model="fixed"))
    app.state.gateway = Gateway({LLMTask.MEETING_NOTES: [link]}, app.state.database.session_factory)
    return adapter


def send(client: TestClient, application_id: str, text: str = NOTES) -> Response:
    return client.post(
        f"/api/v1/applications/{application_id}/meeting-notes",
        json={"text": text, "happened_on": "2026-12-20"},
        headers=CLIENT,
    )


def test_dates_and_quotes_are_checked_by_the_code(
    analyst: TestClient, app: FastAPI, application_id: str
) -> None:
    adapter = use(app, answer())

    body = send(analyst, application_id).json()

    assert body["participants"] == ["Осмонов Азамат", "Гульнара"]
    assert [item["verified"] for item in body["decisions"]] == [True, False]
    assert [(item["owner"], item["due_on"], item["due_quote"]) for item in body["tasks"]] == [
        ("Азамат", "2027-01-15", "до 15 января"),
        (None, None, "до пятницы"),
        (None, None, None),
    ]
    assert "[телефон]" in adapter.requests[0].user
    assert "555" not in adapter.requests[0].user
    assert adapter.requests[0].use_cache is False


def test_the_journal_keeps_no_words_of_the_meeting(
    analyst: TestClient, app: FastAPI, application_id: str, db_session: Session
) -> None:
    use(app, answer(summary=["Секретная договорённость"]))

    response = send(analyst, application_id)

    assert response.status_code == 503
    errors = db_session.scalars(
        select(LLMCall.error_message).where(LLMCall.task == "meeting_notes")
    ).all()
    assert errors
    assert all(error and "summary" in error for error in errors)
    assert not any("Секретная" in str(error) for error in errors)


def test_the_demo_notes_have_a_prepared_answer(analyst: TestClient, application_id: str) -> None:
    body = send(analyst, application_id, DEMO_NOTES.read_text(encoding="utf-8")).json()

    assert len(body["participants"]) == 3
    assert all(item["verified"] for item in body["decisions"] + body["tasks"])
    assert [item["due_on"] for item in body["tasks"]] == ["2027-01-15", "2027-01-22", None]


def test_limits_and_access(
    analyst: TestClient, board: TestClient, applicant: TestClient, app: FastAPI, application_id: str
) -> None:
    use(app, answer())

    assert send(analyst, application_id, "коротко").status_code == 422
    assert send(analyst, application_id, "а" * 40_001).status_code == 422
    assert send(analyst, str(uuid4())).status_code == 404
    assert send(board, application_id).status_code == 403
    assert send(applicant, application_id).status_code == 403
    app.state.rate_limiter = RateLimiter(enabled=True)
    codes = [send(analyst, application_id).status_code for _ in range(11)]
    assert codes == [200] * 10 + [429]

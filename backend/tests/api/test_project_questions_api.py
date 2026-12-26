import json
from typing import Any
from uuid import UUID, uuid4

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from httpx2 import Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modules.ai.models import LLMCall
from app.modules.ai.public import ChainLink, Gateway, LLMTask, ModelConfig
from app.modules.documents.models import Document, DocumentText, TextStatus
from tests.api.application_helpers import submitted
from tests.api.auth_helpers import CLIENT
from tests.api.test_assistant_api import Fixed

PAGES = [
    "Компания шьёт школьную форму.",
    "Мощность линии составит 1 200 комплектов в сутки.\nСырьё закупают в Узбекистане.",
]


@pytest.fixture
def application_id(applicant: TestClient, db_session: Session) -> str:
    found = submitted(applicant, db_session)
    give_text(db_session, found, PAGES)
    return found


def plan(session: Session, application_id: str) -> Document:
    return session.scalars(
        select(Document).where(
            Document.application_id == UUID(application_id), Document.kind == "business_plan"
        )
    ).one()


def give_text(session: Session, application_id: str, pages: list[str]) -> None:
    document = plan(session, application_id)
    document.text_status = TextStatus.EXTRACTED
    text = DocumentText(
        document_id=document.id,
        pages=pages,
        char_count=sum(len(page) for page in pages),
        text_sha256="0" * 64,
    )
    session.merge(text)
    session.commit()


def use(app: FastAPI, *statements: dict[str, Any], text: str | None = "") -> Fixed:
    body = json.dumps({"statements": statements}, ensure_ascii=False)
    adapter = Fixed(body if text == "" else text)
    link = ChainLink(adapter, ModelConfig(provider="fixed", model="fixed"))
    app.state.gateway = Gateway(
        {LLMTask.PROJECT_QUESTION: [link]}, app.state.database.session_factory
    )
    return adapter


def ask(client: TestClient, application_id: str, question: str = "Какая мощность?") -> Response:
    return client.post(
        f"/api/v1/applications/{application_id}/project-questions",
        json={"question": question},
        headers=CLIENT,
    )


def history(client: TestClient, application_id: str) -> list[dict[str, Any]]:
    response = client.get(f"/api/v1/applications/{application_id}/project-questions")
    assert response.status_code == 200
    items: list[dict[str, Any]] = response.json()["items"]
    return items


def fact(text: str, quote: str, source: str = "p1") -> dict[str, Any]:
    return {"text": text, "source": source, "quote": quote}


def test_an_answer_shows_the_quote_and_its_page(
    app: FastAPI, analyst: TestClient, application_id: str, db_session: Session
) -> None:
    use(app, fact("Мощность 1 200 комплектов.", "линии составит  1 200 комплектов в сутки"))

    response = ask(analyst, application_id)

    assert response.status_code == 201
    answer = response.json()
    statement = answer["statements"][0]
    assert statement["text"] == "Мощность 1 200 комплектов."
    assert statement["page"] == 2
    assert statement["document_id"] == str(plan(db_session, application_id).id)
    assert statement["is_current"] is True
    assert {page["page"] for page in answer["viewed"]} == {1, 2}
    assert answer["unread"]
    assert history(analyst, application_id) == [answer]


def test_invented_quotes_are_hidden_and_changed_numbers_leave_only_the_quote(
    app: FastAPI, analyst: TestClient, application_id: str
) -> None:
    use(
        app,
        fact("Мощность 5 000 комплектов.", "Мощность линии составит 1 200 комплектов"),
        fact("Экспорт в Казахстан.", "продукцию отправляют в Казахстан"),
    )

    answer = ask(analyst, application_id).json()

    assert [(item["text"], item["quote"]) for item in answer["statements"]] == [
        (None, "Мощность линии составит 1 200 комплектов")
    ]
    assert answer["hidden"] == 1


@pytest.mark.parametrize(
    ("quote", "shown"),
    [
        ("Мощность линии ... Сырьё закупают в Узбекистане", 1),
        ("Мощность линии … закупают в Казахстане", 0),
        ("сырьё ... да", 0),
    ],
)
def test_a_quote_with_a_gap_needs_every_part_on_one_page(
    app: FastAPI, analyst: TestClient, application_id: str, quote: str, shown: int
) -> None:
    use(app, fact("Сырьё из Узбекистана.", quote))

    assert len(ask(analyst, application_id).json()["statements"]) == shown


def test_no_answer_is_saved_with_the_viewed_pages(
    app: FastAPI, board: TestClient, analyst: TestClient, application_id: str
) -> None:
    use(app)

    answer = ask(analyst, application_id, "Есть ли страховка?").json()

    assert answer["statements"] == []
    assert len(answer["viewed"]) == 2
    assert ask(board, application_id).status_code == 404


def test_only_documents_of_this_application_reach_the_model(
    app: FastAPI, analyst: TestClient, application_id: str
) -> None:
    adapter = use(app)

    ask(analyst, application_id, "Мощность? Пишите на test@example.test")

    sent = adapter.requests[0].user
    assert "1 200 комплектов" in sent
    assert "test@example.test" not in sent


def test_nothing_is_saved_when_the_ai_is_unavailable(
    app: FastAPI, analyst: TestClient, application_id: str, db_session: Session
) -> None:
    use(app, text=None)

    response = ask(analyst, application_id)

    assert (response.status_code, response.json()["error"]["code"]) == (503, "ai.unavailable")
    assert history(analyst, application_id) == []
    assert db_session.scalars(select(LLMCall)).first() is not None


def test_an_application_without_text_cannot_be_asked(
    app: FastAPI, applicant: TestClient, analyst: TestClient, db_session: Session
) -> None:
    use(app)
    found = submitted(applicant, db_session)
    document = plan(db_session, found)
    document.text_status = TextStatus.FAILED
    db_session.commit()

    listed = analyst.get(f"/api/v1/applications/{found}/project-questions").json()
    assert listed == {"items": [], "has_text": False}
    response = ask(analyst, found)

    assert (response.status_code, response.json()["error"]["code"]) == (409, "question.no_text")


def test_a_replaced_document_marks_old_answers(
    app: FastAPI, analyst: TestClient, application_id: str, db_session: Session
) -> None:
    use(app, fact("Шьёт форму.", "Компания шьёт школьную форму"))
    ask(analyst, application_id)
    old = plan(db_session, application_id)
    newer = {
        column.name: getattr(old, column.name)
        for column in Document.__table__.columns
        if column.name not in {"id", "created_at", "storage_key", "version_no"}
    }
    db_session.add(Document(**newer, id=uuid4(), storage_key="newer", version_no=2))
    db_session.commit()

    assert history(analyst, application_id)[0]["statements"][0]["is_current"] is False


@pytest.mark.parametrize("role", ["applicant", "admin", "expert"])
def test_other_roles_cannot_ask(
    role: str, request: pytest.FixtureRequest, application_id: str
) -> None:
    client: TestClient = request.getfixturevalue(role)

    assert ask(client, application_id).status_code == 403


def test_without_keys_the_answer_is_the_closest_sentence(
    analyst: TestClient, application_id: str
) -> None:
    statements = ask(analyst, application_id, "Где закупают сырьё?").json()["statements"]

    assert [item["quote"] for item in statements] == ["Сырьё закупают в Узбекистане."]


def test_a_plan_opens_in_the_browser_and_other_files_download(
    analyst: TestClient, application_id: str, db_session: Session
) -> None:
    files = db_session.scalars(
        select(Document).where(Document.application_id == UUID(application_id))
    )
    shown = {
        document.kind: analyst.get(f"/api/v1/documents/{document.id}/download?inline=true").headers[
            "content-disposition"
        ]
        for document in files
    }

    assert shown["business_plan"].startswith("inline")
    assert shown["financial_model"].startswith("attachment")

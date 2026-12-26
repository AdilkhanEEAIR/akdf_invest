from datetime import timedelta
from typing import Any

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import clock
from app.demo.articles import demo_articles
from app.modules.assistant.public import create_article
from app.modules.audit.models import AuditLog
from app.modules.users.public import UserRead
from tests.api.auth_helpers import CLIENT
from tests.api.conftest import StaffLogin
from tests.api.test_assistant_api import URL as CHAT
from tests.api.test_assistant_api import Fixed, use

URL = "/api/v1/admin/knowledge/articles"
QUESTION = "Нужно ли заверять бизнес-план у нотариуса?"


@pytest.fixture
def admin(staff_login: StaffLogin) -> TestClient:
    return staff_login("admin", "admin@example.test")


def article(**changes: object) -> dict[str, Any]:
    text = {"question": QUESTION, "answer": "Нет, достаточно PDF."}
    return {
        "texts": {"ru": text, "ky": text, "en": text},
        "source_title": "Памятка",
        "source_url": "https://example.org/guide",
        "checked_on": "2026-08-31",
        "status": "published",
        **changes,
    }


def create(admin: TestClient, **changes: object) -> dict[str, Any]:
    response = admin.post(URL, json=article(**changes), headers=CLIENT)
    assert response.status_code == 201, response.text
    body: dict[str, Any] = response.json()
    return body


def problems(response: Any) -> dict[str, str]:
    assert response.status_code == 422
    return {item["field"]: item["code"] for item in response.json()["error"]["details"]}


def test_a_published_article_reaches_the_chat_with_its_source(
    admin: TestClient, client: TestClient, app: FastAPI
) -> None:
    create(admin)
    adapter = Fixed('{"in_scope": true, "answer": "Нет.", "citations": ["share", "a1", "a7"]}')
    use(app, adapter)

    body = client.post(CHAT, json={"message": QUESTION}, headers=CLIENT).json()

    assert body["citations"] == ["share"]
    assert body["sources"] == [
        {"title": "Памятка", "url": "https://example.org/guide", "checked_on": "2026-08-31"}
    ]
    assert f"<articles>\n[a1] {QUESTION}\nНет, достаточно PDF.\n</articles>" in (
        adapter.requests[0].user
    )


def test_without_a_provider_the_chat_answers_with_the_article_text(
    admin: TestClient, client: TestClient
) -> None:
    create(admin)
    history = [{"role": "user", "content": "Здравствуйте"}]

    body = client.post(CHAT, json={"message": QUESTION, "history": history}, headers=CLIENT).json()

    assert body["answer"] == "Нет, достаточно PDF."
    assert [source["title"] for source in body["sources"]] == ["Памятка"]


def test_a_draft_never_reaches_the_chat(
    admin: TestClient, client: TestClient, app: FastAPI
) -> None:
    created = create(admin)
    draft = {**article(status="draft"), "version": created["version"]}
    assert admin.put(f"{URL}/{created['id']}", json=draft, headers=CLIENT).status_code == 200
    adapter = Fixed('{"in_scope": true, "answer": "Не знаю.", "citations": ["a1"]}')
    use(app, adapter)

    body = client.post(CHAT, json={"message": QUESTION}, headers=CLIENT).json()

    assert body["sources"] == []
    assert "<articles>" not in adapter.requests[0].user


def test_an_empty_draft_is_saved_but_not_published(admin: TestClient) -> None:
    empty = {"texts": {"ru": {"question": "Вопрос"}}}
    draft = admin.post(URL, json=empty, headers=CLIENT)
    published = admin.post(URL, json={**empty, "status": "published"}, headers=CLIENT)

    assert draft.status_code == 201
    assert draft.json()["status"] == "draft"
    assert problems(published) == {
        "texts.ru.answer": "required",
        "texts.ky.question": "required",
        "texts.ky.answer": "required",
        "texts.en.question": "required",
        "texts.en.answer": "required",
        "source_title": "required",
        "source_url": "required",
        "checked_on": "required",
    }


@pytest.mark.parametrize(
    "url",
    ["http://example.org", "javascript:alert(1)", "https://", "https://a@b.kg", "https://a b.kg"],
)
def test_only_https_links_are_sources(admin: TestClient, url: str) -> None:
    response = admin.post(URL, json=article(source_url=url), headers=CLIENT)

    assert problems(response) == {"source_url": "invalid"}


def test_dates_are_checked_and_the_review_is_planned(admin: TestClient) -> None:
    today = clock.utc_now().date()
    future = admin.post(
        URL, json=article(checked_on=str(today + timedelta(days=2))), headers=CLIENT
    )
    reversed_dates = admin.post(URL, json=article(review_due_on="2026-08-31"), headers=CLIENT)
    planned = create(admin)

    assert problems(future) == {"checked_on": "in_future"}
    assert problems(reversed_dates) == {"review_due_on": "before_check"}
    assert planned["review_due_on"] == "2027-02-28"


def test_overdue_articles_then_drafts_come_first(admin: TestClient) -> None:
    fresh = create(admin)["id"]
    draft = create(admin, status="draft")["id"]
    overdue = create(admin, checked_on="2025-01-10")["id"]

    items = admin.get(URL).json()["items"]

    assert [item["id"] for item in items] == [overdue, draft, fresh]
    assert [item["is_overdue"] for item in items] == [True, False, False]


def test_an_old_version_is_refused_and_only_drafts_are_deleted(
    admin: TestClient, db_session: Session
) -> None:
    created = create(admin)
    path = f"{URL}/{created['id']}"
    changed = admin.put(path, json={**article(), "version": 1}, headers=CLIENT)
    stale = admin.put(path, json={**article(), "version": 1}, headers=CLIENT)
    published = admin.delete(path, headers=CLIENT)
    admin.put(path, json={**article(status="draft"), "version": 2}, headers=CLIENT)
    draft = admin.delete(path, headers=CLIENT)
    missing = admin.delete(path, headers=CLIENT)

    assert (changed.status_code, changed.json()["version"]) == (200, 2)
    assert [r.status_code for r in (stale, published, draft, missing)] == [409, 409, 204, 404]
    actions = db_session.scalars(
        select(AuditLog.action)
        .where(AuditLog.entity_type == "knowledge_article")
        .order_by(AuditLog.created_at)
    ).all()
    assert sorted(actions) == [
        "knowledge.created",
        "knowledge.deleted",
        "knowledge.published",
        "knowledge.unpublished",
        "knowledge.updated",
    ]


def test_other_roles_do_not_see_the_articles(analyst: TestClient, client: TestClient) -> None:
    assert analyst.get(URL).status_code == 403
    assert client.get(URL).status_code == 401


def test_the_prepared_demo_answers_match_the_demo_articles(
    client: TestClient, admin: TestClient, db_session: Session
) -> None:
    user = UserRead.model_validate(admin.get("/api/v1/auth/me").json()["user"])
    for item in demo_articles(clock.utc_now().date()):
        create_article(db_session, user, item)

    def ask(text: str) -> dict[str, Any]:
        body: dict[str, Any] = client.post(CHAT, json={"message": text}, headers=CLIENT).json()
        return body

    about_fund = [
        ask(text)
        for text in (
            "Какую долю в проекте может взять фонд?",
            "Сколько ждать решения по заявке?",
            "Какие отрасли в приоритете?",
        )
    ]
    from_articles = [
        ask(text)
        for text in (
            QUESTION,
            "Сколько стоит подача заявки?",
            "Какие документы приложить к заявке?",
        )
    ]

    assert [body["citations"] for body in about_fund] == [["share"], ["decision"], ["sectors"]]
    assert [body["sources"][0]["title"] for body in from_articles] == [
        "Демонстрационная памятка заявителю",
        "Демонстрационная памятка заявителю",
        "Фонд: перечень документов",
    ]

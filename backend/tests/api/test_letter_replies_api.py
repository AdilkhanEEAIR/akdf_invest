import io

import pytest
from docx import Document
from fastapi.testclient import TestClient
from httpx2 import Response
from sqlalchemy.orm import Session

from tests.api.application_helpers import submitted
from tests.api.test_document_review_api import give_back, items
from tests.api.test_letters_api import BASE, act, write

INTERNAL = ("риск", "балл", "этап", "голос")


@pytest.fixture
def application(applicant: TestClient, analyst: TestClient, db_session: Session) -> str:
    assert analyst
    return submitted(applicant, db_session)


def reply(client: TestClient, letter: str, template: str) -> Response:
    return act(client, letter, "reply", template=template)


def test_a_reply_about_the_application_is_ready_to_edit(
    analyst: TestClient, application: str
) -> None:
    source = write(
        analyst, application_id=application, their_number="15-3/77", their_date="2026-01-12"
    ).json()

    made = reply(analyst, source["id"], "status")

    assert made.status_code == 201
    letter = made.json()
    assert (letter["direction"], letter["status"], letter["number"]) == ("outgoing", "draft", None)
    assert letter["counterparty"] == source["counterparty"]
    assert letter["subject"] == f"Ответ на письмо: {source['subject']}"
    assert letter["reply_to"]["id"] == source["id"]
    assert letter["application"]["id"] == application
    assert "№ 15-3/77 от 12.01.2026" in letter["body"]
    assert source["number"] in letter["body"]
    assert "Состояние заявки APP-" in letter["body"]
    assert not any(word in letter["body"].lower() for word in INTERNAL)
    again = analyst.get(f"{BASE}/{source['id']}").json()
    assert [row["id"] for row in again["replies"]] == [letter["id"]]


def test_the_documents_reply_lists_only_what_the_fund_still_waits_for(
    analyst: TestClient, application: str
) -> None:
    source = write(analyst, application_id=application).json()["id"]
    refused = reply(analyst, source, "documents")
    assert refused.json()["error"]["details"][0]["code"] == "nothing_missing"
    plan = items(analyst, application)["business_plan"]
    give_back(analyst, application, [{"id": plan["id"], "note": "Нет раздела о рынке"}])

    body = reply(analyst, source, "documents").json()["body"]

    listed = [line for line in body.splitlines() if line[:1].isdigit()]
    assert listed == [f"1. {plan['requirement']['name']}"]
    assert "Нет раздела о рынке" not in body


def test_a_template_needs_the_application_and_an_incoming_letter(
    analyst: TestClient, board: TestClient
) -> None:
    source = write(analyst).json()["id"]

    refused = reply(analyst, source, "status")
    assert refused.status_code == 422
    assert refused.json()["error"]["details"][0]["code"] == "no_application"
    assert reply(board, source, "received").status_code == 403
    received = reply(analyst, source, "received").json()
    assert "зарегистрировано" in received["body"]
    blank = reply(analyst, source, "blank").json()
    assert "зарегистрировано" not in blank["body"]
    assert reply(analyst, blank["id"], "blank").status_code == 422


def test_an_outgoing_letter_downloads_as_a_marked_sample(
    analyst: TestClient, board: TestClient
) -> None:
    source = write(analyst).json()["id"]
    letter = reply(analyst, source, "received").json()

    word = board.get(f"{BASE}/{letter['id']}/word")

    assert word.status_code == 200
    text = "\n".join(line.text for line in Document(io.BytesIO(word.content)).paragraphs)
    assert text.startswith("Образец")
    assert "без номера" in text
    assert "Мы изучим его" in text
    assert "{{" not in text
    assert board.get(f"{BASE}/{source}/word").status_code == 404

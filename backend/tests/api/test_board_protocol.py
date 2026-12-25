import io
from typing import Any

import pytest
from docx import Document
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.core import clock
from app.core.workdays import fund_zone
from tests.api.auth_helpers import CLIENT
from tests.api.test_review_api import url
from tests.api.test_text_extraction import run_jobs
from tests.api.test_voting_api import RATIONALE, at_committee, members, vote, voting

__all__ = ["at_committee", "members", "voting"]


def request(client: TestClient, application_id: str, locale: str = "ru") -> Any:
    return client.post(
        url(application_id, "/reports"),
        json={"kind": "board_protocol", "locale": locale},
        headers=CLIENT,
    )


def protocol(app: FastAPI, client: TestClient, application_id: str, locale: str = "ru") -> str:
    started = request(client, application_id, locale)
    assert started.status_code == 202
    run_jobs(app)
    download = client.get(f"/api/v1/reports/{started.json()['report_id']}/download")
    assert download.status_code == 200
    document = Document(io.BytesIO(download.content))
    cells = [cell.text for table in document.tables for row in table.rows for cell in row.cells]
    text = "\n".join([paragraph.text for paragraph in document.paragraphs] + cells)
    assert "{{" not in text
    return text


def test_the_protocol_waits_for_the_end_of_the_round(
    applicant: TestClient, analyst: TestClient, at_committee: str, members: list[TestClient]
) -> None:
    vote(members[0], at_committee, "for")

    early = request(analyst, at_committee)

    assert early.status_code == 409
    assert early.json()["error"]["code"] == "report.not_ready"
    assert request(applicant, at_committee).status_code == 403


def test_an_approval_protocol_lists_members_votes_and_terms(
    app: FastAPI, at_committee: str, members: list[TestClient]
) -> None:
    vote(members[0], at_committee, "recused", "Знаком с учредителем")
    for member in members[1:4]:
        vote(member, at_committee, "for")

    text = protocol(app, members[0], at_committee)

    assert "Инвестиции одобрены" in text
    assert RATIONALE in text
    assert "400\u00a0000" in text
    assert "Знаком с учредителем" in text
    assert text.count("Сотрудник board") >= 5
    assert "Не голосовал" in text
    assert "Не является официальным документом фонда" in text


def test_a_protocol_shows_the_time_in_bishkek(
    app: FastAPI, at_committee: str, members: list[TestClient]
) -> None:
    for member in members[:3]:
        vote(member, at_committee, "for")

    before = clock.utc_now().astimezone(fund_zone(6))
    text = protocol(app, members[0], at_committee)
    after = clock.utc_now().astimezone(fund_zone(6))

    assert any(f"{moment:%d.%m.%Y %H:%M}" in text for moment in (before, after))


@pytest.mark.parametrize(
    ("locale", "result", "reason"),
    [
        ("ky", "Инвестиция четке кагылды", "Рыноктун негиздемеси начар"),
        ("en", "The investment is rejected", "The market case is weak"),
    ],
)
def test_a_rejection_protocol_is_translated(
    app: FastAPI,
    analyst: TestClient,
    at_committee: str,
    members: list[TestClient],
    locale: str,
    result: str,
    reason: str,
) -> None:
    for member in members[:3]:
        vote(member, at_committee, "against")

    text = protocol(app, analyst, at_committee, locale)

    assert result in text
    assert reason in text


def test_a_returned_round_has_a_protocol(
    app: FastAPI, analyst: TestClient, at_committee: str, members: list[TestClient]
) -> None:
    members[0].post(
        url(at_committee, "/return"),
        json={"reason": "Уточните расчёт выручки по годам"},
        headers=CLIENT,
    )

    text = protocol(app, analyst, at_committee)
    listed = analyst.get(url(at_committee, "/reports")).json()["items"]

    assert "Заявка возвращена на доработку" in text
    assert listed[0]["filename"].endswith("-board_protocol-1.docx")

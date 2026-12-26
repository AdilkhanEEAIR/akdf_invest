import io

import pytest
from docx import Document
from fastapi.testclient import TestClient

from tests.api.test_review_api import url
from tests.api.test_voting_api import RATIONALE, at_committee, vote

__all__ = ["at_committee"]

FUND = {
    "ru": "Азербайджано-Кыргызский фонд развития",
    "ky": "Азербайжан-Кыргыз өнүктүрүү фонду",
    "en": "Azerbaijan-Kyrgyz Development Fund",
}


def letter(client: TestClient, application_id: str, locale: str = "ru") -> str:
    response = client.get(url(application_id, "/decision-letter"), params={"locale": locale})
    assert response.status_code == 200, response.text
    document = Document(io.BytesIO(response.content))
    cells = [cell.text for table in document.tables for row in table.rows for cell in row.cells]
    text = "\n".join([paragraph.text for paragraph in document.paragraphs] + cells)
    assert "{{" not in text
    return text


@pytest.mark.parametrize("locale", ["ru", "ky", "en"])
def test_an_approval_letter_states_the_terms_but_not_the_votes(
    analyst: TestClient, at_committee: str, members: list[TestClient], locale: str
) -> None:
    for member in members[:3]:
        vote(member, at_committee, "for")

    text = letter(analyst, at_committee, locale)

    assert "ОсОО «Ала-Тоо Агро»" in text
    assert "APP-000001" in text
    assert FUND[locale] in text
    assert "Сотрудник board" not in text
    assert RATIONALE not in text


def test_a_rejection_letter_names_the_reasons_from_the_list(
    at_committee: str, members: list[TestClient]
) -> None:
    for member in members[:3]:
        vote(member, at_committee, "against", "Личное мнение члена правления")

    text = letter(members[0], at_committee)

    assert "отказало в инвестициях" in text
    assert "Личное мнение" not in text
    assert "Причины" in text


def test_the_letter_waits_for_the_decision_and_is_for_staff(
    applicant: TestClient, analyst: TestClient, at_committee: str
) -> None:
    early = analyst.get(url(at_committee, "/decision-letter"))

    assert early.status_code == 409
    assert early.json()["error"]["code"] == "report.not_ready"
    assert applicant.get(url(at_committee, "/decision-letter")).status_code == 403

import io
from datetime import timedelta
from typing import Any

import pytest
from docx import Document
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core import clock
from tests.api.application_helpers import submitted
from tests.api.auth_helpers import CLIENT
from tests.api.test_review_api import conclude, notification_types, to_committee, url
from tests.api.test_voting_api import DISSENT, PROPOSAL, dissent, vote

MEETINGS = "/api/v1/meetings"


def moment(days: int = 0) -> str:
    return (clock.utc_now() + timedelta(days=days)).isoformat()


def on_committee(applicant: TestClient, analyst: TestClient, session: Session) -> str:
    application_id = submitted(applicant, session)
    assert conclude(analyst, application_id, **PROPOSAL).status_code == 200
    assert to_committee(analyst, application_id).status_code == 200
    return application_id


def plan(analyst: TestClient, *application_ids: str, **changes: Any) -> Any:
    body = {
        "held_at": moment(),
        "place": "Зал заседаний",
        "items": [{"application_id": item} for item in application_ids],
    } | changes
    return analyst.post(MEETINGS, json=body, headers=CLIENT)


@pytest.fixture
def pair(
    applicant: TestClient,
    analyst: TestClient,
    members: list[TestClient],
    voting: None,
    db_session: Session,
) -> tuple[str, str]:
    assert (len(members), voting) == (5, None)
    first = on_committee(applicant, analyst, db_session)
    return first, on_committee(applicant, analyst, db_session)


def test_an_application_is_on_one_planned_agenda_at_a_time(
    analyst: TestClient, members: list[TestClient], pair: tuple[str, str]
) -> None:
    first, second = pair
    waiting = analyst.get(f"{MEETINGS}/candidates").json()
    planned = plan(analyst, second, first)
    left = analyst.get(f"{MEETINGS}/candidates").json()["applications"]
    busy = plan(analyst, first)
    meeting = planned.json()
    same = analyst.get(f"{MEETINGS}/candidates", params={"meeting_id": meeting["id"]}).json()

    assert [item["id"] for item in waiting["applications"]] == [first, second]
    assert planned.status_code == 201
    assert (meeting["number"], meeting["status"], meeting["can_hold"]) == (1, "planned", True)
    assert [item["application_id"] for item in meeting["items"]] == [second, first]
    assert meeting["items"][0]["speaker_name"] == waiting["speakers"][0]["full_name"]
    assert left == []
    assert (busy.status_code, busy.json()["error"]["code"]) == (409, "meeting.application_busy")
    assert len(same["applications"]) == 2
    assert "meeting.planned" in notification_types(members[0])

    cancelled = analyst.post(f"{MEETINGS}/{meeting['id']}/cancel", headers=CLIENT)
    again = plan(analyst, first)
    assert cancelled.json()["status"] == "cancelled"
    assert again.json()["number"] == 2
    assert "meeting.cancelled" in notification_types(members[0])


def test_the_held_meeting_remembers_the_round(
    analyst: TestClient, members: list[TestClient], pair: tuple[str, str]
) -> None:
    first, second = pair
    meeting_id = plan(analyst, first, second).json()["id"]
    for member in members[:3]:
        vote(member, first, "for")

    held = analyst.post(f"{MEETINGS}/{meeting_id}/hold", headers=CLIENT).json()
    change = analyst.put(
        f"{MEETINGS}/{meeting_id}",
        json={"held_at": moment(), "place": "Зал", "items": [{"application_id": second}]},
        headers=CLIENT,
    )

    assert held["status"] == "held"
    assert held["items"][0]["result"] == "approved"
    assert held["items"][0]["votes"] == {
        "in_favour": 3,
        "against": 0,
        "abstained": 0,
        "recused": 0,
        "silent": 2,
    }
    assert (held["items"][1]["result"], held["items"][1]["round_position"]) == (None, 1)
    assert change.json()["error"]["code"] == "meeting.not_planned"
    assert members[0].get(f"{MEETINGS}/{meeting_id}").status_code == 200


def test_the_plan_changes_until_the_day_comes(
    applicant: TestClient, analyst: TestClient, members: list[TestClient], pair: tuple[str, str]
) -> None:
    first, second = pair
    past = plan(analyst, first, held_at=moment(-2))
    draft = plan(analyst, "00000000-0000-0000-0000-000000000000")
    twice = plan(analyst, first, first)
    meeting = plan(analyst, first, held_at=moment(3)).json()
    early = analyst.post(f"{MEETINGS}/{meeting['id']}/hold", headers=CLIENT)
    changed = analyst.put(
        f"{MEETINGS}/{meeting['id']}",
        json={
            "held_at": moment(4),
            "place": "Онлайн",
            "items": [{"application_id": second}, {"application_id": first}],
        },
        headers=CLIENT,
    ).json()

    assert (past.status_code, draft.status_code, twice.status_code) == (422, 422, 422)
    assert (meeting["can_hold"], early.json()["error"]["code"]) == (False, "meeting.too_early")
    assert changed["place"] == "Онлайн"
    assert [item["application_id"] for item in changed["items"]] == [second, first]
    assert applicant.get(MEETINGS).status_code == 403
    assert plan(members[0], first).status_code == 403
    assert members[0].get(f"{MEETINGS}/candidates").status_code == 403


def word(client: TestClient, path: str, locale: str = "ru") -> str:
    answer = client.get(f"{MEETINGS}/{path}", params={"locale": locale})
    assert answer.status_code == 200, answer.text
    document = Document(io.BytesIO(answer.content))
    cells = [cell.text for table in document.tables for row in table.rows for cell in row.cells]
    text = "\n".join([paragraph.text for paragraph in document.paragraphs] + cells)
    assert "{{" not in text
    return text


def test_the_extract_tells_nothing_about_other_applications(
    applicant: TestClient, analyst: TestClient, members: list[TestClient], pair: tuple[str, str]
) -> None:
    first, second = pair
    numbers = [analyst.get(url(item)).json()["number"] for item in pair]
    meeting_id = plan(analyst, first, second).json()["id"]
    agenda = word(members[0], f"{meeting_id}/files/agenda")
    early = analyst.get(f"{MEETINGS}/{meeting_id}/files/protocol")
    for member in members[:3]:
        vote(member, first, "for")
    dissent(members[0], first)
    analyst.post(f"{MEETINGS}/{meeting_id}/hold", headers=CLIENT)

    protocol = word(analyst, f"{meeting_id}/files/protocol")
    extract = word(analyst, f"{meeting_id}/extracts/{first}")
    english = word(analyst, f"{meeting_id}/extracts/{first}", "en")
    stranger = analyst.get(f"{MEETINGS}/{meeting_id}/extracts/00000000-0000-0000-0000-000000000000")

    assert all(number in agenda and number in protocol for number in numbers)
    assert "Повестка заседания правления" in agenda
    assert early.json()["error"]["code"] == "meeting.not_held"
    assert DISSENT in protocol
    assert "Инвестиции одобрены" in protocol
    assert "На комитете" in protocol
    assert numbers[0] in extract
    assert numbers[1] not in extract
    assert DISSENT not in extract
    assert "Сотрудник board" not in extract
    assert "400\u00a0000" in extract
    assert "за: 3, против: 0" in extract
    assert "The investment is approved" in english
    assert stranger.status_code == 404
    assert applicant.get(f"{MEETINGS}/{meeting_id}/extracts/{first}").status_code == 403

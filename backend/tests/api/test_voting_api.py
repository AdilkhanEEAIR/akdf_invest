from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from typing import Any
from uuid import UUID

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.modules.applications.models import Decision, Vote, VotingRound
from tests.api.application_helpers import submitted
from tests.api.auth_helpers import CLIENT
from tests.api.conftest import StaffLogin
from tests.api.test_review_api import APPROVAL, SUMMARY, conclude, to_committee, url

RATIONALE = "Проект создаёт рабочие места и окупается в срок."
PROPOSAL = {
    "summary": SUMMARY,
    "proposed_amount": 400_000,
    "proposed_share_percent": 40.0,
    "proposed_rationale": RATIONALE,
}


def vote(
    client: TestClient,
    application_id: str,
    choice: str,
    comment: str | None = None,
    reason: str | None = "weak_market",
) -> Any:
    payload = {
        "choice": choice,
        "comment": comment,
        "reason_code": reason if choice == "against" else None,
    }
    return client.post(url(application_id, "/votes"), json=payload, headers=CLIENT)


def status(client: TestClient, application_id: str) -> str:
    value: str = client.get(url(application_id)).json()["status"]
    return value


@pytest.fixture
def at_committee(
    applicant: TestClient,
    analyst: TestClient,
    members: list[TestClient],
    voting: None,
    db_session: Session,
) -> str:
    assert (len(members), voting) == (5, None)
    application_id = submitted(applicant, db_session)
    assert conclude(analyst, application_id, **PROPOSAL).status_code == 200
    assert to_committee(analyst, application_id).status_code == 200
    return application_id


def test_the_third_vote_in_favour_approves(
    applicant: TestClient, at_committee: str, members: list[TestClient], db_session: Session
) -> None:
    assert vote(members[0], at_committee, "for").status_code == 201
    vote(members[1], at_committee, "for")
    assert status(applicant, at_committee) == "committee"

    last = vote(members[2], at_committee, "for", "Поддерживаю").json()["rounds"][0]
    late = vote(members[3], at_committee, "against", "Поздно")

    assert (last["result"], last["voted"]) == ("approved", 3)
    assert status(applicant, at_committee) == "approved"
    assert late.json()["error"]["code"] == "voting.closed"
    decision = applicant.get(url(at_committee, "/decision")).json()
    assert (decision["approved_amount"], decision["rationale"]) == (400_000, RATIONALE)
    assert decision["decided_by_id"] is None
    stored = db_session.scalars(select(Decision)).one()
    assert stored.voting_round_id is not None


def test_votes_stay_hidden_until_the_member_votes(
    applicant: TestClient, analyst: TestClient, at_committee: str, members: list[TestClient]
) -> None:
    vote(members[0], at_committee, "against", "Слабое обоснование рынка")

    waiting = members[1].get(url(at_committee, "/voting"))
    outside = analyst.get(url(at_committee, "/voting")).json()["rounds"][0]
    own = members[0].get(url(at_committee, "/voting")).json()["rounds"][0]

    current = waiting.json()["rounds"][0]
    assert (current["voted"], current["votes"], current["can_vote"]) == (1, None, True)
    assert "Слабое обоснование" not in waiting.text
    assert (outside["votes"], outside["can_vote"]) == (None, False)
    assert own["my_vote"] == "against"
    assert own["votes"][0]["comment"] == "Слабое обоснование рынка"
    assert applicant.get(url(at_committee, "/voting")).status_code == 403


def test_a_rejection_shows_no_comments_to_the_applicant(
    applicant: TestClient, at_committee: str, members: list[TestClient]
) -> None:
    for member, reason in zip(members, ("team_risk", "weak_market", "weak_market"), strict=False):
        vote(member, at_committee, "against", "Тайный комментарий", reason)

    assert status(applicant, at_committee) == "rejected"
    decision = applicant.get(url(at_committee, "/decision"), headers={"Accept-Language": "en"})
    history = applicant.get(url(at_committee, "/history"))
    assert decision.json()["rationale"] is None
    assert decision.json()["reasons"] == ["The market case is weak", "Team risk"]
    assert "Тайный" not in decision.text + history.text


def test_recusals_below_the_quorum_return_the_application(
    analyst: TestClient, at_committee: str, members: list[TestClient]
) -> None:
    vote(members[0], at_committee, "for")
    replies = [
        vote(member, at_committee, "recused", "Конфликт интересов") for member in members[1:4]
    ]

    assert [reply.status_code for reply in replies] == [201, 201, 201]
    assert replies[-1].json()["rounds"][0]["result"] == "no_quorum"
    assert status(analyst, at_committee) == "in_review"
    stages = analyst.get(url(at_committee, "/stages")).json()
    assert stages["current"]["code"] == "appraisal"
    assert (stages["items"][-2]["code"], stages["items"][-2]["outcome"]) == (
        "committee",
        "returned",
    )


def test_rules_for_a_single_vote(
    analyst: TestClient, at_committee: str, members: list[TestClient], staff_login: StaffLogin
) -> None:
    newcomer = staff_login("board", "newcomer@example.test")

    assert vote(members[0], at_committee, "against", reason=None).status_code == 422
    assert vote(members[0], at_committee, "against", reason="other").status_code == 422
    assert vote(members[0], at_committee, "against", reason="unknown").status_code == 422
    assert vote(members[0], at_committee, "recused").status_code == 422
    assert vote(members[0], at_committee, "for").status_code == 201
    assert vote(members[0], at_committee, "for").json()["error"]["code"] == "voting.already_voted"
    assert vote(newcomer, at_committee, "for").json()["error"]["code"] == "voting.not_member"
    assert vote(analyst, at_committee, "for").status_code == 403
    single = members[1].post(url(at_committee, "/decision"), json=APPROVAL, headers=CLIENT)
    assert single.json()["error"]["code"] == "application.voting_enabled"


def test_simultaneous_votes_close_the_round_once(
    applicant: TestClient, at_committee: str, members: list[TestClient], db_session: Session
) -> None:
    with ThreadPoolExecutor(max_workers=5) as pool:
        replies = list(pool.map(lambda member: vote(member, at_committee, "for"), members))

    codes = sorted(reply.status_code for reply in replies)
    assert codes == [201, 201, 201, 409, 409]
    assert status(applicant, at_committee) == "approved"
    assert db_session.scalar(select(func.count()).select_from(Vote)) == 3
    assert db_session.scalar(select(func.count()).select_from(Decision)) == 1


def test_the_committee_needs_a_proposal_and_enough_members(
    applicant: TestClient, analyst: TestClient, voting: None, db_session: Session
) -> None:
    assert voting is None
    application_id = submitted(applicant, db_session)
    conclude(analyst, application_id)

    response = to_committee(analyst, application_id)

    assert response.status_code == 422
    assert [detail["field"] for detail in response.json()["error"]["details"]] == [
        "proposal",
        "quorum",
    ]


def test_a_withdrawal_closes_the_round(
    applicant: TestClient, at_committee: str, db_session: Session
) -> None:
    applicant.post(url(at_committee, "/withdraw"), json={"reason": "Передумали"}, headers=CLIENT)

    closed = db_session.scalars(
        select(VotingRound).where(VotingRound.application_id == UUID(at_committee))
    ).one()
    assert (closed.result, closed.closed_at is not None) == ("withdrawn", True)


def test_a_return_opens_a_second_round_and_keeps_the_first(
    applicant: TestClient,
    analyst: TestClient,
    at_committee: str,
    members: list[TestClient],
) -> None:
    secret = "Уточните расчёт выручки по годам"
    vote(members[0], at_committee, "for")

    short = members[1].post(url(at_committee, "/return"), json={"reason": "Мало"}, headers=CLIENT)
    foreign = analyst.post(url(at_committee, "/return"), json={"reason": secret}, headers=CLIENT)
    returned = members[1].post(
        url(at_committee, "/return"), json={"reason": secret}, headers=CLIENT
    )

    assert (short.status_code, foreign.status_code, returned.status_code) == (422, 403, 200)
    assert status(analyst, at_committee) == "in_review"
    notes = analyst.get("/api/v1/notifications").json()["items"]
    assert notes[0]["type"] == "application.returned"
    stages = analyst.get(url(at_committee, "/stages")).json()["items"]
    assert stages[-2]["note"] == secret
    seen = [
        applicant.get(url(at_committee, part)).text for part in ("", "/history", "/info-requests")
    ] + [applicant.get("/api/v1/notifications").text]
    assert not any(secret in text for text in seen)

    assert to_committee(analyst, at_committee).status_code == 200
    rounds = members[0].get(url(at_committee, "/voting")).json()["rounds"]
    assert [(item["position"], item["result"], item["voted"]) for item in rounds] == [
        (2, None, 0),
        (1, "returned", 1),
    ]
    assert rounds[0]["can_vote"] is True


def test_one_board_member_returns_without_voting(
    applicant: TestClient, analyst: TestClient, board: TestClient, db_session: Session
) -> None:
    application_id = submitted(applicant, db_session)
    conclude(analyst, application_id)
    to_committee(analyst, application_id)

    returned = board.post(
        url(application_id, "/return"),
        json={"reason": "Нужен расчёт окупаемости по годам"},
        headers=CLIENT,
    )

    assert returned.json()["status"] == "in_review"
    assert to_committee(analyst, application_id).status_code == 200
    assert (
        board.post(url(application_id, "/decision"), json=APPROVAL, headers=CLIENT).status_code
        == 201
    )


def test_rejection_reasons_are_translated(applicant: TestClient) -> None:
    items = applicant.get(
        "/api/v1/references/rejection-reasons", headers={"Accept-Language": "ky"}
    ).json()["items"]

    assert len(items) == 7
    assert items[-1] == {"code": "other", "name": "Башка"}


def test_the_queue_differs_between_board_members(
    analyst: TestClient, at_committee: str, members: list[TestClient]
) -> None:
    def groups(client: TestClient) -> dict[str, list[str]]:
        body = client.get("/api/v1/applications/queue").json()
        return {name: [item["id"] for item in items] for name, items in body.items()}

    vote(members[0], at_committee, "for")

    assert groups(members[0]) == {"waiting": [], "voted": [at_committee], "decided": []}
    assert groups(members[1]) == {"waiting": [at_committee], "voted": [], "decided": []}
    waiting = members[1].get("/api/v1/applications/queue").json()["waiting"][0]
    assert waiting["voting"] == {"voted": 1, "members": 5, "can_vote": True, "my_vote": None}
    for member in members[1:3]:
        vote(member, at_committee, "for")
    assert groups(members[4]) == {"waiting": [], "voted": [], "decided": [at_committee]}
    assert analyst.get("/api/v1/applications/queue").status_code == 403


DISSENT = "Прогноз выручки завышен, прошу зафиксировать это в протоколе."


def dissent(client: TestClient, application_id: str, text: str = DISSENT) -> Any:
    return client.post(
        url(application_id, "/voting/1/dissent"), json={"text": text}, headers=CLIENT
    )


def test_a_dissent_is_attached_once_after_the_round(
    applicant: TestClient, analyst: TestClient, members: list[TestClient], at_committee: str
) -> None:
    vote(members[0], at_committee, "for")
    early = dissent(members[0], at_committee)
    vote(members[1], at_committee, "for")
    vote(members[2], at_committee, "for")
    before = members[0].get(url(at_committee, "/voting")).json()["rounds"][0]
    short = dissent(members[0], at_committee, "Против")
    given = dissent(members[0], at_committee)
    again = dissent(members[0], at_committee)
    silent = dissent(members[4], at_committee)
    seen = analyst.get(url(at_committee, "/voting")).json()["rounds"][0]

    assert early.json()["error"]["code"] == "voting.dissent_closed"
    assert before["can_dissent"] is True
    assert before["dissent_until"] is not None
    assert short.status_code == 422
    assert given.json()["rounds"][0]["can_dissent"] is False
    assert again.json()["error"]["code"] == "voting.dissent_given"
    assert silent.json()["error"]["code"] == "voting.not_member"
    assert [item["dissent"] for item in seen["votes"]] == [DISSENT, None, None]
    assert dissent(analyst, at_committee).status_code == 403
    assert DISSENT not in applicant.get(url(at_committee, "/decision")).text


def test_a_late_dissent_is_refused(
    members: list[TestClient], at_committee: str, db_session: Session
) -> None:
    for member in members[:3]:
        vote(member, at_committee, "for")
    closed = db_session.scalars(select(VotingRound)).one()
    assert closed.closed_at is not None
    closed.closed_at -= timedelta(days=10)
    db_session.commit()

    late = dissent(members[0], at_committee)

    assert late.json()["error"]["code"] == "voting.dissent_closed"
    assert members[0].get(url(at_committee, "/voting")).json()["rounds"][0]["can_dissent"] is False

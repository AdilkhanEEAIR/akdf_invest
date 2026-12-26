from collections.abc import Iterator
from typing import Any
from uuid import UUID

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modules.applications.models import Application
from app.modules.rules.models import Region, Sector
from tests.api.application_helpers import create, submitted
from tests.api.auth_helpers import register
from tests.api.test_review_api import conclude, to_committee, url
from tests.api.test_voting_api import PROPOSAL, vote


@pytest.fixture
def rival(app: FastAPI) -> Iterator[TestClient]:
    with TestClient(app) as client:
        register(client, email="rival@example.test", inn="01234567890124")
        yield client


def related(client: TestClient, application_id: str, locale: str = "ru") -> dict[str, Any]:
    response = client.get(url(application_id, "/related"), headers={"Accept-Language": locale})
    assert response.status_code == 200
    body: dict[str, Any] = response.json()
    return body


def change(session: Session, application_id: str, **values: object) -> None:
    session.expire_all()
    application = session.get_one(Application, UUID(application_id))
    for name, value in values.items():
        setattr(application, name, value)
    session.commit()


def other_region(session: Session) -> UUID:
    return session.scalars(select(Region).where(Region.code == "talas")).one().id


def test_earlier_applications_of_the_company_are_listed(
    applicant: TestClient, analyst: TestClient, db_session: Session
) -> None:
    first = submitted(applicant, db_session)
    second = submitted(applicant, db_session)
    create(applicant)

    body = related(analyst, second)

    assert [item["id"] for item in body["same_company"]] == [first]
    assert body["similar"] == []
    assert body["same_company"][0]["refusal_reasons"] == []


def test_a_refusal_shows_its_reasons_in_the_reader_language(
    applicant: TestClient,
    analyst: TestClient,
    members: list[TestClient],
    voting: None,
    db_session: Session,
) -> None:
    assert voting is None
    refused = submitted(applicant, db_session)
    conclude(analyst, refused, **PROPOSAL)
    to_committee(analyst, refused)
    for member in members[:3]:
        vote(member, refused, "against", "Тайный комментарий", "team_risk")
    current = submitted(applicant, db_session)

    body = related(analyst, current, "en")

    earlier = body["same_company"][0]
    assert (earlier["status"], earlier["refusal_reasons"]) == ("rejected", ["Team risk"])
    assert "Тайный" not in str(body)


def test_similar_applications_need_the_sector_and_one_more_match(
    applicant: TestClient, rival: TestClient, analyst: TestClient, db_session: Session
) -> None:
    current = submitted(applicant, db_session)
    other = submitted(rival, db_session)
    region = other_region(db_session)
    sector = db_session.scalars(select(Sector).where(Sector.code == "energy")).one()

    change(db_session, other, requested_amount=416_000)
    both = related(analyst, current)["similar"][0]
    change(db_session, other, requested_amount=440_000, project_region_id=region)
    amount_only = related(analyst, current)["similar"][0]
    change(db_session, other, requested_amount=440_001)
    neither = related(analyst, current)["similar"]
    change(db_session, other, requested_amount=400_000, sector_id=sector.id)

    assert (both["same_region"], both["amount_difference_percent"]) == (True, 4)
    assert (amount_only["same_region"], amount_only["amount_difference_percent"]) == (False, 10)
    assert neither == []
    assert related(analyst, current)["similar"] == []


def test_the_closest_five_come_first(
    applicant: TestClient, rival: TestClient, analyst: TestClient, db_session: Session
) -> None:
    current = submitted(applicant, db_session)
    others = [submitted(rival, db_session) for _ in range(6)]
    region = other_region(db_session)
    change(db_session, others[0], project_region_id=region)
    for position, application_id in enumerate(others[1:]):
        change(db_session, application_id, requested_amount=400_000 + 4_000 * position)

    found = [item["id"] for item in related(analyst, current)["similar"]]

    assert found == others[1:]


def test_only_analysts_see_related_applications(
    applicant: TestClient, analyst: TestClient, board: TestClient, db_session: Session
) -> None:
    application_id = submitted(applicant, db_session)
    draft = create(applicant)

    assert applicant.get(url(application_id, "/related")).status_code == 403
    assert board.get(url(application_id, "/related")).status_code == 403
    assert analyst.get(url(draft, "/related")).status_code == 404

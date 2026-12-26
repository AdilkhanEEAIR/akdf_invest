from collections.abc import Iterator
from typing import Any
from uuid import UUID

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from httpx2 import Response
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.modules.applications.models import Application
from app.modules.audit.public import AuditLog
from app.modules.users.models import User
from tests.api.application_helpers import create, submitted
from tests.api.auth_helpers import CLIENT, register

NEIGHBOUR_INN = "20000000000099"


@pytest.fixture
def neighbour(app: FastAPI) -> Iterator[TestClient]:
    with TestClient(app) as client:
        register(client, email="neighbour@example.test", inn=NEIGHBOUR_INN)
        changed = client.patch(
            "/api/v1/organizations/me",
            json={
                "legal_name": "ОсОО «Сосед»",
                "director_full_name": "Маматов Нурлан",
                "managers": [{"full_name": "Маматов Нурлан", "position": "Директор"}],
                "founders": [
                    {"full_name": "Асель Токтогулова Маратовна", "share_percent": 40},
                    {"full_name": "Маматов Нурлан", "share_percent": 60},
                ],
            },
            headers=CLIENT,
        )
        assert changed.status_code == 200
        yield client


def url(application: str, rest: str = "") -> str:
    return f"/api/v1/applications/{application}/company-links{rest}"


def read(response: Response) -> dict[str, Any]:
    assert response.status_code == 200, response.text
    found: dict[str, Any] = response.json()
    return found


def add(client: TestClient, application: str, **data: object) -> Response:
    return client.post(url(application), json={"detail": "Со слов", **data}, headers=CLIENT)


def test_a_shared_founder_is_a_question_until_the_analyst_answers(
    applicant: TestClient, neighbour: TestClient, analyst: TestClient, db_session: Session
) -> None:
    mine = submitted(applicant, db_session)
    create(neighbour)
    assert read(analyst.get(url(mine)))["items"] == []
    other = submitted(neighbour, db_session, title="Проект соседа")

    [item] = read(analyst.get(url(mine)))["items"]
    assert item["match"] == "possible"
    assert item["participant"]["name"] == "Токтогулова Асель"
    assert {"relation": "founder", "detail": "100%"} in item["participant"]["relations"]
    assert item["other"]["name"] == "ОсОО «Сосед»"
    assert item["other"]["relations"] == [{"relation": "founder", "detail": "40%"}]
    assert item["other"]["application"]["id"] == other

    decision = {"participant_id": item["participant"]["id"], "other_id": item["other"]["id"]}
    for same, match in ((True, "confirmed"), (False, "rejected")):
        body = {**decision, "is_same": same}
        answer = read(analyst.put(url(mine, "/matches"), json=body, headers=CLIENT))
        assert [row["match"] for row in answer["items"]] == [match]
        assert answer["items"][0]["decided_by"] == "Сотрудник analyst"
    assert read(analyst.get(url(other)))["items"][0]["match"] == "rejected"

    unknown = {**decision, "participant_id": decision["other_id"], "is_same": True}
    assert analyst.put(url(mine, "/matches"), json=unknown, headers=CLIENT).status_code == 404


def test_a_company_added_by_number_is_an_exact_match(
    applicant: TestClient, neighbour: TestClient, analyst: TestClient, db_session: Session
) -> None:
    mine, other = submitted(applicant, db_session), submitted(neighbour, db_session)
    data = {"kind": "company", "name": "Сосед", "inn": NEIGHBOUR_INN, "relation": "affiliate"}

    added = read(add(analyst, mine, **data))

    assert [row["match"] for row in added["items"]] == ["exact", "possible"]
    assert added["items"][0]["other"]["application"]["id"] == other
    assert added["manual"][0]["added_by"] == "Сотрудник analyst"
    assert add(analyst, mine, **data).json()["error"]["code"] == "company_link.exists"

    link = added["manual"][0]["id"]
    left = read(analyst.delete(url(mine, f"/{link}"), headers=CLIENT))
    assert (left["manual"], len(left["items"])) == ([], 1)
    assert analyst.delete(url(mine, f"/{link}"), headers=CLIENT).status_code == 404
    logged = db_session.scalars(select(AuditLog).where(AuditLog.action.startswith("company_link.")))
    assert [(row.action, row.details) for row in logged] == [
        ("company_link.added", {"value": "affiliate"}),
        ("company_link.removed", {"value": "affiliate"}),
    ]


def test_a_new_application_refreshes_people_and_keeps_manual_links(
    applicant: TestClient, analyst: TestClient, db_session: Session
) -> None:
    first = submitted(applicant, db_session)
    relative = {"kind": "person", "name": "Асанова Айгуль", "relation": "relative"}
    read(add(analyst, first, **relative))
    applicant.patch(
        "/api/v1/organizations/me",
        json={"founders": [{"full_name": "Асанова Айгуль", "share_percent": 100}]},
        headers=CLIENT,
    )
    submitted(applicant, db_session)

    links = read(analyst.get(url(first)))

    assert [row["name"] for row in links["manual"]] == ["Асанова Айгуль"]
    assert links["items"] == []


def test_a_board_member_sees_only_their_own_match(
    applicant: TestClient,
    analyst: TestClient,
    members: list[TestClient],
    db_session: Session,
) -> None:
    mine = submitted(applicant, db_session)
    for number, name in ((1, "Асель Токтогулова"), (2, "Асанов Эмиль")):
        email = f"board{number}@example.test"
        db_session.execute(update(User).where(User.email == email).values(full_name=name))
    db_session.commit()
    row = update(Application).where(Application.id == UUID(mine))
    db_session.execute(row.values(status="committee"))
    db_session.commit()

    seen = [read(client.get(url(mine))) for client in members[:2]]
    all_matches = read(analyst.get(url(mine)))["members"]

    assert [[row["member_name"] for row in found["members"]] for found in seen] == [
        ["Асель Токтогулова"],
        [],
    ]
    assert [row["member_name"] for row in all_matches] == ["Асель Токтогулова"]
    assert seen[0]["can_edit"] is False
    person = {"kind": "person", "name": "Кто-то", "relation": "relative"}
    assert add(members[0], mine, **person).status_code == 403


def test_applicants_and_admins_do_not_see_links(
    applicant: TestClient, admin: TestClient, analyst: TestClient, db_session: Session
) -> None:
    mine = submitted(applicant, db_session)
    assert applicant.get(url(mine)).status_code == 403
    assert admin.get(url(mine)).status_code == 403
    person = {"kind": "person", "name": "Кто-то", "relation": "relative", "inn": NEIGHBOUR_INN}
    assert add(analyst, mine, **person).status_code == 422

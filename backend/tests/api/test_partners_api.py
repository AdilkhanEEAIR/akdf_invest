from datetime import date, timedelta
from typing import Any
from uuid import UUID, uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import clock
from app.core.workdays import local_date
from app.modules.audit.models import AuditLog
from app.modules.partners.models import Partner, PartnerStatus
from app.modules.partners.service import delete_old_rejected
from tests.api.auth_helpers import CLIENT


def region(client: TestClient, position: int = 0) -> str:
    return str(client.get("/api/v1/references/regions").json()["items"][position]["id"])


def body(client: TestClient, **changes: object) -> dict[str, Any]:
    return {
        "name": "ОсОО «Вымышленный Консультант»",
        "kind": "consultant",
        "region_id": region(client),
        "languages": ["en", "ru", "ru"],
        "about": "Помогаем собрать бизнес-план и финансовую модель.",
        "contact": "partner@example.test",
        **changes,
    }


def applied(client: TestClient, session: Session, **changes: object) -> str:
    data = body(client, **changes)
    assert client.post("/api/v1/partners", json=data, headers=CLIENT).status_code == 204
    session.expire_all()
    return str(session.scalars(select(Partner.id).where(Partner.name == data["name"])).one())


def decide(client: TestClient, partner_id: str, action: str, until: date | None = None) -> Any:
    data = {"action": action, "until": until and until.isoformat(), "reason": "Проверили опыт"}
    return client.post(f"/api/v1/admin/partners/{partner_id}/decision", json=data, headers=CLIENT)


def names(client: TestClient, query: str = "") -> list[str]:
    return [item["name"] for item in client.get(f"/api/v1/partners{query}").json()["items"]]


def in_days(days: int) -> date:
    return local_date(clock.utc_now(), 6) + timedelta(days=days)


def test_a_partner_is_published_only_after_the_decision(
    client: TestClient, admin: TestClient, db_session: Session
) -> None:
    partner_id = applied(client, db_session)
    assert names(client) == []
    waiting = admin.get("/api/v1/admin/partners").json()
    assert (waiting["applied_total"], waiting["items"][0]["languages"]) == (1, ["ru", "en"])

    accepted = decide(admin, partner_id, "accredit", in_days(365))

    assert accepted.status_code == 200
    assert accepted.json()["decided_by"]
    [item] = client.get("/api/v1/partners").json()["items"]
    assert item["accredited_until"] == in_days(365).isoformat()
    assert "reason" not in item
    entry = db_session.scalars(
        select(AuditLog).where(AuditLog.action == "partner.accredited")
    ).one()
    assert entry.entity_id == partner_id


def test_an_expired_term_and_a_pause_remove_the_partner(
    client: TestClient, admin: TestClient, db_session: Session
) -> None:
    partner_id = applied(client, db_session)
    decide(admin, partner_id, "accredit", in_days(0))
    assert len(names(client)) == 1

    partner = db_session.get_one(Partner, UUID(partner_id))
    partner.accredited_until = in_days(-1)
    db_session.commit()
    assert names(client) == []
    [hidden] = admin.get("/api/v1/admin/partners?group=hidden").json()["items"]
    assert (hidden["status"], hidden["expired"]) == ("accredited", True)

    decide(admin, partner_id, "accredit", in_days(30))
    assert len(names(client)) == 1
    decide(admin, partner_id, "suspend")
    assert names(client) == []
    decide(admin, partner_id, "accredit", in_days(30))
    assert len(names(client)) == 1


def test_the_list_is_filtered_by_kind_and_region(
    client: TestClient, admin: TestClient, db_session: Session
) -> None:
    other = region(client, 1)
    for data in (
        {"name": "Бюро оценки", "kind": "appraiser"},
        {"name": "Аудит и учёт", "kind": "auditor", "region_id": other},
    ):
        decide(admin, applied(client, db_session, **data), "accredit", in_days(10))

    assert names(client) == ["Аудит и учёт", "Бюро оценки"]
    assert names(client, "?kind=appraiser") == ["Бюро оценки"]
    assert names(client, f"?region_id={other}") == ["Аудит и учёт"]
    assert names(client, f"?region_id={other}&kind=appraiser") == []


@pytest.mark.parametrize("until", [None, in_days(-1), in_days(4 * 366)])
def test_the_term_is_required_and_limited(
    client: TestClient, admin: TestClient, db_session: Session, until: date | None
) -> None:
    response = decide(admin, applied(client, db_session), "accredit", until)

    assert response.status_code == 422
    assert response.json()["error"]["details"][0]["field"] == "until"


def test_a_rejected_request_is_final_and_later_deleted(
    client: TestClient, admin: TestClient, db_session: Session
) -> None:
    partner_id = applied(client, db_session)
    assert decide(admin, partner_id, "suspend").status_code == 409
    assert decide(admin, partner_id, "reject").json()["status"] == PartnerStatus.REJECTED
    assert decide(admin, partner_id, "accredit", in_days(10)).status_code == 409
    assert decide(admin, str(uuid4()), "reject").status_code == 404

    now = clock.utc_now()
    assert delete_old_rejected(db_session, now + timedelta(days=89)) == {"deleted": 0}
    assert delete_old_rejected(db_session, now + timedelta(days=91)) == {"deleted": 1}


@pytest.mark.parametrize(
    ("field", "value"),
    [("region_id", str(uuid4())), ("languages", []), ("languages", ["de"]), ("about", "Мало")],
)
def test_a_wrong_request_is_refused(client: TestClient, field: str, value: object) -> None:
    response = client.post("/api/v1/partners", json=body(client, **{field: value}), headers=CLIENT)

    assert response.status_code == 422


def test_only_the_administrator_decides(
    analyst: TestClient, board: TestClient, applicant: TestClient
) -> None:
    for person in (analyst, board, applicant):
        assert person.get("/api/v1/admin/partners").status_code == 403
        assert decide(person, str(uuid4()), "reject").status_code == 403

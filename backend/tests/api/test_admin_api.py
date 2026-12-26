from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modules.audit.models import AuditLog
from app.modules.users.models import User
from tests.api.application_helpers import submitted
from tests.api.auth_helpers import CLIENT, PASSWORD
from tests.api.conftest import StaffLogin
from tests.api.test_public_rules_api import precheck


@pytest.fixture
def admin(staff_login: StaffLogin) -> TestClient:
    return staff_login("admin", "admin@example.test")


def actions(session: Session) -> list[str]:
    session.expire_all()
    return [row.action for row in session.scalars(select(AuditLog).order_by(AuditLog.created_at))]


def test_only_admins_reach_the_admin_api(analyst: TestClient) -> None:
    for path in ("/api/v1/admin/users", "/api/v1/admin/fund-profile", "/api/v1/admin/audit"):
        assert analyst.get(path).status_code == 403
    created = analyst.post(
        "/api/v1/admin/references/sectors",
        json={"code": "mining", "name_ru": "Горное", "name_ky": "Тоо-кен", "name_en": "Mining"},
        headers=CLIENT,
    )
    assert created.status_code == 403


def test_an_admin_manages_staff_but_not_themselves(
    admin: TestClient, client: TestClient, db_session: Session
) -> None:
    created = admin.post(
        "/api/v1/admin/users",
        json={
            "email": "new.analyst@example.test",
            "full_name": "Новый Аналитик",
            "role": "analyst",
            "password": PASSWORD,
        },
        headers=CLIENT,
    )
    user_id = created.json()["id"]
    login = client.post(
        "/api/v1/auth/login",
        json={"email": "new.analyst@example.test", "password": PASSWORD},
        headers=CLIENT,
    )
    me = db_session.scalars(select(User).where(User.email == "admin@example.test")).one()
    self_block = admin.patch(
        f"/api/v1/admin/users/{me.id}", json={"is_active": False}, headers=CLIENT
    )
    promoted = admin.patch(f"/api/v1/admin/users/{user_id}", json={"role": "board"}, headers=CLIENT)
    blocked = admin.patch(
        f"/api/v1/admin/users/{user_id}", json={"is_active": False}, headers=CLIENT
    )
    again = client.post(
        "/api/v1/auth/login",
        json={"email": "new.analyst@example.test", "password": PASSWORD},
        headers=CLIENT,
    )
    listed = admin.get("/api/v1/admin/users", params={"q": "НОВЫЙ", "is_active": False}).json()

    assert (created.status_code, login.status_code) == (201, 200)
    assert self_block.status_code == 403
    assert promoted.json()["role"] == "board"
    assert blocked.json()["is_active"] is False
    assert again.json()["error"]["code"] == "auth.account_disabled"
    assert [item["email"] for item in listed["items"]] == ["new.analyst@example.test"]
    assert {"user.created", "user.role_changed", "user.disabled"} <= set(actions(db_session))
    as_applicant = admin.post(
        "/api/v1/admin/users",
        json={
            "email": "x@example.test",
            "full_name": "Икс Иксов",
            "role": "applicant",
            "password": PASSWORD,
        },
        headers=CLIENT,
    )
    assert as_applicant.status_code == 422


def profile_body(admin: TestClient, **changes: Any) -> dict[str, Any]:
    profile = admin.get("/api/v1/admin/fund-profile").json()
    body = {
        "version": profile["version"],
        "name": profile["name"],
        "config": profile["config"],
        "rules_text": profile["rules_text"],
    }
    return body | changes


def test_a_new_fund_share_limit_changes_the_precheck(
    admin: TestClient, client: TestClient, db_session: Session
) -> None:
    assert precheck(client, requested_amount=450_000).json()["overall"] == "eligible"
    body = profile_body(admin)
    body["config"]["parameters"]["max_fund_share_percent"] = 40

    saved = admin.put("/api/v1/admin/fund-profile", json=body, headers=CLIENT)
    stale = admin.put("/api/v1/admin/fund-profile", json=body, headers=CLIENT)

    assert saved.status_code == 200
    assert saved.json()["version"] == body["version"] + 1
    assert stale.status_code == 409
    assert precheck(client, requested_amount=450_000).json()["overall"] == "not_eligible"
    assert "fund_profile.updated" in actions(db_session)


def test_an_invalid_profile_is_not_saved(admin: TestClient) -> None:
    unknown = profile_body(admin)
    unknown["config"]["parameters"]["priority_sector_codes"] = ["energy", "space"]
    broken = profile_body(admin)
    broken["config"]["decision_deadline_months"] = 0
    no_text = profile_body(admin, rules_text={"ru": [], "ky": [], "en": []})

    responses = [
        admin.put("/api/v1/admin/fund-profile", json=body, headers=CLIENT)
        for body in (unknown, broken, no_text)
    ]

    assert [response.status_code for response in responses] == [422, 422, 422]
    assert responses[0].json()["error"]["details"][0]["message"] == "space"
    assert admin.get("/api/v1/admin/fund-profile").json()["version"] == unknown["version"]


def test_a_disabled_sector_leaves_new_forms_but_stays_readable(
    admin: TestClient, client: TestClient
) -> None:
    created = admin.post(
        "/api/v1/admin/references/sectors",
        json={
            "code": "mining",
            "name_ru": "Горное дело",
            "name_ky": "Тоо-кен",
            "name_en": "Mining",
        },
        headers=CLIENT,
    )
    duplicate = admin.post(
        "/api/v1/admin/references/sectors",
        json={"code": "mining", "name_ru": "Ещё", "name_ky": "Дагы", "name_en": "Again"},
        headers=CLIENT,
    )
    disabled = admin.patch(
        f"/api/v1/admin/references/sectors/{created.json()['id']}",
        json={"is_active": False, "name_en": "Mining and quarrying"},
        headers=CLIENT,
    )
    region = admin.post(
        "/api/v1/admin/references/regions",
        json={
            "code": "test_region",
            "name_ru": "Тестовая",
            "name_ky": "Сыноо",
            "name_en": "Test",
            "latitude": 41.5,
            "longitude": 74.5,
        },
        headers=CLIENT,
    )

    active = [item["code"] for item in client.get("/api/v1/references/sectors").json()["items"]]
    everything = client.get("/api/v1/references/sectors", params={"include_inactive": True}).json()
    assert created.status_code == 201
    assert duplicate.status_code == 409
    assert disabled.json()["is_active"] is False
    assert disabled.json()["name_en"] == "Mining and quarrying"
    assert region.status_code == 201
    assert "mining" not in active
    assert "mining" in [item["code"] for item in everything["items"]]


def test_the_audit_log_is_filtered(admin: TestClient, client: TestClient) -> None:
    client.post(
        "/api/v1/auth/login",
        json={"email": "admin@example.test", "password": "wrong-password-1"},
        headers=CLIENT,
    )

    failed = admin.get("/api/v1/admin/audit", params={"action": "auth.login_failed"}).json()
    everything = admin.get("/api/v1/admin/audit", params={"date_from": "2000-01-01"}).json()

    assert failed["total"] == 1
    assert failed["items"][0]["actor_role"] == "admin"
    assert failed["items"][0]["actor_name"] == "Сотрудник admin"
    assert everything["total"] >= 2


def test_an_expert_always_has_one_kind_of_expertise(admin: TestClient) -> None:
    person = {
        "email": "expert@example.test",
        "password": PASSWORD,
        "full_name": "Эксперт Демо",
        "role": "expert",
    }

    refused = admin.post("/api/v1/admin/users", json=person, headers=CLIENT)
    created = admin.post(
        "/api/v1/admin/users", json=person | {"expertise": "legal"}, headers=CLIENT
    )
    url = f"/api/v1/admin/users/{created.json()['id']}"
    changed = admin.patch(url, json={"expertise": "risk"}, headers=CLIENT)
    moved = admin.patch(url, json={"role": "analyst"}, headers=CLIENT)
    wrong = admin.patch(url, json={"expertise": "risk"}, headers=CLIENT)
    back = admin.patch(url, json={"role": "expert"}, headers=CLIENT)

    assert refused.status_code == 422
    assert refused.json()["error"]["details"][0] == {
        "field": "expertise",
        "code": "required",
        "message": "required",
    }
    assert created.json()["expertise"] == "legal"
    assert changed.json()["expertise"] == "risk"
    assert moved.json()["role"] == "analyst"
    assert moved.json()["expertise"] is None
    assert wrong.status_code == 422
    assert back.status_code == 422


def test_an_expert_without_a_request_sees_no_applications(
    applicant: TestClient, staff_login: StaffLogin, db_session: Session
) -> None:
    application_id = submitted(applicant, db_session)
    expert = staff_login("expert", "expert@example.test")

    assert expert.get(f"/api/v1/applications/{application_id}").status_code == 404
    assert expert.get("/api/v1/applications").json()["items"] == []
    for path in ("ai-analysis", "risk-score", "conclusion", "comments", "stages"):
        assert expert.get(f"/api/v1/applications/{application_id}/{path}").status_code in {403, 404}
    assert expert.get("/api/v1/admin/users").status_code == 403
    assert expert.get("/api/v1/portfolio/projects").status_code == 403

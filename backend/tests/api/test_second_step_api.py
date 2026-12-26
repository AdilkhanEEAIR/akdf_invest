import base64
import io
from datetime import UTC, datetime, timedelta
from typing import Any

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import cli
from app.core import clock
from app.core.config import Settings
from app.modules.audit.models import AuditLog
from app.modules.auth.models import BackupCode, SecondFactor
from app.modules.auth.one_time_codes import code_for, step_at
from app.modules.rules.models import FundProfile
from tests.api.auth_helpers import CLIENT, PASSWORD
from tests.api.conftest import StaffLogin

BASE = "/api/v1/auth"
STEP = f"{BASE}/second-step"
EMAIL = "analyst@example.test"
NOW = datetime(2026, 12, 26, 9, 0, tzinfo=UTC)


class Clock:
    def __init__(self) -> None:
        self.now = NOW

    def move(self, **delta: int) -> None:
        self.now += timedelta(**delta)


@pytest.fixture
def time(monkeypatch: pytest.MonkeyPatch) -> Clock:
    fake = Clock()
    monkeypatch.setattr(clock, "utc_now", lambda: fake.now)
    return fake


def post(client: TestClient, path: str, **body: str) -> Any:
    return client.post(path, json=body, headers=CLIENT)


def app_code(secret: str) -> str:
    return code_for(base64.b32decode(secret), step_at(clock.utc_now()))


def connect(client: TestClient) -> tuple[str, list[str]]:
    secret = post(client, f"{STEP}/start", password=PASSWORD).json()["secret"]
    response = post(client, f"{STEP}/confirm", code=app_code(secret))
    assert response.status_code == 200
    return secret, response.json()["codes"]


def require(session: Session, *roles: str) -> None:
    profile = session.scalars(select(FundProfile).where(FundProfile.is_active)).one()
    profile.config = profile.config | {"second_step_roles": list(roles)}
    session.commit()


def actions(session: Session) -> list[str]:
    session.expire_all()
    return list(session.scalars(select(AuditLog.action).order_by(AuditLog.created_at)))


def test_connecting_and_signing_in_with_a_code(
    analyst: TestClient, client: TestClient, time: Clock, db_session: Session
) -> None:
    off = analyst.get(STEP).json()
    secret, codes = connect(analyst)
    on = analyst.get(STEP).json()
    time.move(seconds=30)
    password = post(client, f"{BASE}/login", email=EMAIL, password=PASSWORD)
    closed = client.get(f"{BASE}/me")
    token = password.json()["second_step"]["token"]
    entered = post(client, f"{BASE}/login/code", token=token, code=app_code(secret))
    repeated = post(client, f"{BASE}/login/code", token=token, code=codes[0])

    assert off == {"enabled": False, "required": False, "enabled_at": None, "codes_left": 0}
    assert (on["enabled"], on["codes_left"], len(set(codes))) == (True, 10, 10)
    assert password.json()["user"] is None
    assert "set-cookie" not in password.headers
    assert closed.status_code == 401
    assert entered.json()["user"]["email"] == EMAIL
    assert client.get(f"{BASE}/me").status_code == 200
    assert repeated.json()["error"]["code"] == "auth.code_invalid"
    stored = db_session.scalars(select(SecondFactor)).one()
    assert secret not in stored.salt
    assert "auth.second_step_enabled" in actions(db_session)


def test_a_backup_code_replaces_the_app_once(
    analyst: TestClient, client: TestClient, time: Clock, db_session: Session
) -> None:
    _, codes = connect(analyst)
    time.move(minutes=1)
    answers = []
    for _ in range(2):
        first = post(client, f"{BASE}/login", email=EMAIL, password=PASSWORD).json()
        token = first["second_step"]["token"]
        answers.append(post(client, f"{BASE}/login/code", token=token, code=codes[3]).status_code)

    assert answers == [200, 401]
    assert client.get(STEP).json()["codes_left"] == 9
    assert "auth.backup_code_used" in actions(db_session)


def test_the_time_to_enter_a_code_is_limited(
    analyst: TestClient, client: TestClient, time: Clock
) -> None:
    secret, _ = connect(analyst)
    token = post(client, f"{BASE}/login", email=EMAIL, password=PASSWORD).json()["second_step"][
        "token"
    ]
    time.move(minutes=6)
    late = post(client, f"{BASE}/login/code", token=token, code=app_code(secret))

    assert late.json()["error"]["code"] == "auth.code_invalid"


def test_connecting_needs_the_password_and_a_right_code(analyst: TestClient, time: Clock) -> None:
    wrong_password = post(analyst, f"{STEP}/start", password="wrong-password")
    early = post(analyst, f"{STEP}/confirm", code="123456")
    secret = post(analyst, f"{STEP}/start", password=PASSWORD).json()["secret"]
    wrong_code = post(analyst, f"{STEP}/confirm", code="000000")
    time.move(minutes=1)
    assert post(analyst, f"{STEP}/confirm", code=app_code(secret)).status_code == 200
    again = post(analyst, f"{STEP}/start", password=PASSWORD)

    assert wrong_password.json()["error"]["code"] == "auth.invalid_credentials"
    assert early.json()["error"]["code"] == "auth.code_invalid"
    assert wrong_code.json()["error"]["code"] == "auth.code_invalid"
    assert again.json()["error"]["code"] == "auth.second_step_enabled"


def test_connecting_closes_other_sessions(
    analyst: TestClient, client: TestClient, time: Clock
) -> None:
    post(client, f"{BASE}/login", email=EMAIL, password=PASSWORD)
    time.move(seconds=30)
    connect(analyst)

    assert post(client, f"{BASE}/refresh").status_code == 401
    assert post(analyst, f"{BASE}/refresh").status_code == 200


def test_new_codes_replace_the_old_ones(
    analyst: TestClient, time: Clock, db_session: Session
) -> None:
    secret, old = connect(analyst)
    time.move(seconds=30)
    fresh = post(analyst, f"{STEP}/codes", code=app_code(secret)).json()["codes"]
    refused = post(analyst, f"{STEP}/codes", code=old[0])

    assert set(fresh).isdisjoint(old)
    assert refused.status_code == 401
    assert len(db_session.scalars(select(BackupCode)).all()) == 10


def test_disabling_needs_the_password_and_a_code(analyst: TestClient, time: Clock) -> None:
    secret, _ = connect(analyst)
    time.move(seconds=30)
    code = app_code(secret)
    no_password = post(analyst, f"{STEP}/disable", password="wrong-password", code=code)
    done = post(analyst, f"{STEP}/disable", password=PASSWORD, code=code)

    assert no_password.status_code == 401
    assert done.status_code == 204
    assert analyst.get(STEP).json()["enabled"] is False


def test_a_role_with_a_required_step_sees_only_the_connect_screen(
    analyst: TestClient, client: TestClient, time: Clock, db_session: Session
) -> None:
    require(db_session, "analyst")
    before = analyst.get("/api/v1/applications").status_code
    entered = post(client, f"{BASE}/login", email=EMAIL, password=PASSWORD).json()
    me = client.get(f"{BASE}/me").json()
    closed = client.get("/api/v1/applications")
    profile = client.patch("/api/v1/users/me", json={"full_name": "Имя"}, headers=CLIENT)
    status = client.get(STEP).json()
    secret, _ = connect(client)
    opened = client.get("/api/v1/applications").status_code
    time.move(seconds=30)
    kept = post(client, f"{STEP}/disable", password=PASSWORD, code=app_code(secret))

    assert before == 200
    assert (entered["second_step"], entered["second_step_required"]) == (None, True)
    assert me["second_step_required"] is True
    assert (closed.status_code, closed.json()["error"]["code"]) == (
        403,
        "auth.second_step_required",
    )
    assert profile.status_code == 403
    assert status["required"] is True
    assert opened == 200
    assert client.get(f"{BASE}/me").json()["second_step_required"] is False
    assert kept.json()["error"]["code"] == "auth.second_step_required"


def test_the_requirement_reaches_open_sessions_and_can_be_lifted(
    analyst: TestClient, db_session: Session
) -> None:
    require(db_session, "analyst", "board")
    refreshed = post(analyst, f"{BASE}/refresh").json()
    closed = analyst.get("/api/v1/applications").status_code
    require(db_session)
    lifted = analyst.get("/api/v1/applications").status_code

    assert refreshed["second_step_required"] is True
    assert (closed, lifted) == (403, 200)


def test_an_admin_resets_the_second_step(
    analyst: TestClient,
    client: TestClient,
    staff_login: StaffLogin,
    time: Clock,
    db_session: Session,
) -> None:
    connect(analyst)
    time.move(seconds=30)
    admin = staff_login("admin", "admin@example.test")
    listed = {user["email"]: user for user in admin.get("/api/v1/admin/users").json()["items"]}
    target = listed[EMAIL]["id"]
    url = f"/api/v1/admin/users/{target}/second-step/reset"
    foreign = post(analyst, url)
    done = post(admin, url)
    again = post(admin, url)
    entered = post(client, f"{BASE}/login", email=EMAIL, password=PASSWORD).json()

    assert (listed[EMAIL]["second_step"], listed["admin@example.test"]["second_step"]) == (
        True,
        False,
    )
    assert foreign.status_code == 403
    assert done.status_code == 204
    assert again.status_code == 404
    assert post(analyst, f"{BASE}/refresh").status_code == 401
    assert entered["user"]["email"] == EMAIL
    assert "user.second_step_reset" in actions(db_session)


def test_the_server_command_helps_the_last_admin(
    analyst: TestClient,
    client: TestClient,
    time: Clock,
    settings: Settings,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    connect(analyst)
    monkeypatch.setattr(cli, "get_settings", lambda: settings)
    output = io.StringIO()
    code = cli.main(["reset-second-step", "--email", EMAIL], stdout=output)
    unknown = cli.main(["reset-second-step", "--email", "no@example.test"], stdout=io.StringIO())

    assert time.now == NOW
    assert (code, unknown) == (0, 1)
    assert EMAIL in output.getvalue()
    assert post(client, f"{BASE}/login", email=EMAIL, password=PASSWORD).json()["user"]


def test_the_profile_rejects_repeated_and_unknown_roles(
    app: FastAPI, staff_login: StaffLogin
) -> None:
    admin = staff_login("admin", "admin@example.test")
    profile = admin.get("/api/v1/admin/fund-profile").json()
    body = {key: profile[key] for key in ("version", "name", "config", "rules_text")}

    def save(roles: list[str]) -> int:
        config = body["config"] | {"second_step_roles": roles}
        response = admin.put(
            "/api/v1/admin/fund-profile", json=body | {"config": config}, headers=CLIENT
        )
        return response.status_code

    assert app.title
    assert profile["config"]["second_step_roles"] == []
    assert save(["admin", "admin"]) == 422
    assert save(["applicant"]) == 422
    assert save(["admin", "board"]) == 200

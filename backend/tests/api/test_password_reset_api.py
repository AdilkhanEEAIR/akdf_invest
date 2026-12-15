from datetime import timedelta
from urllib.parse import parse_qs, urlparse
from uuid import UUID, uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core import clock
from app.core.config import Settings
from app.modules.auth import password_reset
from app.modules.auth.models import PasswordResetToken
from app.modules.auth.password_reset import request_reset
from app.modules.users.models import User, UserRole
from tests.api.auth_helpers import CLIENT, PASSWORD, register
from tests.api.conftest import StaffLogin
from tests.api.test_admin_api import actions
from tests.factories import make_staff

FORGOT = "/api/v1/auth/password/forgot"
RESET = "/api/v1/auth/password/reset"
NEW_PASSWORD = "brand-new-password-1"
OWNER = "owner@example.test"


@pytest.fixture
def admin(staff_login: StaffLogin) -> TestClient:
    return staff_login("admin", "admin@example.test")


def user_id(session: Session, email: str) -> UUID:
    session.expire_all()
    return session.scalars(select(User.id).where(User.email == email)).one()


def issue(admin: TestClient, target: UUID) -> dict[str, str]:
    response = admin.post(f"/api/v1/admin/users/{target}/reset-link", headers=CLIENT)
    assert response.status_code == 200
    body: dict[str, str] = response.json()
    return body


def token_of(url: str) -> str:
    return parse_qs(urlparse(url).query)["token"][0]


def reset(client: TestClient, token: str, password: str = NEW_PASSWORD) -> tuple[int, str]:
    response = client.post(RESET, json={"token": token, "new_password": password}, headers=CLIENT)
    code = response.json()["error"]["code"] if response.content else ""
    return response.status_code, code


def login(client: TestClient, password: str) -> int:
    response = client.post(
        "/api/v1/auth/login", json={"email": OWNER, "password": password}, headers=CLIENT
    )
    return response.status_code


def test_forgot_answers_the_same_for_any_email(client: TestClient, db_session: Session) -> None:
    register(client)

    known = client.post(FORGOT, json={"email": OWNER}, headers=CLIENT)
    unknown = client.post(FORGOT, json={"email": "nobody@example.test"}, headers=CLIENT)

    assert (known.status_code, known.content) == (202, b"")
    assert (unknown.status_code, unknown.content) == (202, b"")
    owners = db_session.scalars(select(PasswordResetToken.user_id)).all()
    assert owners == [user_id(db_session, OWNER)]


def test_a_link_sets_a_new_password_once_and_ends_sessions(
    client: TestClient, admin: TestClient, db_session: Session
) -> None:
    register(client)

    link = issue(admin, user_id(db_session, OWNER))
    first = reset(client, token_of(link["reset_url"]))
    second = reset(client, token_of(link["reset_url"]))

    assert link["reset_url"].startswith("http://localhost:3000/ru/password/reset?token=")
    assert first == (204, "")
    assert second == (400, "auth.token_invalid")
    assert client.post("/api/v1/auth/refresh", headers=CLIENT).status_code == 401
    assert login(client, PASSWORD) == 401
    assert login(client, NEW_PASSWORD) == 200
    logged = actions(db_session)
    assert "user.reset_link_issued" in logged
    assert "auth.password_reset" in logged


def test_old_expired_and_unknown_links_fail(
    client: TestClient, admin: TestClient, db_session: Session
) -> None:
    register(client)
    owner = user_id(db_session, OWNER)
    older = token_of(issue(admin, owner)["reset_url"])
    newer = token_of(issue(admin, owner)["reset_url"])
    db_session.execute(
        update(PasswordResetToken)
        .where(PasswordResetToken.used_at.is_(None))
        .values(expires_at=clock.utc_now() - timedelta(minutes=1))
    )
    db_session.commit()

    assert reset(client, older) == (400, "auth.token_invalid")
    assert reset(client, newer) == (400, "auth.token_invalid")
    assert reset(client, "made-up") == (400, "auth.token_invalid")
    assert reset(client, newer, "short")[0] == 422


def test_admin_cannot_link_themselves_or_a_missing_user(
    admin: TestClient, db_session: Session
) -> None:
    own = admin.post(
        f"/api/v1/admin/users/{user_id(db_session, 'admin@example.test')}/reset-link",
        headers=CLIENT,
    )
    missing = admin.post(f"/api/v1/admin/users/{uuid4()}/reset-link", headers=CLIENT)

    assert own.status_code == 403
    assert missing.status_code == 404


class Recorder:
    def __init__(self) -> None:
        self.events: list[tuple[str, dict[str, str]]] = []

    def info(self, event: str, **fields: str) -> None:
        self.events.append((event, fields))


def test_the_link_reaches_the_log_only_in_development(
    db_session: Session, settings: Settings, monkeypatch: pytest.MonkeyPatch
) -> None:
    make_staff(db_session, UserRole.ANALYST)
    db_session.commit()
    recorder = Recorder()
    monkeypatch.setattr(password_reset, "logger", recorder)

    request_reset(db_session, settings, "analyst@example.test")
    quiet = len(recorder.events)
    request_reset(
        db_session, settings.model_copy(update={"app_env": "development"}), "analyst@example.test"
    )

    assert quiet == 0
    assert [event for event, _ in recorder.events] == ["auth.password_reset_link"]
    url = recorder.events[0][1]["reset_url"]
    assert url.startswith("http://localhost:3000/ru/password/reset?token=")

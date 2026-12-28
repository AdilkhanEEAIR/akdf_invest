from datetime import UTC, date, datetime, timedelta
from typing import Any

import pytest
from pydantic import ValidationError
from sqlalchemy.orm import Session

from app.core import clock
from app.core.config import Settings
from app.core.errors import AppError
from app.core.security import decode_access_token, hash_opaque_token
from app.modules.auth.public import (
    AuthService,
    AuthSession,
    RegistrationRequest,
    StaffUserCreate,
)
from app.modules.auth.repository import RefreshTokenRepository
from app.modules.users.repository import UserRepository
from tests.factories import BISHKEK_REGION_ID

PASSWORD = "correct-horse-battery"


def registration(email: str = "Owner@Example.Test", inn: str = "01234567890123") -> dict[str, Any]:
    return {
        "user": {"email": email, "password": PASSWORD, "full_name": "Асель Токтогулова"},
        "organization": {
            "legal_name": "ОсОО «Ала-Тоо Агро»",
            "legal_form": "llc",
            "inn": inn,
            "registration_date": date(2019, 3, 14).isoformat(),
            "region_id": str(BISHKEK_REGION_ID),
            "address": "Бишкек, ул. Примерная, 1",
            "director_full_name": "Токтогулова Асель",
            "contact_phone": "+996555000111",
            "contact_email": "office@example.test",
            "employees_count": 25,
        },
    }


@pytest.fixture
def service(db_session: Session, settings: Settings) -> AuthService:
    return AuthService(db_session, settings)


def register(service: AuthService, **overrides: str) -> None:
    service.register(RegistrationRequest.model_validate(registration(**overrides)), "pytest")


def enter(service: AuthService, email: str) -> AuthSession:
    session = service.login(email, PASSWORD, None)
    assert isinstance(session, AuthSession)
    return session


def test_registration_creates_applicant_with_organization_and_session(
    service: AuthService, settings: Settings
) -> None:
    result = service.register(RegistrationRequest.model_validate(registration()), "pytest")

    assert result.user.email == "owner@example.test"
    assert result.user.role == "applicant"
    assert result.organization is not None
    assert result.user.organization_id == result.organization.id
    claims = decode_access_token(result.access_token, settings)
    assert claims is not None
    assert claims.sub == result.user.id
    assert claims.org == result.organization.id


def test_registration_reports_every_taken_field(service: AuthService) -> None:
    register(service)

    with pytest.raises(AppError) as error:
        register(service, email="OWNER@example.test")

    assert error.value.code == "resource.conflict"
    assert error.value.details is not None
    assert [detail.field for detail in error.value.details] == ["user.email", "organization.inn"]


@pytest.mark.parametrize(
    ("section", "field", "value"),
    [
        ("user", "password", "short"),
        ("user", "email", "not-an-email"),
    ],
)
def test_registration_rejects_invalid_fields(section: str, field: str, value: str) -> None:
    payload = registration()
    payload[section][field] = value

    with pytest.raises(ValidationError) as error:
        RegistrationRequest.model_validate(payload)

    assert error.value.errors()[0]["loc"][:2] == (section, field)


def test_login_succeeds_and_records_the_time(
    service: AuthService, db_session: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    register(service)
    moment = datetime(2026, 12, 12, 9, 0, tzinfo=UTC)
    monkeypatch.setattr(clock, "utc_now", lambda: moment)

    result = enter(service, " owner@EXAMPLE.test")

    user = UserRepository(db_session).get(result.user.id)
    assert user is not None
    assert user.last_login_at == moment


@pytest.mark.parametrize(
    ("email", "password"),
    [("owner@example.test", "wrong-password"), ("nobody@example.test", PASSWORD)],
)
def test_login_rejects_bad_credentials_with_one_code(
    service: AuthService, email: str, password: str
) -> None:
    register(service)

    with pytest.raises(AppError) as error:
        service.login(email, password, None)

    assert (error.value.code, error.value.status_code) == ("auth.invalid_credentials", 401)


def test_disabled_user_cannot_log_in(service: AuthService, db_session: Session) -> None:
    register(service)
    user = UserRepository(db_session).get_by_email("owner@example.test")
    assert user is not None
    user.is_active = False
    db_session.commit()

    with pytest.raises(AppError) as error:
        service.login("owner@example.test", PASSWORD, None)

    assert error.value.code == "auth.account_disabled"


def test_refresh_rotates_the_token(service: AuthService, db_session: Session) -> None:
    register(service)
    first = enter(service, "owner@example.test")

    second = service.refresh(first.refresh_token, "pytest")

    tokens = RefreshTokenRepository(db_session)
    old = tokens.get_by_hash(hash_opaque_token(first.refresh_token))
    new = tokens.get_by_hash(hash_opaque_token(second.refresh_token))
    assert old is not None
    assert new is not None
    assert old.revoked_at is not None
    assert old.replaced_by_id == new.id
    assert new.revoked_at is None


def test_reusing_a_revoked_token_revokes_every_session(
    service: AuthService, db_session: Session
) -> None:
    register(service)
    first = enter(service, "owner@example.test")
    second = service.refresh(first.refresh_token, None)

    with pytest.raises(AppError) as error:
        service.refresh(first.refresh_token, None)

    assert error.value.code == "auth.unauthenticated"
    current = RefreshTokenRepository(db_session).get_by_hash(
        hash_opaque_token(second.refresh_token)
    )
    assert current is not None
    assert current.revoked_at is not None


def test_expired_or_unknown_refresh_token_is_rejected(
    service: AuthService, settings: Settings, monkeypatch: pytest.MonkeyPatch
) -> None:
    register(service)
    session = enter(service, "owner@example.test")
    later = clock.utc_now() + settings.refresh_token_ttl + timedelta(seconds=1)
    monkeypatch.setattr(clock, "utc_now", lambda: later)

    for raw_token in (session.refresh_token, "unknown-token"):
        with pytest.raises(AppError) as error:
            service.refresh(raw_token, None)
        assert error.value.code == "auth.unauthenticated"


def test_a_session_outlives_an_idle_hour_only_by_the_access_token(
    service: AuthService, settings: Settings, monkeypatch: pytest.MonkeyPatch
) -> None:
    register(service)
    session = enter(service, "owner@example.test")
    started = clock.utc_now()
    lifetime = timedelta(minutes=60 + settings.access_token_ttl_minutes)
    assert settings.refresh_token_ttl == lifetime

    monkeypatch.setattr(clock, "utc_now", lambda: started + timedelta(minutes=70))
    session = service.refresh(session.refresh_token, None)

    monkeypatch.setattr(clock, "utc_now", lambda: started + timedelta(minutes=146))
    with pytest.raises(AppError) as error:
        service.refresh(session.refresh_token, None)
    assert error.value.code == "auth.unauthenticated"


def test_logout_revokes_the_token_and_is_idempotent(service: AuthService) -> None:
    register(service)
    session = enter(service, "owner@example.test")

    service.logout(session.refresh_token)
    service.logout(session.refresh_token)

    with pytest.raises(AppError):
        service.refresh(session.refresh_token, None)


def test_staff_user_is_created_without_organization(service: AuthService) -> None:
    user = service.create_staff_user(
        StaffUserCreate(
            email="analyst@example.test", password=PASSWORD, full_name="Аналитик", role="analyst"
        )
    )

    assert user.role == "analyst"
    assert user.organization_id is None
    assert enter(service, "analyst@example.test").user.id == user.id

from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import clock
from app.core.config import Settings
from app.core.errors import AppError
from app.core.security import hash_opaque_token
from app.modules.auth.code_check import accept_code
from app.modules.auth.models import BackupCode, SecondFactor
from app.modules.auth.one_time_codes import (
    app_secret,
    app_uri,
    clean_code,
    code_for,
    matching_step,
    new_backup_code,
    new_salt,
    secret_text,
    step_at,
)
from app.modules.auth.public import AuthService, StaffUserCreate
from app.modules.users.public import UserRead

RFC_SECRET = b"12345678901234567890"
NOW = datetime(2026, 12, 26, 9, 0, tzinfo=UTC)


@pytest.fixture
def user(db_session: Session, settings: Settings) -> UserRead:
    return AuthService(db_session, settings).create_staff_user(
        StaffUserCreate(
            email="analyst@example.test",
            password="correct-horse-battery",
            full_name="Аналитик Фонда",
            role="analyst",
        )
    )


@pytest.fixture
def secret(db_session: Session, settings: Settings, user: UserRead) -> bytes:
    factor = SecondFactor(user_id=user.id, salt=new_salt(), confirmed_at=NOW)
    db_session.add(factor)
    db_session.commit()
    return app_secret(settings.signing_key(), factor.salt)


def at(monkeypatch: pytest.MonkeyPatch, moment: datetime) -> None:
    monkeypatch.setattr(clock, "utc_now", lambda: moment)


def refusal(session: Session, settings: Settings, user: UserRead, code: str) -> AppError:
    with pytest.raises(AppError) as caught:
        accept_code(session, settings, user, code)
    return caught.value


@pytest.mark.parametrize(
    ("seconds", "expected"),
    [
        (59, "287082"),
        (1111111109, "081804"),
        (1111111111, "050471"),
        (1234567890, "005924"),
        (2000000000, "279037"),
        (20000000000, "353130"),
    ],
)
def test_codes_match_the_examples_of_the_standard(seconds: int, expected: str) -> None:
    assert code_for(RFC_SECRET, seconds // 30) == expected


def test_a_neighbour_code_is_accepted_and_a_distant_one_is_not() -> None:
    step = step_at(NOW)

    assert matching_step(RFC_SECRET, code_for(RFC_SECRET, step - 1), NOW) == step - 1
    assert matching_step(RFC_SECRET, code_for(RFC_SECRET, step + 1), NOW) == step + 1
    assert matching_step(RFC_SECRET, code_for(RFC_SECRET, step - 2), NOW) is None


def test_the_app_key_depends_on_the_server_key() -> None:
    salt = new_salt()

    assert app_secret("first", salt) != app_secret("second", salt)
    assert app_secret("first", salt) == app_secret("first", salt)
    assert len(secret_text(app_secret("first", salt))) == 32
    assert app_uri(RFC_SECRET, "a+b@example.test") == (
        "otpauth://totp/AKDF%20Invest:a%2Bb%40example.test"
        "?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&issuer=AKDF%20Invest"
    )


def test_a_code_works_only_once(
    db_session: Session,
    settings: Settings,
    user: UserRead,
    secret: bytes,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    at(monkeypatch, NOW)
    code = code_for(secret, step_at(NOW))

    first = accept_code(db_session, settings, user, f"{code[:3]} {code[3:]}")
    again = refusal(db_session, settings, user, code)
    earlier = refusal(db_session, settings, user, code_for(secret, step_at(NOW) - 1))
    later = accept_code(db_session, settings, user, code_for(secret, step_at(NOW) + 1))

    assert (first, later) == ("app", "app")
    assert (again.code, again.status_code) == ("auth.code_invalid", 401)
    assert earlier.code == "auth.code_invalid"


def test_a_backup_code_works_only_once(
    db_session: Session, settings: Settings, user: UserRead, secret: bytes
) -> None:
    code = new_backup_code()
    db_session.add(BackupCode(user_id=user.id, code_hash=hash_opaque_token(clean_code(code))))
    db_session.commit()

    assert secret
    assert accept_code(db_session, settings, user, code.lower()) == "backup"
    assert refusal(db_session, settings, user, code).code == "auth.code_invalid"
    stored = db_session.scalars(select(BackupCode)).one()
    assert stored.used_at is not None
    assert clean_code(code) not in stored.code_hash


def test_five_wrong_codes_close_the_second_step_for_a_while(
    db_session: Session,
    settings: Settings,
    user: UserRead,
    secret: bytes,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    at(monkeypatch, NOW)
    for _ in range(5):
        assert refusal(db_session, settings, user, "not-a-code").code == "auth.code_invalid"

    closed = refusal(db_session, settings, user, code_for(secret, step_at(NOW)))
    later = NOW + timedelta(minutes=15, seconds=1)
    at(monkeypatch, later)
    opened = accept_code(db_session, settings, user, code_for(secret, step_at(later)))

    assert (closed.code, closed.status_code) == ("auth.code_locked", 429)
    assert closed.params == {"minutes": 15}
    assert opened == "app"


def test_an_unconfirmed_key_does_not_open_anything(
    db_session: Session, settings: Settings, user: UserRead
) -> None:
    factor = SecondFactor(user_id=user.id, salt=new_salt())
    db_session.add(factor)
    db_session.commit()
    secret = app_secret(settings.signing_key(), factor.salt)

    code = code_for(secret, step_at(clock.utc_now()))
    assert refusal(db_session, settings, user, code).code == "auth.code_invalid"

from datetime import UTC, datetime, timedelta

from sqlalchemy.orm import Session

from app.core.security import hash_opaque_token, new_opaque_token
from app.modules.auth.models import RefreshToken
from app.modules.auth.repository import RefreshTokenRepository
from app.modules.users.models import User, UserRole
from app.modules.users.repository import UserRepository

NOW = datetime(2026, 12, 12, 9, 0, tzinfo=UTC)


def make_user(session: Session, email: str) -> User:
    return UserRepository(session).add(
        User(email=email, password_hash="hash", full_name="Сотрудник", role=UserRole.ANALYST)
    )


def issue(repository: RefreshTokenRepository, user: User) -> RefreshToken:
    return repository.add(
        RefreshToken(
            user_id=user.id,
            token_hash=hash_opaque_token(new_opaque_token()),
            expires_at=NOW + timedelta(days=14),
        )
    )


def test_token_is_found_by_hash_and_usable_until_expiry(db_session: Session) -> None:
    repository = RefreshTokenRepository(db_session)
    token = issue(repository, make_user(db_session, "a@example.test"))

    assert repository.get_by_hash(token.token_hash) is token
    assert repository.get_by_hash("0" * 64) is None
    assert token.is_usable_at(NOW)
    assert not token.is_usable_at(NOW + timedelta(days=14))


def test_revoked_token_points_to_its_replacement(db_session: Session) -> None:
    repository = RefreshTokenRepository(db_session)
    user = make_user(db_session, "a@example.test")
    old, new = issue(repository, user), issue(repository, user)

    repository.revoke(old, NOW, replaced_by=new)

    assert old.revoked_at == NOW
    assert old.replaced_by_id == new.id
    assert not old.is_usable_at(NOW)


def test_revoke_all_affects_only_active_tokens_of_one_user(db_session: Session) -> None:
    repository = RefreshTokenRepository(db_session)
    user = make_user(db_session, "a@example.test")
    other = make_user(db_session, "b@example.test")
    already_revoked = issue(repository, user)
    repository.revoke(already_revoked, NOW - timedelta(days=1))
    active = [issue(repository, user), issue(repository, user)]
    foreign = issue(repository, other)

    assert repository.revoke_all_for_user(user.id, NOW) == 2
    assert all(token.revoked_at == NOW for token in active)
    assert already_revoked.revoked_at == NOW - timedelta(days=1)
    assert foreign.revoked_at is None

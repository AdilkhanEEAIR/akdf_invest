from collections.abc import Iterable, Sequence
from datetime import datetime
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.modules.users.models import User, UserRole
from app.modules.users.repository import UserRepository
from app.modules.users.schemas import NewUser, ProfileUpdate, UserCredentials, UserRead


def email_taken(session: Session, email: str) -> bool:
    return UserRepository(session).email_exists(email)


def organization_has_users(session: Session, organization_id: UUID) -> bool:
    query = select(User.id).where(User.organization_id == organization_id)
    return session.scalars(query).first() is not None


def create_user(session: Session, data: NewUser) -> UserRead:
    user = UserRepository(session).add(User(**data.model_dump()))
    return UserRead.model_validate(user)


def get_user(session: Session, user_id: UUID) -> UserRead | None:
    user = UserRepository(session).get(user_id)
    return UserRead.model_validate(user) if user else None


def get_credentials(session: Session, email: str) -> UserCredentials | None:
    user = UserRepository(session).get_by_email(email)
    return UserCredentials.model_validate(user) if user else None


def record_login(session: Session, user_id: UUID, at: datetime) -> None:
    user = UserRepository(session).get(user_id)
    if user is not None:
        user.last_login_at = at
        session.flush()


def get_credentials_by_id(session: Session, user_id: UUID) -> UserCredentials | None:
    user = UserRepository(session).get(user_id)
    return UserCredentials.model_validate(user) if user else None


def update_profile(session: Session, user_id: UUID, changes: ProfileUpdate) -> UserRead:
    user = UserRepository(session).get(user_id)
    if user is None:
        raise AppError("resource.not_found", 404)
    for field, value in changes.model_dump(exclude_unset=True).items():
        if value is None:
            continue
        setattr(user, field, value)
    session.flush()
    return UserRead.model_validate(user)


def set_password_hash(session: Session, user_id: UUID, password_hash: str) -> None:
    user = UserRepository(session).get(user_id)
    if user is None:
        raise AppError("resource.not_found", 404)
    user.password_hash = password_hash
    session.flush()


def analyst_ids(session: Session) -> list[UUID]:
    return UserRepository(session).active_ids(UserRole.ANALYST)


def active_staff(session: Session, roles: Sequence[UserRole]) -> list[UserRead]:
    query = (
        select(User).where(User.role.in_(roles), User.is_active.is_(True)).order_by(User.full_name)
    )
    return [UserRead.model_validate(row) for row in session.scalars(query)]


def experts(session: Session) -> list[UserRead]:
    return active_staff(session, (UserRole.EXPERT,))


def full_names(session: Session, user_ids: Iterable[UUID]) -> dict[UUID, str]:
    return UserRepository(session).full_names(set(user_ids))

from datetime import datetime
from uuid import UUID

from sqlalchemy.orm import Session

from app.modules.users.models import User
from app.modules.users.repository import UserRepository
from app.modules.users.schemas import NewUser, UserCredentials, UserRead


def email_taken(session: Session, email: str) -> bool:
    return UserRepository(session).email_exists(email)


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

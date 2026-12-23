from uuid import UUID

from sqlalchemy import exists, select
from sqlalchemy.orm import Session

from app.modules.users.models import User, UserRole, normalize_email


class UserRepository:
    def __init__(self, session: Session) -> None:
        self.session = session

    def add(self, user: User) -> User:
        self.session.add(user)
        self.session.flush()
        return user

    def get(self, user_id: UUID) -> User | None:
        return self.session.get(User, user_id)

    def get_by_email(self, email: str) -> User | None:
        query = select(User).where(User.email == normalize_email(email))
        return self.session.scalars(query).first()

    def email_exists(self, email: str) -> bool:
        query = select(exists().where(User.email == normalize_email(email)))
        return bool(self.session.scalar(query))

    def active_ids(self, role: UserRole) -> list[UUID]:
        query = select(User.id).where(User.role == role, User.is_active)
        return list(self.session.scalars(query))

    def full_names(self, user_ids: set[UUID]) -> dict[UUID, str]:
        if not user_ids:
            return {}
        query = select(User.id, User.full_name).where(User.id.in_(user_ids))
        return dict(self.session.execute(query).all())

from uuid import UUID

from sqlalchemy import Select, func, select, update
from sqlalchemy.orm import Session

from app.modules.users.models import Notification, User


class NotificationRepository:
    def __init__(self, session: Session) -> None:
        self.session = session

    def add_many(self, notifications: list[Notification]) -> None:
        self.session.add_all(notifications)
        self.session.flush()

    def _for_user(self, user_id: UUID, *, unread_only: bool) -> Select[Notification]:
        query = select(Notification).where(Notification.user_id == user_id)
        return query.where(Notification.is_read.is_(False)) if unread_only else query

    def count(self, user_id: UUID, *, unread_only: bool) -> int:
        query = self._for_user(user_id, unread_only=unread_only).subquery()
        return self.session.scalar(select(func.count()).select_from(query)) or 0

    def page(
        self, user_id: UUID, *, unread_only: bool, offset: int, limit: int
    ) -> list[Notification]:
        query = (
            self._for_user(user_id, unread_only=unread_only)
            .order_by(Notification.created_at.desc(), Notification.id)
            .offset(offset)
            .limit(limit)
        )
        return list(self.session.scalars(query))

    def get_for_user(self, user_id: UUID, notification_id: UUID) -> Notification | None:
        notification = self.session.get(Notification, notification_id)
        return notification if notification and notification.user_id == user_id else None

    def mark_all_read(self, user_id: UUID) -> None:
        self.session.execute(
            update(Notification)
            .where(Notification.user_id == user_id, Notification.is_read.is_(False))
            .values(is_read=True)
        )

    def active_ids(
        self, *, role: str | None = None, organization_id: UUID | None = None
    ) -> list[UUID]:
        query = select(User.id).where(User.is_active.is_(True))
        if role is not None:
            query = query.where(User.role == role)
        if organization_id is not None:
            query = query.where(User.organization_id == organization_id)
        return list(self.session.scalars(query))

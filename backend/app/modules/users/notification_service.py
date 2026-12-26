from collections.abc import Iterable
from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.core.pagination import PageParams
from app.modules.users.mail import mail_notification
from app.modules.users.models import Notification, NotificationType, UserRole
from app.modules.users.notification_repository import NotificationRepository
from app.modules.users.replacing import substitutes_of
from app.modules.users.repository import UserRepository

ONLY_IN_PERSON = frozenset({NotificationType.SENT_TO_COMMITTEE})


class NotificationRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    type: NotificationType
    application_id: UUID | None
    params: dict[str, Any]
    is_read: bool
    created_at: datetime


class NotificationPage(BaseModel):
    items: list[NotificationRead]
    page: int
    page_size: int
    total: int
    unread_total: int


def _copies(session: Session, recipients: list[UUID]) -> dict[UUID, str]:
    substitutes = substitutes_of(session, recipients)
    names = UserRepository(session).full_names(set(substitutes))
    return {
        substitute: names[absent]
        for absent, substitute in substitutes.items()
        if substitute not in recipients
    }


def notify(
    session: Session,
    user_ids: Iterable[UUID | None],
    kind: NotificationType,
    application_id: UUID | None,
    params: dict[str, Any] | None = None,
) -> None:
    recipients = list(dict.fromkeys(user_id for user_id in user_ids if user_id is not None))
    copies = {} if kind in ONLY_IN_PERSON else _copies(session, recipients)
    addressed = [(user_id, params or {}) for user_id in recipients] + [
        (user_id, {**(params or {}), "instead_of": name}) for user_id, name in copies.items()
    ]
    NotificationRepository(session).add_many(
        [
            Notification(user_id=user_id, type=kind, application_id=application_id, params=values)
            for user_id, values in addressed
        ]
    )
    if application_id is not None:
        number = str((params or {}).get("number", ""))
        mail_notification(session, recipients, kind, (application_id, number))


def was_notified(
    session: Session,
    application_id: UUID,
    kind: NotificationType,
    since: datetime | None = None,
) -> bool:
    query = select(Notification.id).where(
        Notification.application_id == application_id, Notification.type == kind
    )
    if since is not None:
        query = query.where(Notification.created_at >= since)
    return session.scalars(query).first() is not None


def staff_ids(session: Session, role: UserRole) -> list[UUID]:
    return NotificationRepository(session).active_ids(role=role)


def organization_user_ids(session: Session, organization_id: UUID) -> list[UUID]:
    return NotificationRepository(session).active_ids(organization_id=organization_id)


def list_notifications(
    session: Session, user_id: UUID, params: PageParams, *, unread_only: bool
) -> NotificationPage:
    repository = NotificationRepository(session)
    items = repository.page(
        user_id, unread_only=unread_only, offset=params.offset, limit=params.page_size
    )
    return NotificationPage(
        items=[NotificationRead.model_validate(item) for item in items],
        page=params.page,
        page_size=params.page_size,
        total=repository.count(user_id, unread_only=unread_only),
        unread_total=repository.count(user_id, unread_only=True),
    )


def mark_read(session: Session, user_id: UUID, notification_id: UUID) -> None:
    notification = NotificationRepository(session).get_for_user(user_id, notification_id)
    if notification is None:
        raise AppError("resource.not_found", 404)
    notification.is_read = True
    session.commit()


def mark_all_read(session: Session, user_id: UUID) -> None:
    NotificationRepository(session).mark_all_read(user_id)
    session.commit()

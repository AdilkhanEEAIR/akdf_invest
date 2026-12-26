from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Any
from uuid import UUID

from sqlalchemy.orm import Session

from app.core import clock
from app.core.config import MailMode
from app.core.jobs.public import NewJob, enqueue
from app.modules.users.models import (
    MailStatus,
    MailTemplate,
    NotificationType,
    OutboxMessage,
    User,
    UserRole,
)

MAIL_SEND = "mail.send"
RETRY_MINUTES = (1, 5, 30, 120)
MAX_ATTEMPTS = len(RETRY_MINUTES) + 1
BY_NOTIFICATION = {
    NotificationType.INFO_REQUESTED: MailTemplate.INFO_REQUEST,
    NotificationType.APPROVED: MailTemplate.DECISION,
    NotificationType.REJECTED: MailTemplate.DECISION,
}
_mode: list[MailMode] = ["off"]


@dataclass(frozen=True)
class Letter:
    template: MailTemplate
    path: str
    number: str = ""


def configure_mail(mode: MailMode) -> None:
    _mode[:] = [mode]


def current_mode() -> MailMode:
    return _mode[0]


def application_letter(template: MailTemplate, application_id: UUID, number: str) -> Letter:
    return Letter(template, f"/applicant/applications/{application_id}", number)


def schedule(session: Session, message: OutboxMessage, run_after: datetime | None = None) -> None:
    enqueue(
        session,
        NewJob(
            kind=MAIL_SEND,
            payload={"message_id": str(message.id)},
            max_attempts=1,
            dedupe_key=f"{MAIL_SEND}:{message.id}:{message.attempts}",
            run_after=run_after,
        ),
    )


def queue_mail(session: Session, user_id: UUID, letter: Letter) -> OutboxMessage | None:
    user = session.get(User, user_id)
    if user is None or not user.is_active or letter.template in user.muted_emails:
        return None
    enabled = current_mode() != "off"
    data: dict[str, Any] = {"path": f"/{user.locale}{letter.path}", "number": letter.number}
    message = OutboxMessage(
        user_id=user.id,
        address=user.email,
        template=letter.template,
        locale=user.locale,
        data=data if enabled else None,
        status=MailStatus.QUEUED if enabled else MailStatus.OFF,
        attempts=0,
    )
    session.add(message)
    session.flush()
    if enabled:
        schedule(session, message)
    return message


def mail_notification(
    session: Session, user_ids: list[UUID], kind: NotificationType, letter_for: tuple[UUID, str]
) -> None:
    template = BY_NOTIFICATION.get(kind)
    if template is None:
        return
    for user_id in user_ids:
        user = session.get(User, user_id)
        if user is not None and user.role == UserRole.APPLICANT:
            queue_mail(session, user_id, application_letter(template, *letter_for))


def next_attempt(attempts: int) -> datetime | None:
    if attempts >= MAX_ATTEMPTS:
        return None
    return clock.utc_now() + timedelta(minutes=RETRY_MINUTES[attempts - 1])

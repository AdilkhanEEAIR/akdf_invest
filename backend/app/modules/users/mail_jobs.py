import smtplib
from email.message import EmailMessage
from typing import Any
from uuid import UUID

import structlog
from sqlalchemy.orm import Session

from app.core import clock
from app.core.config import Settings
from app.core.jobs.public import Job, JobRegistry, PermanentJobError
from app.modules.users.mail import MAIL_SEND, next_attempt, schedule
from app.modules.users.mail_text import build_email
from app.modules.users.models import MailStatus, OutboxMessage

TIMEOUT_SECONDS = 20

logger = structlog.get_logger()


def _to_file(settings: Settings, message: OutboxMessage, email: EmailMessage) -> None:
    settings.mail_dir.mkdir(parents=True, exist_ok=True)
    name = f"{message.created_at:%Y%m%d-%H%M%S}-{message.template}-{message.id.hex[:8]}.eml"
    (settings.mail_dir / name).write_bytes(email.as_bytes())


def _to_server(settings: Settings, email: EmailMessage) -> None:
    connection = smtplib.SMTP_SSL if settings.smtp_tls == "ssl" else smtplib.SMTP
    with connection(settings.smtp_host, settings.smtp_port, timeout=TIMEOUT_SECONDS) as server:
        if settings.smtp_tls == "starttls":
            server.starttls()
        if settings.smtp_user and settings.smtp_password:
            server.login(settings.smtp_user, settings.smtp_password.get_secret_value())
        server.send_message(email)


def _finish(message: OutboxMessage, status: MailStatus, error: str | None = None) -> None:
    message.status = status
    message.error = error
    message.data = None


def send_message(session: Session, settings: Settings, message: OutboxMessage) -> None:
    if message.status != MailStatus.QUEUED:
        return
    if settings.mail_mode == "off":
        _finish(message, MailStatus.OFF)
        return
    message.attempts += 1
    try:
        email = build_email(message, settings.mail_from, settings.frontend_url)
        if settings.mail_mode == "file":
            _to_file(settings, message, email)
        else:
            _to_server(settings, email)
    except (OSError, smtplib.SMTPException) as error:
        reason = type(error).__name__
        logger.warning("mail.failed", message_id=str(message.id), error=reason)
        run_after = next_attempt(message.attempts)
        if run_after is None:
            _finish(message, MailStatus.FAILED, reason)
        else:
            message.error = reason
            schedule(session, message, run_after)
        return
    _finish(message, MailStatus.SENT)
    message.sent_at = clock.utc_now()


def register_jobs(registry: JobRegistry, settings: Settings) -> None:
    def send(session: Session, job: Job) -> dict[str, Any]:
        message = session.get(OutboxMessage, UUID(str(job.payload["message_id"])))
        if message is None:
            raise PermanentJobError("resource.not_found")
        send_message(session, settings, message)
        session.commit()
        return {"status": message.status, "attempts": message.attempts}

    registry.register(MAIL_SEND, send)

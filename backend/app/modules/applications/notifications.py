from uuid import UUID

from sqlalchemy.orm import Session

from app.modules.applications.models import Application, ApplicationStatus
from app.modules.users.public import (
    NotificationType,
    UserRole,
    notify,
    organization_user_ids,
    staff_ids,
)


def _applicants(session: Session, application: Application) -> list[UUID]:
    return organization_user_ids(session, application.organization_id)


def notify_event(
    session: Session,
    application: Application,
    kind: NotificationType,
    *,
    board_too: bool = False,
) -> None:
    recipients: list[UUID | None]
    match kind:
        case NotificationType.SUBMITTED:
            recipients = [
                *_applicants(session, application),
                *staff_ids(session, UserRole.ANALYST),
            ]
        case NotificationType.READY_FOR_REVIEW:
            recipients = list(staff_ids(session, UserRole.ANALYST))
        case NotificationType.INFO_REQUESTED | NotificationType.INFO_REQUEST_CANCELLED:
            recipients = list(_applicants(session, application))
        case (
            NotificationType.INFO_ANSWERED
            | NotificationType.DEADLINE_APPROACHING
            | NotificationType.RETURNED
        ):
            recipients = [application.assigned_analyst_id]
        case NotificationType.SENT_TO_COMMITTEE:
            recipients = list(staff_ids(session, UserRole.BOARD))
        case NotificationType.APPROVED | NotificationType.REJECTED:
            recipients = [*_applicants(session, application), application.assigned_analyst_id]
        case NotificationType.STAGE_DUE_SOON | NotificationType.STAGE_OVERDUE:
            recipients = (
                list(staff_ids(session, UserRole.BOARD))
                if application.status == ApplicationStatus.COMMITTEE
                else [application.assigned_analyst_id]
            )
        case NotificationType.WITHDRAWN:
            board = staff_ids(session, UserRole.BOARD) if board_too else []
            recipients = [application.assigned_analyst_id, *board]
    notify(
        session,
        recipients,
        kind,
        application.id,
        {"number": application.number or "", "title": application.title or ""},
    )

from uuid import UUID

from sqlalchemy.orm import Session

from app.core import clock
from app.core.errors import AppError
from app.modules.applications.behalf import behalf
from app.modules.applications.models import Application, InfoRequest, InfoRequestStatus
from app.modules.applications.notifications import notify_event
from app.modules.applications.repository import InfoRequestRepository
from app.modules.applications.schemas import InfoRequestCreate, InfoRequestRespond
from app.modules.applications.service import (
    actor_of,
    audit_actor,
    get_accessible_application,
    not_for_experts,
)
from app.modules.applications.state_machine import TransitionContext, apply_transition
from app.modules.audit.public import AuditEvent, record
from app.modules.users.public import NotificationType, UserRead, UserRole


def _require_role(user: UserRead, role: UserRole) -> None:
    if user.role != role:
        raise AppError("auth.forbidden", 403)


def _open_request(session: Session, application: Application, request_id: UUID) -> InfoRequest:
    request = InfoRequestRepository(session).get(application.id, request_id)
    if request is None:
        raise AppError("resource.not_found", 404)
    if request.status != InfoRequestStatus.OPEN:
        raise AppError("resource.conflict", 409)
    return request


def assign_if_free(application: Application, user: UserRead) -> None:
    if application.assigned_analyst_id is None:
        application.assigned_analyst_id = user.id


def list_info_requests(session: Session, user: UserRead, application_id: UUID) -> list[InfoRequest]:
    not_for_experts(user)
    application = get_accessible_application(session, user, application_id)
    return InfoRequestRepository(session).for_application(application.id)


def create_info_request(
    session: Session, user: UserRead, application_id: UUID, data: InfoRequestCreate
) -> InfoRequest:
    application = get_accessible_application(session, user, application_id)
    _require_role(user, UserRole.ANALYST)
    repository = InfoRequestRepository(session)
    context = TransitionContext(
        has_open_info_request=repository.open_for(application.id) is not None,
        message=data.message,
        comment=data.message,
    )
    apply_transition(session, application, "T04", actor_of(user), context)
    assign_if_free(application, user)
    application.version += 1
    request = repository.add(
        InfoRequest(
            application_id=application.id,
            requested_by_id=user.id,
            message=data.message,
            due_at=data.due_at,
        )
    )
    notify_event(session, application, NotificationType.INFO_REQUESTED)
    session.flush()
    record(
        session,
        audit_actor(user),
        AuditEvent(
            "info_request.created",
            "info_request",
            request.id,
            behalf(session, user.id, application.id),
        ),
    )
    session.commit()
    return request


def respond_to_info_request(
    session: Session,
    user: UserRead,
    application_id: UUID,
    request_id: UUID,
    data: InfoRequestRespond,
) -> InfoRequest:
    application = get_accessible_application(session, user, application_id)
    _require_role(user, UserRole.APPLICANT)
    request = _open_request(session, application, request_id)
    apply_transition(
        session,
        application,
        "T05",
        actor_of(user),
        TransitionContext(message=data.response_message),
    )
    request.status = InfoRequestStatus.ANSWERED
    request.response_message = data.response_message
    request.responded_by_id = user.id
    request.responded_at = clock.utc_now()
    application.version += 1
    notify_event(session, application, NotificationType.INFO_ANSWERED)
    record(
        session, audit_actor(user), AuditEvent("info_request.answered", "info_request", request.id)
    )
    session.commit()
    return request


def cancel_info_request(
    session: Session, user: UserRead, application_id: UUID, request_id: UUID
) -> InfoRequest:
    application = get_accessible_application(session, user, application_id)
    _require_role(user, UserRole.ANALYST)
    request = _open_request(session, application, request_id)
    apply_transition(
        session, application, "T05", actor_of(user), TransitionContext(cancelling=True)
    )
    request.status = InfoRequestStatus.CANCELLED
    application.version += 1
    notify_event(session, application, NotificationType.INFO_REQUEST_CANCELLED)
    record(
        session, audit_actor(user), AuditEvent("info_request.cancelled", "info_request", request.id)
    )
    session.commit()
    return request

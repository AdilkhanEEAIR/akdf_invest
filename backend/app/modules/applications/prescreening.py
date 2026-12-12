from datetime import datetime, timedelta
from typing import Any
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import clock, events
from app.core.jobs.public import Job, JobRegistry, PermanentJobError
from app.modules.applications.models import Application, ApplicationStatus
from app.modules.applications.notifications import notify_event
from app.modules.applications.prescreening_queue import DEADLINE_CHECK, PRESCREENING_RUN
from app.modules.applications.service import evaluate_application
from app.modules.applications.state_machine import SYSTEM, TransitionContext, apply_transition
from app.modules.rules.public import active_profile
from app.modules.users.public import NotificationType, was_notified

WATCHED_STATUSES = (
    ApplicationStatus.IN_REVIEW,
    ApplicationStatus.INFO_REQUESTED,
    ApplicationStatus.COMMITTEE,
)


def run_prescreening(session: Session, application_id: UUID) -> dict[str, Any]:
    application = session.get(Application, application_id)
    if application is None:
        raise PermanentJobError("resource.not_found")
    if application.status != ApplicationStatus.SUBMITTED:
        return {"skipped": application.status}
    apply_transition(session, application, "T02", SYSTEM)
    result = evaluate_application(session, application)
    apply_transition(
        session, application, "T03", SYSTEM, TransitionContext(has_rule_evaluation=True)
    )
    application.version += 1
    notify_event(session, application, NotificationType.READY_FOR_REVIEW)
    events.publish(session, events.PrescreeningCompleted(application.id))
    session.commit()
    return {"overall": result.overall}


def check_deadlines(session: Session, now: datetime) -> dict[str, Any]:
    days = active_profile(session).config.deadline_warning_days
    soon = session.scalars(
        select(Application).where(
            Application.status.in_([status.value for status in WATCHED_STATUSES]),
            Application.assigned_analyst_id.is_not(None),
            Application.decision_due_at.is_not(None),
            Application.decision_due_at >= now,
            Application.decision_due_at <= now + timedelta(days=days),
        )
    ).all()
    notified = 0
    for application in soon:
        if was_notified(session, application.id, NotificationType.DEADLINE_APPROACHING):
            continue
        notify_event(session, application, NotificationType.DEADLINE_APPROACHING)
        notified += 1
    session.commit()
    return {"notified": notified}


def register_jobs(registry: JobRegistry) -> None:
    def prescreen(session: Session, job: Job) -> dict[str, Any]:
        return run_prescreening(session, UUID(str(job.payload["application_id"])))

    def deadlines(session: Session, _job: Job) -> dict[str, Any]:
        return check_deadlines(session, clock.utc_now())

    registry.register(PRESCREENING_RUN, prescreen)
    registry.register(DEADLINE_CHECK, deadlines)

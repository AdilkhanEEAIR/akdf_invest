from datetime import datetime, timedelta
from typing import Any
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import clock, events
from app.core.jobs.public import Job, JobRegistry, PermanentJobError
from app.core.workdays import working_days_between
from app.modules.applications.models import (
    Application,
    ApplicationStatus,
    InfoRequest,
    InfoRequestStatus,
    ReviewStage,
)
from app.modules.applications.notifications import notify_event
from app.modules.applications.prescreening_queue import DEADLINE_CHECK, PRESCREENING_RUN
from app.modules.applications.service import evaluate_application
from app.modules.applications.stages import current_stage
from app.modules.applications.state_machine import SYSTEM, TransitionContext, apply_transition
from app.modules.rules.public import active_profile
from app.modules.users.public import (
    MailTemplate,
    NotificationType,
    application_letter,
    organization_user_ids,
    queue_mail,
    was_notified,
)

STAGE_WARNING_WORKING_DAYS = 2
REMINDER_BEFORE = timedelta(days=3)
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
    stage_notified = check_stage_deadlines(session, now)
    reminded = remind_about_requests(session, now)
    session.commit()
    return {"notified": notified, "stage_notified": stage_notified, "reminded": reminded}


def remind_about_requests(session: Session, now: datetime) -> int:
    rows = session.execute(
        select(InfoRequest, Application)
        .join(Application, Application.id == InfoRequest.application_id)
        .where(
            InfoRequest.status == InfoRequestStatus.OPEN,
            InfoRequest.reminded_at.is_(None),
            InfoRequest.due_at > now,
            InfoRequest.due_at <= now + REMINDER_BEFORE,
        )
    ).all()
    reminded = 0
    for request, application in rows:
        if request.due_at is None or request.created_at > request.due_at - REMINDER_BEFORE:
            continue
        letter = application_letter(
            MailTemplate.DEADLINE_REMINDER, application.id, application.number or ""
        )
        for user_id in organization_user_ids(session, application.organization_id):
            queue_mail(session, user_id, letter)
        request.reminded_at = now
        reminded += 1
    return reminded


def _stage_kind(stage: ReviewStage, now: datetime, session: Session) -> NotificationType | None:
    if stage.paused_at is not None:
        return None
    if now > stage.due_at:
        return NotificationType.STAGE_OVERDUE
    config = active_profile(session).config
    left = working_days_between(now, stage.due_at, config.holidays, config.utc_offset_hours)
    return NotificationType.STAGE_DUE_SOON if left <= STAGE_WARNING_WORKING_DAYS else None


def check_stage_deadlines(session: Session, now: datetime) -> int:
    applications = session.scalars(
        select(Application).where(
            Application.status.in_([status.value for status in WATCHED_STATUSES])
        )
    ).all()
    notified = 0
    for application in applications:
        stage = current_stage(session, application.id)
        if stage is None:
            continue
        kind = _stage_kind(stage, now, session)
        if kind is None or was_notified(session, application.id, kind, since=stage.started_at):
            continue
        notify_event(session, application, kind)
        notified += 1
    return notified


def register_jobs(registry: JobRegistry) -> None:
    def prescreen(session: Session, job: Job) -> dict[str, Any]:
        return run_prescreening(session, UUID(str(job.payload["application_id"])))

    def deadlines(session: Session, _job: Job) -> dict[str, Any]:
        return check_deadlines(session, clock.utc_now())

    registry.register(PRESCREENING_RUN, prescreen)
    registry.register(DEADLINE_CHECK, deadlines)

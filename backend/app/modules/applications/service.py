import calendar
from datetime import datetime
from uuid import UUID

from sqlalchemy import Select, or_, select
from sqlalchemy.orm import Session

from app.core import clock, events
from app.core.errors import AppError, ErrorDetail
from app.core.i18n.translator import Locale
from app.modules.applications.documents_provider import missing_documents
from app.modules.applications.facts import ApplicationFacts, application_facts
from app.modules.applications.models import (
    Application,
    ApplicationSource,
    ApplicationStatus,
    ExitStrategy,
    ExpertOpinion,
    InfoRequestStatus,
    WizardStep,
)
from app.modules.applications.notifications import notify_event
from app.modules.applications.prescreening_queue import enqueue_prescreening
from app.modules.applications.repository import ApplicationRepository, InfoRequestRepository
from app.modules.applications.schemas import ApplicationUpdate
from app.modules.applications.state_machine import (
    Actor,
    TransitionContext,
    apply_transition,
)
from app.modules.applications.voting import RoundResult
from app.modules.applications.voting_rounds import close_open_round
from app.modules.audit.public import AuditActor, AuditEvent, record
from app.modules.organizations.public import get_organization, ownership_problems
from app.modules.rules.public import (
    EvaluationResult,
    RuleInput,
    StoredEvaluation,
    active_profile,
    is_active_region,
    is_active_sector,
    latest_evaluation,
    sector_code,
    store_evaluation,
)
from app.modules.users.public import NotificationType, UserRead, UserRole

PROJECT_FIELDS = (
    "title",
    "sector_id",
    "project_region_id",
    "description",
    "goals",
    "new_jobs_count",
    "planned_start_date",
    "implementation_months",
    "prohibited_flags",
)
FINANCE_FIELDS = (
    "financing_type",
    "total_project_cost",
    "requested_amount",
    "own_contribution",
    "investment_term_months",
    "current_annual_revenue",
    "projected_annual_revenue",
    "projected_annual_net_profit",
    "payback_months",
    "exit_strategy",
)
REQUIRED_FIELDS = PROJECT_FIELDS + FINANCE_FIELDS
MIN_TEXT_LENGTHS = {"title": 5, "description": 200, "goals": 50}
STEP_ORDER = tuple(WizardStep)
STEP_FIELDS: dict[WizardStep, tuple[str, ...]] = {
    WizardStep.PROJECT: PROJECT_FIELDS,
    WizardStep.FINANCE: (*FINANCE_FIELDS, "other_financing", "exit_strategy_note"),
}
BOARD_STATUSES = frozenset(
    {ApplicationStatus.COMMITTEE, ApplicationStatus.APPROVED, ApplicationStatus.REJECTED}
)


def _not_found() -> AppError:
    return AppError("resource.not_found", 404)


def audit_actor(user: UserRead) -> AuditActor:
    return AuditActor(role=user.role, user_id=user.id)


def actor_of(user: UserRead) -> Actor:
    return Actor(role=user.role, user_id=user.id, organization_id=user.organization_id)


def add_calendar_months(moment: datetime, months: int) -> datetime:
    month_index = moment.month - 1 + months
    year = moment.year + month_index // 12
    month = month_index % 12 + 1
    day = min(moment.day, calendar.monthrange(year, month)[1])
    return moment.replace(year=year, month=month, day=day)


def _withdrawn_from_committee(session: Session, application: Application) -> bool:
    history = ApplicationRepository(session).history(application.id)
    return bool(history) and history[-1].from_status == ApplicationStatus.COMMITTEE


def _asked(user: UserRead) -> Select[UUID]:
    return select(ExpertOpinion.application_id).where(ExpertOpinion.assigned_to_id == user.id)


def not_for_experts(user: UserRead) -> None:
    if user.role == UserRole.EXPERT:
        raise AppError("auth.forbidden", 403)


def entered_by_staff(application: Application) -> bool:
    return application.source == ApplicationSource.WALK_IN


def can_view(session: Session, user: UserRead, application: Application) -> bool:
    status = ApplicationStatus(application.status)
    match user.role:
        case UserRole.APPLICANT:
            return application.organization_id == user.organization_id
        case UserRole.ANALYST:
            return status != ApplicationStatus.DRAFT or entered_by_staff(application)
        case UserRole.BOARD:
            return status in BOARD_STATUSES or (
                status == ApplicationStatus.WITHDRAWN
                and _withdrawn_from_committee(session, application)
            )
        case UserRole.EXPERT:
            asked = _asked(user).where(ExpertOpinion.application_id == application.id)
            return session.scalars(asked).first() is not None
        case UserRole.ADMIN:
            return True


def get_accessible_application(
    session: Session, user: UserRead, application_id: UUID
) -> Application:
    application = ApplicationRepository(session).get(application_id)
    if application is None or not can_view(session, user, application):
        raise _not_found()
    return application


def visible_facts(
    session: Session, user: UserRead, application_id: UUID
) -> ApplicationFacts | None:
    application = ApplicationRepository(session).get(application_id)
    if application is None or not can_view(session, user, application):
        return None
    return application_facts(session, application_id)


def visible_query(user: UserRead, status: ApplicationStatus | None) -> Select[Application]:
    query = select(Application)
    if user.role == UserRole.APPLICANT:
        query = query.where(Application.organization_id == user.organization_id)
    elif user.role == UserRole.ANALYST:
        query = query.where(
            or_(
                Application.status != ApplicationStatus.DRAFT,
                Application.source == ApplicationSource.WALK_IN,
            )
        )
    elif user.role == UserRole.BOARD:
        query = query.where(Application.status.in_(BOARD_STATUSES))
    elif user.role == UserRole.EXPERT:
        query = query.where(Application.id.in_(_asked(user)))
    if status is not None:
        query = query.where(Application.status == status)
    return query


def list_applications(
    session: Session, user: UserRead, status: ApplicationStatus | None = None
) -> list[Application]:
    query = visible_query(user, status).order_by(Application.created_at.desc())
    return list(session.scalars(query))


def create_draft(session: Session, user: UserRead) -> Application:
    if user.role != UserRole.APPLICANT or user.organization_id is None:
        raise AppError("auth.forbidden", 403)
    application = ApplicationRepository(session).add(
        Application(
            fund_profile_id=active_profile(session).id,
            organization_id=user.organization_id,
            created_by_id=user.id,
        )
    )
    record(
        session, audit_actor(user), AuditEvent("application.created", "application", application.id)
    )
    events.publish(session, events.ApplicationCreated(application.id))
    session.commit()
    return application


def acts_for_company(user: UserRead, application: Application) -> bool:
    return user.role == UserRole.APPLICANT or (
        user.role == UserRole.ANALYST and entered_by_staff(application)
    )


def editable_draft(session: Session, user: UserRead, application_id: UUID) -> Application:
    application = get_accessible_application(session, user, application_id)
    if not acts_for_company(user, application):
        raise AppError("auth.forbidden", 403)
    if application.status != ApplicationStatus.DRAFT:
        raise AppError("application.not_editable", 409)
    return application


def _check_references(session: Session, values: dict[str, object]) -> None:
    checks = (("sector_id", is_active_sector), ("project_region_id", is_active_region))
    unknown = [
        ErrorDetail(field=name, code="not_found", message="unknown reference")
        for name, check in checks
        if isinstance(value := values.get(name), UUID) and not check(session, value)
    ]
    if unknown:
        raise AppError("validation.failed", 422, details=unknown)


def update_draft(
    session: Session, user: UserRead, application_id: UUID, changes: ApplicationUpdate
) -> Application:
    application = editable_draft(session, user, application_id)
    if changes.version != application.version:
        raise AppError("application.version_conflict", 409)
    values = changes.model_dump(exclude_unset=True, exclude={"version"})
    _check_references(session, values)
    passed = _passed_steps(application.current_step, values.get("current_step"))
    for name, value in values.items():
        setattr(application, name, value)
    problems = _step_problems(application, passed)
    if WizardStep.DOCUMENTS in passed:
        problems += [
            ErrorDetail(field=f"documents.{code}", code="required", message="required")
            for code in missing_documents(session, application.id)
        ]
    if problems:
        session.rollback()
        raise AppError("application.incomplete", 422, details=problems)
    application.version += 1
    session.commit()
    return application


def _passed_steps(current: str, target: object) -> tuple[WizardStep, ...]:
    if not isinstance(target, WizardStep):
        return ()
    start = STEP_ORDER.index(WizardStep(current))
    return STEP_ORDER[start : STEP_ORDER.index(target)]


def _step_problems(application: Application, steps: tuple[WizardStep, ...]) -> list[ErrorDetail]:
    fields = {name for step in steps for name in STEP_FIELDS.get(step, ())}
    facts = submission_problems(application)
    missing = [
        ErrorDetail(field=name, code="required", message="required")
        for name in facts.missing_fields
        if name in fields
    ]
    invalid = [
        ErrorDetail(field=name, code=code, message=code)
        for name, code in facts.invalid_fields
        if name in fields
    ]
    return missing + invalid


def submission_problems(application: Application) -> TransitionContext:
    missing = [name for name in REQUIRED_FIELDS if getattr(application, name) is None]
    if application.exit_strategy == ExitStrategy.OTHER and not application.exit_strategy_note:
        missing.append("exit_strategy_note")
    invalid: list[tuple[str, str]] = [
        (name, "too_short")
        for name, minimum in MIN_TEXT_LENGTHS.items()
        if (text := getattr(application, name)) is not None and len(text) < minimum
    ]
    requested, total = application.requested_amount, application.total_project_cost
    own = application.own_contribution
    if requested is not None and total is not None:
        if requested > total:
            invalid.append(("requested_amount", "greater_than_total"))
        if own is not None and requested + own + application.other_financing != total:
            invalid.append(("total_project_cost", "sources_mismatch"))
    revenue, profit = application.projected_annual_revenue, application.projected_annual_net_profit
    if revenue is not None and profit is not None and profit >= revenue:
        invalid.append(("projected_annual_net_profit", "not_less_than_revenue"))
    start = application.planned_start_date
    if start is not None and start < clock.utc_now().date():
        invalid.append(("planned_start_date", "in_past"))
    return TransitionContext(missing_fields=tuple(missing), invalid_fields=tuple(invalid))


def _rule_input(session: Session, application: Application) -> RuleInput:
    snapshot = application.company_snapshot or {}
    country = snapshot.get("country_code")
    return RuleInput(
        country_code=country if isinstance(country, str) else None,
        financing_type=application.financing_type,
        requested_amount=application.requested_amount,
        own_contribution=application.own_contribution,
        total_project_cost=application.total_project_cost,
        investment_term_months=application.investment_term_months,
        prohibited_flags=application.prohibited_flags,
        sector_code=sector_code(session, application.sector_id),
    )


def evaluate_application(session: Session, application: Application) -> EvaluationResult:
    return _evaluate(session, application, None)


def _evaluate(
    session: Session, application: Application, triggered_by_id: UUID | None
) -> EvaluationResult:
    return store_evaluation(
        session,
        application_id=application.id,
        data=_rule_input(session, application),
        triggered_by_id=triggered_by_id,
    )


def submit(
    session: Session, user: UserRead, application_id: UUID, *, consent_accepted: bool
) -> Application:
    application = editable_draft(session, user, application_id)
    profile = active_profile(session)
    facts = submission_problems(application)
    organization = get_organization(session, application.organization_id)
    context = TransitionContext(
        missing_fields=facts.missing_fields,
        invalid_fields=(
            *facts.invalid_fields,
            *(ownership_problems(organization) if organization else []),
        ),
        missing_documents=tuple(missing_documents(session, application.id)),
        consent_accepted=consent_accepted or entered_by_staff(application),
    )
    apply_transition(session, application, "T01", actor_of(user), context)

    now = clock.utc_now()
    repository = ApplicationRepository(session)
    application.seq = repository.next_seq()
    application.number = f"APP-{application.seq:06d}"
    application.consent_accepted_at = now
    application.submitted_at = now
    application.decision_due_at = add_calendar_months(now, profile.config.decision_deadline_months)
    application.company_snapshot = organization.model_dump(mode="json") if organization else None
    application.version += 1

    notify_event(session, application, NotificationType.SUBMITTED)
    events.publish(session, events.ApplicationSubmitted(application.id))
    enqueue_prescreening(session, application)
    record(
        session,
        audit_actor(user),
        AuditEvent(
            "application.submitted", "application", application.id, {"number": application.number}
        ),
    )
    session.commit()
    return application


def withdraw(
    session: Session, user: UserRead, application_id: UUID, reason: str | None
) -> Application:
    application = get_accessible_application(session, user, application_id)
    from_committee = application.status == ApplicationStatus.COMMITTEE
    apply_transition(session, application, "T09", actor_of(user), TransitionContext(comment=reason))
    open_request = InfoRequestRepository(session).open_for(application.id)
    if open_request is not None:
        open_request.status = InfoRequestStatus.CANCELLED
    close_open_round(session, application.id, RoundResult.WITHDRAWN)
    application.withdrawal_reason = reason
    application.version += 1
    notify_event(session, application, NotificationType.WITHDRAWN, board_too=from_committee)
    record(
        session,
        audit_actor(user),
        AuditEvent("application.withdrawn", "application", application.id),
    )
    session.commit()
    return application


def reevaluate(session: Session, user: UserRead, application_id: UUID) -> EvaluationResult:
    application = get_accessible_application(session, user, application_id)
    if user.role != UserRole.ANALYST:
        raise AppError("auth.forbidden", 403)
    result = _evaluate(session, application, user.id)
    record(
        session,
        audit_actor(user),
        AuditEvent("rules.reevaluated", "application", application.id, {"overall": result.overall}),
    )
    session.commit()
    return result


def evaluation_of(
    session: Session, user: UserRead, application_id: UUID, locale: Locale
) -> StoredEvaluation:
    application = get_accessible_application(session, user, application_id)
    evaluation = latest_evaluation(session, application.id, locale)
    if evaluation is None:
        raise _not_found()
    return evaluation

from collections.abc import Callable
from dataclasses import dataclass, field
from types import MappingProxyType
from uuid import UUID

from sqlalchemy.orm import Session

from app.core.errors import AppError, ErrorDetail
from app.modules.applications.behalf import behalf
from app.modules.applications.models import (
    Application,
    ApplicationSource,
    ApplicationStatus,
    ApplicationStatusHistory,
)
from app.modules.applications.repository import ApplicationRepository
from app.modules.applications.stages import on_transition
from app.modules.audit.public import AuditActor, AuditEvent, record

Status = ApplicationStatus
MIN_RATIONALE_LENGTH = 20
SYSTEM_ROLE = "system"


@dataclass(frozen=True)
class Actor:
    role: str
    user_id: UUID | None = None
    organization_id: UUID | None = None


SYSTEM = Actor(role=SYSTEM_ROLE)


@dataclass(frozen=True)
class TransitionContext:
    missing_fields: tuple[str, ...] = ()
    invalid_fields: tuple[tuple[str, str], ...] = ()
    missing_documents: tuple[str, ...] = ()
    pending_documents: tuple[str, ...] = ()
    opinion_gaps: tuple[tuple[str, str], ...] = ()
    voting_enabled: bool = False
    proposal_ready: bool = False
    quorum_reachable: bool = False
    by_voting: bool = False
    return_reason: str | None = None
    consent_accepted: bool = False
    has_rule_evaluation: bool = False
    has_open_info_request: bool = False
    has_conclusion: bool = False
    review_stages_passed: bool = False
    message: str | None = None
    cancelling: bool = False
    rationale: str | None = None
    approved_terms_valid: bool = False
    comment: str | None = None


Guard = Callable[[TransitionContext], list[ErrorDetail]]


def _condition(name: str, *, passed: bool) -> list[ErrorDetail]:
    return [] if passed else [ErrorDetail(field=name, code="condition_failed", message=name)]


def required_fields_valid(context: TransitionContext) -> list[ErrorDetail]:
    missing = [
        ErrorDetail(field=name, code="required", message="required")
        for name in context.missing_fields
    ]
    invalid = [
        ErrorDetail(field=name, code=code, message=code) for name, code in context.invalid_fields
    ]
    return missing + invalid


def required_documents_attached(context: TransitionContext) -> list[ErrorDetail]:
    return [
        ErrorDetail(field=f"documents.{kind}", code="required", message="required")
        for kind in context.missing_documents
    ]


def documents_accepted(context: TransitionContext) -> list[ErrorDetail]:
    return [
        ErrorDetail(field=f"documents.{code}", code="not_accepted", message="not_accepted")
        for code in context.pending_documents
    ]


def expert_opinions_ready(context: TransitionContext) -> list[ErrorDetail]:
    return [
        ErrorDetail(field=f"expertise.{kind}", code=code, message=code)
        for kind, code in context.opinion_gaps
    ]


def consent_accepted(context: TransitionContext) -> list[ErrorDetail]:
    return _condition("consent_accepted", passed=context.consent_accepted)


def rule_evaluation_exists(context: TransitionContext) -> list[ErrorDetail]:
    return _condition("rule_evaluation", passed=context.has_rule_evaluation)


def no_open_info_request(context: TransitionContext) -> list[ErrorDetail]:
    return _condition("open_info_request", passed=not context.has_open_info_request)


def message_present(context: TransitionContext) -> list[ErrorDetail]:
    return _condition("message", passed=bool(context.message and context.message.strip()))


def message_or_cancel(context: TransitionContext) -> list[ErrorDetail]:
    return [] if context.cancelling else message_present(context)


def conclusion_exists(context: TransitionContext) -> list[ErrorDetail]:
    return _condition("conclusion", passed=context.has_conclusion)


def review_stages_complete(context: TransitionContext) -> list[ErrorDetail]:
    return _condition("review_stages", passed=context.review_stages_passed)


def proposal_ready(context: TransitionContext) -> list[ErrorDetail]:
    return _condition("proposal", passed=not context.voting_enabled or context.proposal_ready)


def quorum_reachable(context: TransitionContext) -> list[ErrorDetail]:
    return _condition("quorum", passed=not context.voting_enabled or context.quorum_reachable)


def return_reason_present(context: TransitionContext) -> list[ErrorDetail]:
    reason = (context.return_reason or "").strip()
    return _condition("return_reason", passed=len(reason) >= MIN_RATIONALE_LENGTH)


def rationale_long_enough(context: TransitionContext) -> list[ErrorDetail]:
    if context.by_voting:
        return []
    rationale = (context.rationale or "").strip()
    return _condition("rationale", passed=len(rationale) >= MIN_RATIONALE_LENGTH)


def approved_terms_valid(context: TransitionContext) -> list[ErrorDetail]:
    return _condition("approved_terms", passed=context.approved_terms_valid)


@dataclass(frozen=True)
class Transition:
    code: str
    from_statuses: frozenset[Status]
    to_status: Status
    actor_roles: frozenset[str]
    guards: tuple[Guard, ...] = field(default=())
    own_organization_only: bool = False


OPEN_STATUSES = frozenset(
    {
        Status.DRAFT,
        Status.SUBMITTED,
        Status.PRESCREENING,
        Status.IN_REVIEW,
        Status.INFO_REQUESTED,
        Status.COMMITTEE,
    }
)

TRANSITIONS = MappingProxyType(
    {
        transition.code: transition
        for transition in (
            Transition(
                "T01",
                frozenset({Status.DRAFT}),
                Status.SUBMITTED,
                frozenset({"applicant"}),
                (required_fields_valid, required_documents_attached, consent_accepted),
                own_organization_only=True,
            ),
            Transition(
                "T02", frozenset({Status.SUBMITTED}), Status.PRESCREENING, frozenset({SYSTEM_ROLE})
            ),
            Transition(
                "T03",
                frozenset({Status.PRESCREENING}),
                Status.IN_REVIEW,
                frozenset({SYSTEM_ROLE}),
                (rule_evaluation_exists,),
            ),
            Transition(
                "T04",
                frozenset({Status.IN_REVIEW}),
                Status.INFO_REQUESTED,
                frozenset({"analyst"}),
                (no_open_info_request, message_present),
            ),
            Transition(
                "T05",
                frozenset({Status.INFO_REQUESTED}),
                Status.IN_REVIEW,
                frozenset({"applicant", "analyst"}),
                (message_or_cancel,),
                own_organization_only=True,
            ),
            Transition(
                "T06",
                frozenset({Status.IN_REVIEW}),
                Status.COMMITTEE,
                frozenset({"analyst"}),
                (
                    conclusion_exists,
                    rule_evaluation_exists,
                    no_open_info_request,
                    review_stages_complete,
                    documents_accepted,
                    expert_opinions_ready,
                    proposal_ready,
                    quorum_reachable,
                ),
            ),
            Transition(
                "T07",
                frozenset({Status.COMMITTEE}),
                Status.APPROVED,
                frozenset({"board"}),
                (rationale_long_enough, approved_terms_valid),
            ),
            Transition(
                "T08",
                frozenset({Status.COMMITTEE}),
                Status.REJECTED,
                frozenset({"board"}),
                (rationale_long_enough,),
            ),
            Transition(
                "T10",
                frozenset({Status.COMMITTEE}),
                Status.IN_REVIEW,
                frozenset({"board", SYSTEM_ROLE}),
                (return_reason_present,),
            ),
            Transition(
                "T09",
                OPEN_STATUSES,
                Status.WITHDRAWN,
                frozenset({"applicant"}),
                own_organization_only=True,
            ),
        )
    }
)


def _submits_for_company(transition: Transition, application: Application, actor: Actor) -> bool:
    return (
        transition.code == "T01"
        and actor.role == "analyst"
        and application.source == ApplicationSource.WALK_IN
    )


def _check_actor(transition: Transition, application: Application, actor: Actor) -> None:
    if _submits_for_company(transition, application, actor):
        return
    if actor.role not in transition.actor_roles:
        raise AppError("auth.forbidden", 403)
    if (
        transition.own_organization_only
        and actor.role == "applicant"
        and actor.organization_id != application.organization_id
    ):
        raise AppError("auth.forbidden", 403)


def apply_transition(
    session: Session,
    application: Application,
    code: str,
    actor: Actor,
    context: TransitionContext | None = None,
) -> ApplicationStatusHistory:
    transition = TRANSITIONS[code]
    current = Status(application.status)
    if current not in transition.from_statuses:
        raise AppError(
            "application.invalid_transition",
            409,
            params={"from_status": current.value, "to_status": transition.to_status.value},
        )
    _check_actor(transition, application, actor)

    facts = context or TransitionContext()
    problems = [detail for guard in transition.guards for detail in guard(facts)]
    if problems:
        raise AppError("application.incomplete", 422, details=problems)

    application.status = transition.to_status
    on_transition(session, application, transition.code, actor.user_id, facts.return_reason)
    record(
        session,
        AuditActor(role=actor.role, user_id=actor.user_id),
        AuditEvent(
            "application.status_changed",
            "application",
            application.id,
            {
                "transition": transition.code,
                "from": current.value,
                "to": transition.to_status.value,
                **behalf(session, actor.user_id, application.id),
            },
        ),
    )
    return ApplicationRepository(session).add_history(
        ApplicationStatusHistory(
            application_id=application.id,
            transition_code=transition.code,
            from_status=current,
            to_status=transition.to_status,
            actor_id=actor.user_id,
            actor_role=actor.role,
            comment=facts.comment,
        )
    )

from uuid import UUID

from sqlalchemy.orm import Session

from app.core import clock, events
from app.core.errors import AppError
from app.modules.applications.behalf import behalf
from app.modules.applications.documents_provider import pending_documents
from app.modules.applications.experts import opinion_gaps
from app.modules.applications.info_service import assign_if_free
from app.modules.applications.models import (
    Application,
    ApplicationStatus,
    Comment,
    Conclusion,
    Decision,
    DecisionOutcome,
)
from app.modules.applications.notifications import notify_event
from app.modules.applications.repository import InfoRequestRepository, ReviewRepository
from app.modules.applications.schemas import (
    CommentCreate,
    CommentRead,
    ConclusionWrite,
    DecisionCreate,
)
from app.modules.applications.service import (
    actor_of,
    audit_actor,
    get_accessible_application,
    not_for_experts,
)
from app.modules.applications.stages import review_stages_passed
from app.modules.applications.state_machine import TransitionContext, apply_transition
from app.modules.applications.voting_rounds import open_round
from app.modules.applications.voting_service import (
    board_members,
    proposal_ready,
    start_round,
    terms_valid,
    voting_quorum,
)
from app.modules.audit.public import AuditEvent, record
from app.modules.rules.public import latest_evaluation
from app.modules.users.public import NotificationType, UserRead, UserRole, get_user

STAFF = frozenset({UserRole.ANALYST, UserRole.BOARD, UserRole.ADMIN})
REVIEW_STATUSES = frozenset({ApplicationStatus.IN_REVIEW, ApplicationStatus.INFO_REQUESTED})


def _require(user: UserRead, roles: frozenset[UserRole]) -> None:
    if user.role not in roles:
        raise AppError("auth.forbidden", 403)


def _staff_application(session: Session, user: UserRead, application_id: UUID) -> Application:
    _require(user, STAFF)
    return get_accessible_application(session, user, application_id)


def _not_in_review(application: Application, target: ApplicationStatus) -> AppError:
    return AppError(
        "application.invalid_transition",
        409,
        params={"from_status": application.status, "to_status": target.value},
    )


def _comment_read(session: Session, comment: Comment) -> CommentRead:
    author = get_user(session, comment.author_id)
    return CommentRead(
        id=comment.id,
        author_id=comment.author_id,
        author_name=author.full_name if author else "",
        body=comment.body,
        created_at=comment.created_at,
    )


def list_comments(session: Session, user: UserRead, application_id: UUID) -> list[CommentRead]:
    application = _staff_application(session, user, application_id)
    return [
        _comment_read(session, item) for item in ReviewRepository(session).comments(application.id)
    ]


def add_comment(
    session: Session, user: UserRead, application_id: UUID, data: CommentCreate
) -> CommentRead:
    _require(user, frozenset({UserRole.ANALYST, UserRole.BOARD}))
    application = get_accessible_application(session, user, application_id)
    comment = Comment(application_id=application.id, author_id=user.id, body=data.body)
    ReviewRepository(session).add(comment)
    session.commit()
    return _comment_read(session, comment)


def get_conclusion(session: Session, user: UserRead, application_id: UUID) -> Conclusion | None:
    application = _staff_application(session, user, application_id)
    return ReviewRepository(session).conclusion(application.id)


def write_conclusion(
    session: Session, user: UserRead, application_id: UUID, data: ConclusionWrite
) -> Conclusion:
    _require(user, frozenset({UserRole.ANALYST}))
    application = get_accessible_application(session, user, application_id)
    if application.status not in REVIEW_STATUSES:
        raise _not_in_review(application, ApplicationStatus.COMMITTEE)
    repository = ReviewRepository(session)
    values = data.model_dump(exclude={"from_draft"})
    conclusion = repository.conclusion(application.id)
    if conclusion is None:
        conclusion = Conclusion(application_id=application.id, author_id=user.id, **values)
        repository.add(conclusion)
    else:
        for name, value in values.items():
            setattr(conclusion, name, value)
        conclusion.author_id = user.id
    record(
        session,
        audit_actor(user),
        AuditEvent(
            "conclusion.saved",
            "application",
            application.id,
            {
                "recommendation": data.recommendation,
                "from_draft": data.from_draft,
                **behalf(session, user.id, application.id),
            },
        ),
    )
    session.commit()
    return conclusion


def assign(session: Session, user: UserRead, application_id: UUID) -> Application:
    _require(user, frozenset({UserRole.ANALYST}))
    application = get_accessible_application(session, user, application_id)
    if application.status not in REVIEW_STATUSES:
        raise _not_in_review(application, ApplicationStatus.IN_REVIEW)
    application.assigned_analyst_id = user.id
    application.version += 1
    record(
        session,
        audit_actor(user),
        AuditEvent("application.assigned", "application", application.id),
    )
    session.commit()
    return application


def send_to_committee(session: Session, user: UserRead, application_id: UUID) -> Application:
    application = get_accessible_application(session, user, application_id)
    conclusion = ReviewRepository(session).conclusion(application.id)
    quorum = voting_quorum(session)
    context = TransitionContext(
        has_conclusion=conclusion is not None,
        has_rule_evaluation=latest_evaluation(session, application.id, "ru") is not None,
        has_open_info_request=InfoRequestRepository(session).open_for(application.id) is not None,
        review_stages_passed=review_stages_passed(session, application),
        pending_documents=tuple(pending_documents(session, application.id)),
        voting_enabled=quorum is not None,
        proposal_ready=proposal_ready(session, application, conclusion),
        opinion_gaps=tuple(opinion_gaps(session, application.id)),
        quorum_reachable=len(board_members(session)) >= (quorum or 0),
    )
    apply_transition(session, application, "T06", actor_of(user), context)
    if quorum is not None and conclusion is not None:
        start_round(session, application, conclusion, quorum)
    assign_if_free(application, user)
    application.version += 1
    notify_event(session, application, NotificationType.SENT_TO_COMMITTEE)
    session.commit()
    return application


def make_decision(
    session: Session, user: UserRead, application_id: UUID, data: DecisionCreate
) -> Decision:
    application = get_accessible_application(session, user, application_id)
    if user.role == UserRole.BOARD and open_round(session, application.id) is not None:
        raise AppError("application.voting_enabled", 409)
    approved = data.outcome == DecisionOutcome.APPROVED
    context = TransitionContext(
        rationale=data.rationale,
        approved_terms_valid=approved
        and terms_valid(session, application, data.approved_amount, data.approved_share_percent),
        comment=data.rationale,
    )
    apply_transition(session, application, "T07" if approved else "T08", actor_of(user), context)
    decision = Decision(
        application_id=application.id,
        decided_by_id=user.id,
        outcome=data.outcome,
        rationale=data.rationale,
        approved_amount=data.approved_amount if approved else None,
        approved_share_percent=data.approved_share_percent if approved else None,
        conditions=data.conditions,
    )
    ReviewRepository(session).add(decision)
    application.decided_at = clock.utc_now()
    application.version += 1
    notify_event(
        session,
        application,
        NotificationType.APPROVED if approved else NotificationType.REJECTED,
    )
    if approved:
        session.flush()
        events.publish(session, events.ApplicationApproved(application.id))
    record(
        session,
        audit_actor(user),
        AuditEvent("decision.made", "application", application.id, {"outcome": data.outcome}),
    )
    session.commit()
    return decision


def get_decision(session: Session, user: UserRead, application_id: UUID) -> Decision:
    not_for_experts(user)
    application = get_accessible_application(session, user, application_id)
    decision = ReviewRepository(session).decision(application.id)
    if decision is None:
        raise AppError("resource.not_found", 404)
    return decision

from datetime import datetime
from typing import Self
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.core import clock, events
from app.core.errors import AppError
from app.core.i18n.translator import Locale
from app.core.workdays import add_working_days
from app.modules.applications.models import (
    Application,
    Conclusion,
    Decision,
    DecisionOutcome,
    Vote,
    VotingRound,
)
from app.modules.applications.notifications import notify_event
from app.modules.applications.schemas import VotingMark
from app.modules.applications.service import actor_of, audit_actor, get_accessible_application
from app.modules.applications.state_machine import SYSTEM, TransitionContext, apply_transition
from app.modules.applications.voting import RoundResult, VoteChoice, tally
from app.modules.applications.voting_rounds import close_round, open_round
from app.modules.audit.public import AuditEvent, record
from app.modules.rules.public import active_profile, rejection_reasons
from app.modules.users.public import NotificationType, UserRead, UserRole, full_names, staff_ids

STAFF = frozenset({UserRole.ANALYST, UserRole.BOARD, UserRole.ADMIN})
OTHER_REASON = "other"
DISSENT_DAYS = 3
NO_QUORUM_NOTE = "Кворум недостижим: слишком много самоотводов."


class Member(BaseModel):
    user_id: UUID
    full_name: str


class Proposal(BaseModel):
    amount: int
    share_percent: float
    conditions: str | None
    rationale: str


class VoteCreate(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    choice: VoteChoice
    comment: str | None = Field(default=None, max_length=2000)
    reason_code: str | None = Field(default=None, max_length=40)

    @model_validator(mode="after")
    def _explains_the_choice(self) -> Self:
        if (self.choice == VoteChoice.AGAINST) != (self.reason_code is not None):
            msg = "a reason is required for a vote against and only for it"
            raise ValueError(msg)
        needs_comment = self.choice == VoteChoice.RECUSED or self.reason_code == OTHER_REASON
        if needs_comment and not self.comment:
            msg = "a comment is required"
            raise ValueError(msg)
        return self


class ReturnCreate(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    reason: str = Field(max_length=2000)


class DissentCreate(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    text: str = Field(min_length=20, max_length=2000)


class VoteRead(BaseModel):
    voter_id: UUID
    full_name: str
    choice: VoteChoice
    reason_code: str | None
    comment: str | None
    created_at: datetime
    dissent: str | None
    dissent_at: datetime | None


class RoundRead(BaseModel):
    position: int
    opened_at: datetime
    closed_at: datetime | None
    result: RoundResult | None
    quorum: int
    proposal: Proposal
    members: list[Member]
    voted: int
    can_vote: bool
    my_vote: VoteChoice | None
    can_dissent: bool
    dissent_until: datetime | None
    votes: list[VoteRead] | None


class VotingRead(BaseModel):
    enabled: bool
    rounds: list[RoundRead]


def voting_quorum(session: Session) -> int | None:
    voting = active_profile(session).config.voting
    return voting.quorum if voting else None


def _rounds(session: Session, application_id: UUID) -> list[VotingRound]:
    return list(
        session.scalars(
            select(VotingRound)
            .where(VotingRound.application_id == application_id)
            .order_by(VotingRound.position.desc())
        )
    )


def _votes(session: Session, round_id: UUID) -> list[Vote]:
    return list(
        session.scalars(
            select(Vote).where(Vote.round_id == round_id).order_by(Vote.created_at, Vote.id)
        )
    )


def terms_valid(
    session: Session, application: Application, amount: int | None, share: float | None
) -> bool:
    if amount is None or share is None:
        return False
    limit = active_profile(session).config.parameters.get("max_fund_share_percent")
    within_limit = not isinstance(limit, float | int) or share <= limit
    total = application.total_project_cost
    return within_limit and (total is None or amount <= total)


def proposal_ready(
    session: Session, application: Application, conclusion: Conclusion | None
) -> bool:
    return (
        conclusion is not None
        and bool(conclusion.proposed_rationale)
        and terms_valid(
            session, application, conclusion.proposed_amount, conclusion.proposed_share_percent
        )
    )


def board_members(session: Session) -> list[Member]:
    names = full_names(session, staff_ids(session, UserRole.BOARD))
    members = [Member(user_id=user_id, full_name=name) for user_id, name in names.items()]
    return sorted(members, key=lambda member: (member.full_name, str(member.user_id)))


def start_round(
    session: Session, application: Application, conclusion: Conclusion, quorum: int
) -> VotingRound:
    previous = session.scalar(
        select(func.max(VotingRound.position)).where(VotingRound.application_id == application.id)
    )
    proposal = Proposal.model_validate(
        {
            "amount": conclusion.proposed_amount,
            "share_percent": conclusion.proposed_share_percent,
            "conditions": conclusion.conditions,
            "rationale": conclusion.proposed_rationale,
        }
    )
    opened = VotingRound(
        application_id=application.id,
        position=(previous or 0) + 1,
        version=1,
        opened_at=clock.utc_now(),
        quorum=quorum,
        members=[member.model_dump(mode="json") for member in board_members(session)],
        proposal=proposal.model_dump(mode="json"),
    )
    session.add(opened)
    session.flush()
    return opened


def _members(current: VotingRound) -> list[Member]:
    return [Member.model_validate(member) for member in current.members]


def _dissent_until(session: Session, current: VotingRound) -> datetime | None:
    if current.closed_at is None:
        return None
    config = active_profile(session).config
    return add_working_days(
        current.closed_at, DISSENT_DAYS, config.holidays, config.utc_offset_hours
    )


def _round_read(session: Session, current: VotingRound, user: UserRead) -> RoundRead:
    votes = _votes(session, current.id)
    members = _members(current)
    names = {member.user_id: member.full_name for member in members}
    mine = next((vote for vote in votes if vote.voter_id == user.id), None)
    until = _dissent_until(session, current)
    visible = current.closed_at is not None or mine is not None
    return RoundRead(
        position=current.position,
        opened_at=current.opened_at,
        closed_at=current.closed_at,
        result=RoundResult(current.result) if current.result else None,
        quorum=current.quorum,
        proposal=Proposal.model_validate(current.proposal),
        members=members,
        voted=len(votes),
        can_vote=current.closed_at is None and user.id in names and mine is None,
        my_vote=VoteChoice(mine.choice) if mine else None,
        can_dissent=mine is not None
        and mine.dissent is None
        and until is not None
        and clock.utc_now() <= until,
        dissent_until=until,
        votes=[
            VoteRead(
                voter_id=vote.voter_id,
                full_name=names.get(vote.voter_id, ""),
                choice=VoteChoice(vote.choice),
                reason_code=vote.reason_code,
                comment=vote.comment,
                created_at=vote.created_at,
                dissent=vote.dissent,
                dissent_at=vote.dissent_at,
            )
            for vote in votes
        ]
        if visible
        else None,
    )


def read_voting(session: Session, user: UserRead, application_id: UUID) -> VotingRead:
    if user.role not in STAFF:
        raise AppError("auth.forbidden", 403)
    application = get_accessible_application(session, user, application_id)
    return _view(session, user, application)


def _view(session: Session, user: UserRead, application: Application) -> VotingRead:
    return VotingRead(
        enabled=voting_quorum(session) is not None,
        rounds=[_round_read(session, item, user) for item in _rounds(session, application.id)],
    )


def voting_marks(
    session: Session, application_ids: list[UUID], user_id: UUID
) -> dict[UUID, VotingMark]:
    rounds = session.scalars(
        select(VotingRound).where(
            VotingRound.application_id.in_(application_ids), VotingRound.closed_at.is_(None)
        )
    ).all()
    votes: dict[UUID, dict[UUID, str]] = {item.id: {} for item in rounds}
    for vote in session.scalars(select(Vote).where(Vote.round_id.in_(votes))):
        votes[vote.round_id][vote.voter_id] = vote.choice
    marks = {}
    for item in rounds:
        members = {member.user_id for member in _members(item)}
        cast = votes[item.id]
        marks[item.application_id] = VotingMark(
            voted=len(cast),
            members=len(members),
            can_vote=user_id in members and user_id not in cast,
            my_vote=cast.get(user_id),
        )
    return marks


def _lock(session: Session, current: VotingRound) -> None:
    changed = session.execute(
        update(VotingRound)
        .where(VotingRound.id == current.id, VotingRound.closed_at.is_(None))
        .values(version=VotingRound.version + 1)
        .execution_options(synchronize_session=False)
        .returning(VotingRound.id)
    ).first()
    if changed is None:
        raise AppError("voting.closed", 409)
    session.refresh(current)


def cast_vote(
    session: Session, user: UserRead, application_id: UUID, data: VoteCreate
) -> VotingRead:
    if user.role != UserRole.BOARD:
        raise AppError("auth.forbidden", 403)
    application = get_accessible_application(session, user, application_id)
    current = open_round(session, application.id)
    if current is None:
        raise AppError("voting.closed", 409)
    if data.reason_code is not None and data.reason_code not in _reason_names(session, "ru"):
        raise AppError("validation.failed", 422)
    _lock(session, current)
    members = [member.user_id for member in _members(current)]
    if user.id not in members:
        raise AppError("voting.not_member", 403)
    votes = {vote.voter_id: VoteChoice(vote.choice) for vote in _votes(session, current.id)}
    if user.id in votes:
        raise AppError("voting.already_voted", 409)
    session.add(
        Vote(
            round_id=current.id,
            voter_id=user.id,
            choice=data.choice,
            reason_code=data.reason_code,
            comment=data.comment,
        )
    )
    session.flush()
    record(
        session,
        audit_actor(user),
        AuditEvent("vote.cast", "application", application.id, {"round": current.position}),
    )
    result = tally(members, votes | {user.id: data.choice}, current.quorum)
    if result is not None:
        _finish(session, application, current, result, user)
    session.commit()
    return _view(session, user, application)


def add_dissent(
    session: Session, user: UserRead, application_id: UUID, position: int, data: DissentCreate
) -> VotingRead:
    if user.role != UserRole.BOARD:
        raise AppError("auth.forbidden", 403)
    application = get_accessible_application(session, user, application_id)
    current = next(
        (item for item in _rounds(session, application.id) if item.position == position), None
    )
    if current is None:
        raise AppError("resource.not_found", 404)
    mine = next((vote for vote in _votes(session, current.id) if vote.voter_id == user.id), None)
    if mine is None:
        raise AppError("voting.not_member", 403)
    if mine.dissent is not None:
        raise AppError("voting.dissent_given", 409)
    until = _dissent_until(session, current)
    if until is None or clock.utc_now() > until:
        raise AppError("voting.dissent_closed", 409)
    mine.dissent = data.text
    mine.dissent_at = clock.utc_now()
    record(
        session,
        audit_actor(user),
        AuditEvent("vote.dissented", "application", application.id, {"round": current.position}),
    )
    session.commit()
    return _view(session, user, application)


def return_application(
    session: Session, user: UserRead, application_id: UUID, data: ReturnCreate
) -> Application:
    if user.role != UserRole.BOARD:
        raise AppError("auth.forbidden", 403)
    application = get_accessible_application(session, user, application_id)
    current = open_round(session, application.id)
    if current is not None:
        _lock(session, current)
        if user.id not in {member.user_id for member in _members(current)}:
            raise AppError("voting.not_member", 403)
    apply_transition(
        session,
        application,
        "T10",
        actor_of(user),
        TransitionContext(return_reason=data.reason),
    )
    if current is not None:
        close_round(current, RoundResult.RETURNED)
    application.version += 1
    notify_event(session, application, NotificationType.RETURNED)
    session.commit()
    return application


def _reason_names(session: Session, locale: Locale) -> dict[str, str]:
    return {reason.code: reason.name for reason in rejection_reasons(session, locale)}


def decision_reasons(session: Session, decision: Decision, locale: Locale) -> list[str]:
    if decision.voting_round_id is None or decision.outcome != DecisionOutcome.REJECTED:
        return []
    given = {vote.reason_code for vote in _votes(session, decision.voting_round_id)}
    return [name for code, name in _reason_names(session, locale).items() if code in given]


def _finish(
    session: Session,
    application: Application,
    current: VotingRound,
    result: RoundResult,
    user: UserRead,
) -> None:
    close_round(current, result)
    if result == RoundResult.NO_QUORUM:
        apply_transition(
            session, application, "T10", SYSTEM, TransitionContext(return_reason=NO_QUORUM_NOTE)
        )
        application.version += 1
        notify_event(session, application, NotificationType.RETURNED)
        return
    approved = result == RoundResult.APPROVED
    proposal = Proposal.model_validate(current.proposal)
    context = TransitionContext(
        by_voting=True,
        approved_terms_valid=True,
        comment=proposal.rationale if approved else None,
    )
    apply_transition(session, application, "T07" if approved else "T08", actor_of(user), context)
    session.add(
        Decision(
            application_id=application.id,
            decided_by_id=None,
            voting_round_id=current.id,
            outcome=DecisionOutcome.APPROVED if approved else DecisionOutcome.REJECTED,
            rationale=proposal.rationale if approved else None,
            approved_amount=proposal.amount if approved else None,
            approved_share_percent=proposal.share_percent if approved else None,
            conditions=proposal.conditions if approved else None,
        )
    )
    session.flush()
    application.decided_at = clock.utc_now()
    application.version += 1
    notify_event(
        session,
        application,
        NotificationType.APPROVED if approved else NotificationType.REJECTED,
    )
    if approved:
        events.publish(session, events.ApplicationApproved(application.id))
    record(
        session,
        audit_actor(user),
        AuditEvent(
            "decision.made",
            "application",
            application.id,
            {"outcome": application.status, "round": current.position},
        ),
    )


class ProtocolVote(BaseModel):
    full_name: str
    choice: VoteChoice | None
    reason: str | None
    comment: str | None
    dissent: str | None


class RoundRecord(BaseModel):
    position: int
    opened_at: datetime
    closed_at: datetime
    result: RoundResult
    quorum: int
    proposal: Proposal
    votes: list[ProtocolVote]


def closed_round_record(
    session: Session, application_id: UUID, locale: Locale, position: int | None = None
) -> RoundRecord | None:
    closed = next(
        (
            item
            for item in _rounds(session, application_id)
            if item.closed_at and position in (None, item.position)
        ),
        None,
    )
    if closed is None or closed.closed_at is None or closed.result is None:
        return None
    votes = {vote.voter_id: vote for vote in _votes(session, closed.id)}
    reasons = _reason_names(session, locale)
    rows = []
    for member in _members(closed):
        vote = votes.get(member.user_id)
        rows.append(
            ProtocolVote(
                full_name=member.full_name,
                choice=VoteChoice(vote.choice) if vote else None,
                reason=reasons.get(vote.reason_code or "") if vote else None,
                comment=vote.comment if vote else None,
                dissent=vote.dissent if vote else None,
            )
        )
    return RoundRecord(
        position=closed.position,
        opened_at=closed.opened_at,
        closed_at=closed.closed_at,
        result=RoundResult(closed.result),
        quorum=closed.quorum,
        proposal=Proposal.model_validate(closed.proposal),
        votes=rows,
    )

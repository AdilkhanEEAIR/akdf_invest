from datetime import datetime

from pydantic import BaseModel
from sqlalchemy import ColumnElement, and_, exists, select
from sqlalchemy.orm import Session, aliased

from app.modules.correspondence.models import (
    Letter,
    LetterApproval,
    LetterDecision,
    LetterStatus,
)
from app.modules.users.public import UserRead, full_names, instead_of, replaced_by


class LetterApprovalRead(BaseModel):
    position: int
    approver_name: str
    decided_by_name: str | None
    decision: LetterDecision
    note: str | None
    decided_at: datetime | None


def approvals_of(session: Session, letter: Letter) -> list[LetterApproval]:
    return list(
        session.scalars(
            select(LetterApproval)
            .where(LetterApproval.letter_id == letter.id)
            .order_by(LetterApproval.revision, LetterApproval.position)
        )
    )


def current_approval(session: Session, letter: Letter) -> LetterApproval | None:
    if letter.status != LetterStatus.ON_APPROVAL:
        return None
    rows = (
        row
        for row in approvals_of(session, letter)
        if row.revision == letter.revision and row.decision == LetterDecision.PENDING
    )
    return next(rows, None)


def is_my_turn(session: Session, user: UserRead, row: LetterApproval | None) -> bool:
    if row is None:
        return False
    return row.approver_id == user.id or bool(instead_of(session, user.id, row.approver_id))


def waits_for(session: Session, user: UserRead) -> ColumnElement[bool]:
    earlier = aliased(LetterApproval)
    people = [user.id, *replaced_by(session, user.id)]
    return and_(
        Letter.status == LetterStatus.ON_APPROVAL,
        exists(
            select(LetterApproval.id)
            .where(
                LetterApproval.letter_id == Letter.id,
                LetterApproval.revision == Letter.revision,
                LetterApproval.decision == LetterDecision.PENDING,
                LetterApproval.approver_id.in_(people),
                ~exists(
                    select(earlier.id).where(
                        earlier.letter_id == LetterApproval.letter_id,
                        earlier.revision == LetterApproval.revision,
                        earlier.decision == LetterDecision.PENDING,
                        earlier.position < LetterApproval.position,
                    )
                ),
            )
            .correlate(Letter)
        ),
    )


def read_approvals(session: Session, rows: list[LetterApproval]) -> list[LetterApprovalRead]:
    deciders = {row.decided_by_id for row in rows if row.decided_by_id}
    names = full_names(session, {row.approver_id for row in rows} | deciders)
    return [
        LetterApprovalRead(
            position=row.position,
            approver_name=names.get(row.approver_id, ""),
            decided_by_name=names.get(row.decided_by_id) if row.decided_by_id else None,
            decision=LetterDecision(row.decision),
            note=row.note,
            decided_at=row.decided_at,
        )
        for row in rows
    ]


def restart_approval(session: Session, letter: Letter) -> None:
    if any(row.revision == letter.revision for row in approvals_of(session, letter)):
        letter.revision += 1
    letter.status = LetterStatus.DRAFT

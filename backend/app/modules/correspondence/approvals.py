from typing import Annotated, Literal, Self
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator
from sqlalchemy.orm import Session

from app.core import clock
from app.core.errors import AppError
from app.modules.correspondence.approval_chain import (
    current_approval,
    is_my_turn,
    restart_approval,
)
from app.modules.correspondence.models import (
    Letter,
    LetterApproval,
    LetterDecision,
    LetterDirection,
    LetterStatus,
)
from app.modules.correspondence.numbering import next_number
from app.modules.correspondence.reading import (
    OPEN_OUTGOING,
    READERS,
    LetterRead,
    log,
    read_letter,
    registrar_letter,
    today,
    visible_letter,
)
from app.modules.correspondence.register import invalid
from app.modules.users.public import (
    NotificationType,
    UserRead,
    active_staff,
    instead_of,
    notify,
)


class LetterSend(BaseModel):
    model_config = ConfigDict(extra="forbid")

    approver_ids: Annotated[list[UUID], Field(min_length=1, max_length=5)]

    @model_validator(mode="after")
    def _no_repeats(self) -> Self:
        if len(set(self.approver_ids)) != len(self.approver_ids):
            msg = "an approver is listed twice"
            raise ValueError(msg)
        return self


class LetterDecide(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    decision: Literal[LetterDecision.APPROVED, LetterDecision.RETURNED]
    note: str | None = Field(default=None, max_length=2000)


def _tell(session: Session, letter: Letter, kind: NotificationType, user_id: UUID) -> None:
    params = {"letter_id": str(letter.id), "title": letter.subject}
    notify(session, [user_id], kind, None, params)


def send_letter(session: Session, user: UserRead, letter_id: UUID, data: LetterSend) -> LetterRead:
    letter = registrar_letter(session, user, letter_id, (LetterStatus.DRAFT,))
    staff = {person.id for person in active_staff(session, READERS)} - {user.id}
    if not staff.issuperset(data.approver_ids):
        raise invalid("approver_ids")
    if not letter.body and letter.file_key is None:
        raise invalid("body", "required")
    restart_approval(session, letter)
    session.add_all(
        LetterApproval(
            letter_id=letter.id, revision=letter.revision, position=position, approver_id=approver
        )
        for position, approver in enumerate(data.approver_ids, start=1)
    )
    letter.status = LetterStatus.ON_APPROVAL
    _tell(session, letter, NotificationType.LETTER_REQUESTED, data.approver_ids[0])
    log(session, user, letter, "sent_for_approval", approvers=len(data.approver_ids))
    session.commit()
    return read_letter(session, user, letter)


def decide_letter(
    session: Session, user: UserRead, letter_id: UUID, data: LetterDecide
) -> LetterRead:
    letter = visible_letter(session, user, letter_id)
    current = current_approval(session, letter)
    if current is None or not is_my_turn(session, user, current):
        raise AppError("letter.not_your_turn", 409)
    if data.decision == LetterDecision.RETURNED and not data.note:
        raise invalid("note", "required")
    current.decision = data.decision
    current.note = data.note
    current.decided_by_id = user.id
    current.decided_at = clock.utc_now()
    session.flush()
    following = current_approval(session, letter)
    if data.decision == LetterDecision.RETURNED:
        letter.status = LetterStatus.DRAFT
        _tell(session, letter, NotificationType.LETTER_RETURNED, letter.created_by_id)
    elif following is not None:
        _tell(session, letter, NotificationType.LETTER_REQUESTED, following.approver_id)
    else:
        letter.status = LetterStatus.APPROVED
        _tell(session, letter, NotificationType.LETTER_APPROVED, letter.created_by_id)
    absent = instead_of(session, user.id, current.approver_id)
    behalf = {"instead_of": str(absent)} if absent else {}
    log(session, user, letter, data.decision.value, **behalf)
    session.commit()
    return read_letter(session, user, letter)


def mark_sent(session: Session, user: UserRead, letter_id: UUID) -> LetterRead:
    letter = registrar_letter(session, user, letter_id, (LetterStatus.APPROVED,))
    day = today(session)
    letter.number = next_number(session, LetterDirection.OUTGOING, day)
    letter.registered_on = day
    letter.status = LetterStatus.SENT
    letter.closed_at = clock.utc_now()
    log(session, user, letter, "sent")
    session.commit()
    return read_letter(session, user, letter)


def cancel_letter(session: Session, user: UserRead, letter_id: UUID) -> LetterRead:
    letter = registrar_letter(session, user, letter_id, OPEN_OUTGOING)
    letter.status = LetterStatus.CANCELLED
    letter.closed_at = clock.utc_now()
    log(session, user, letter, "cancelled")
    session.commit()
    return read_letter(session, user, letter)

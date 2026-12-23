from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import clock
from app.modules.applications.models import VotingRound
from app.modules.applications.voting import RoundResult


def open_round(session: Session, application_id: UUID) -> VotingRound | None:
    return session.scalars(
        select(VotingRound).where(
            VotingRound.application_id == application_id, VotingRound.closed_at.is_(None)
        )
    ).first()


def close_round(current: VotingRound, result: RoundResult) -> None:
    current.closed_at = clock.utc_now()
    current.result = result


def close_open_round(session: Session, application_id: UUID, result: RoundResult) -> None:
    current = open_round(session, application_id)
    if current is not None:
        close_round(current, result)

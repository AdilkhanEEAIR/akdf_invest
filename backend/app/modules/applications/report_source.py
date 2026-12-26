from uuid import UUID

from sqlalchemy.orm import Session

from app.modules.applications.models import Application
from app.modules.applications.repository import ApplicationRepository, ReviewRepository
from app.modules.applications.schemas import (
    ApplicationRead,
    ConclusionRead,
    DecisionRead,
    StatusHistoryEntry,
)
from app.modules.users.public import full_names


class HistoryRecord(StatusHistoryEntry):
    actor_name: str | None = None


def application_record(session: Session, application_id: UUID) -> ApplicationRead | None:
    application = session.get(Application, application_id)
    return ApplicationRead.model_validate(application) if application else None


def conclusion_record(session: Session, application_id: UUID) -> ConclusionRead | None:
    conclusion = ReviewRepository(session).conclusion(application_id)
    return ConclusionRead.model_validate(conclusion) if conclusion else None


def decision_record(session: Session, application_id: UUID) -> DecisionRead | None:
    decision = ReviewRepository(session).decision(application_id)
    return DecisionRead.model_validate(decision) if decision else None


def history_records(session: Session, application_id: UUID) -> list[HistoryRecord]:
    entries = [
        HistoryRecord.model_validate(entry)
        for entry in ApplicationRepository(session).history(application_id)
    ]
    names = full_names(session, {entry.actor_id for entry in entries if entry.actor_id})
    for entry in entries:
        entry.actor_name = names.get(entry.actor_id) if entry.actor_id else None
    return entries

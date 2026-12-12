from uuid import UUID

from sqlalchemy.orm import Session

from app.modules.applications.models import Application
from app.modules.applications.repository import ReviewRepository
from app.modules.applications.schemas import ApplicationRead, ConclusionRead, DecisionRead


def application_record(session: Session, application_id: UUID) -> ApplicationRead | None:
    application = session.get(Application, application_id)
    return ApplicationRead.model_validate(application) if application else None


def conclusion_record(session: Session, application_id: UUID) -> ConclusionRead | None:
    conclusion = ReviewRepository(session).conclusion(application_id)
    return ConclusionRead.model_validate(conclusion) if conclusion else None


def decision_record(session: Session, application_id: UUID) -> DecisionRead | None:
    decision = ReviewRepository(session).decision(application_id)
    return DecisionRead.model_validate(decision) if decision else None

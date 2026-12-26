from uuid import UUID

from sqlalchemy.orm import Session

from app.modules.applications.models import Application
from app.modules.users.public import instead_of


def behalf(session: Session, user_id: UUID | None, application_id: UUID) -> dict[str, object]:
    application = session.get(Application, application_id)
    responsible = application.assigned_analyst_id if application else None
    found = instead_of(session, user_id, responsible)
    return {"instead_of": str(found)} if found else {}

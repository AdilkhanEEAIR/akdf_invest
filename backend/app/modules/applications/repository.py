from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.modules.applications.models import Application, ApplicationStatusHistory


class ApplicationRepository:
    def __init__(self, session: Session) -> None:
        self.session = session

    def add(self, application: Application) -> Application:
        self.session.add(application)
        self.session.flush()
        return application

    def get(self, application_id: UUID) -> Application | None:
        return self.session.get(Application, application_id)

    def for_organization(self, organization_id: UUID) -> list[Application]:
        query = (
            select(Application)
            .where(Application.organization_id == organization_id)
            .order_by(Application.created_at.desc())
        )
        return list(self.session.scalars(query))

    def next_seq(self) -> int:
        current = self.session.scalar(select(func.max(Application.seq)))
        return (current or 0) + 1

    def add_history(self, entry: ApplicationStatusHistory) -> ApplicationStatusHistory:
        last = self.session.scalar(
            select(func.max(ApplicationStatusHistory.position)).where(
                ApplicationStatusHistory.application_id == entry.application_id
            )
        )
        entry.position = (last or 0) + 1
        self.session.add(entry)
        self.session.flush()
        return entry

    def history(self, application_id: UUID) -> list[ApplicationStatusHistory]:
        query = (
            select(ApplicationStatusHistory)
            .where(ApplicationStatusHistory.application_id == application_id)
            .order_by(ApplicationStatusHistory.position)
        )
        return list(self.session.scalars(query))

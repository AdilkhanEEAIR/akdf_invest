from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.modules.applications.models import (
    Application,
    ApplicationStatusHistory,
    Comment,
    Conclusion,
    Decision,
    InfoRequest,
    InfoRequestStatus,
)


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


class InfoRequestRepository:
    def __init__(self, session: Session) -> None:
        self.session = session

    def add(self, request: InfoRequest) -> InfoRequest:
        self.session.add(request)
        self.session.flush()
        return request

    def for_application(self, application_id: UUID) -> list[InfoRequest]:
        query = (
            select(InfoRequest)
            .where(InfoRequest.application_id == application_id)
            .order_by(InfoRequest.created_at, InfoRequest.id)
        )
        return list(self.session.scalars(query))

    def open_for(self, application_id: UUID) -> InfoRequest | None:
        query = select(InfoRequest).where(
            InfoRequest.application_id == application_id,
            InfoRequest.status == InfoRequestStatus.OPEN,
        )
        return self.session.scalars(query).first()

    def get(self, application_id: UUID, request_id: UUID) -> InfoRequest | None:
        request = self.session.get(InfoRequest, request_id)
        return request if request and request.application_id == application_id else None


class ReviewRepository:
    def __init__(self, session: Session) -> None:
        self.session = session

    def add(self, item: Comment | Conclusion | Decision) -> None:
        self.session.add(item)
        self.session.flush()

    def comments(self, application_id: UUID) -> list[Comment]:
        query = (
            select(Comment)
            .where(Comment.application_id == application_id)
            .order_by(Comment.created_at, Comment.id)
        )
        return list(self.session.scalars(query))

    def conclusion(self, application_id: UUID) -> Conclusion | None:
        query = select(Conclusion).where(Conclusion.application_id == application_id)
        return self.session.scalars(query).first()

    def decision(self, application_id: UUID) -> Decision | None:
        query = select(Decision).where(Decision.application_id == application_id)
        return self.session.scalars(query).first()

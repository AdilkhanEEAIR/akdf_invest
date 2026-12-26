from sqlalchemy.orm import Session

from app.modules.applications.public import application_record
from app.modules.portfolio.models import PortfolioProject
from app.modules.users.public import (
    NotificationType,
    UserRole,
    notify,
    organization_user_ids,
    staff_ids,
)


def _params(project: PortfolioProject, title: str) -> dict[str, str]:
    return {"project_id": str(project.id), "project": project.title, "title": title}


def notify_company(
    session: Session, project: PortfolioProject, kind: NotificationType, title: str
) -> None:
    users = organization_user_ids(session, project.organization_id)
    notify(session, users, kind, project.application_id, _params(project, title))


def notify_staff(
    session: Session, project: PortfolioProject, kind: NotificationType, title: str
) -> None:
    application = application_record(session, project.application_id)
    analyst = application.assigned_analyst_id if application else None
    notify(session, [analyst], kind, project.application_id, _params(project, title))


def notify_board(
    session: Session, project: PortfolioProject, kind: NotificationType, title: str
) -> None:
    board = staff_ids(session, UserRole.BOARD)
    notify(session, board, kind, project.application_id, _params(project, title))

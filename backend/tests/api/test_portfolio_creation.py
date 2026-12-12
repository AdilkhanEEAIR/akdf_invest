from uuid import UUID

from alembic import command
from fastapi.testclient import TestClient
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.modules.applications.models import Application
from app.modules.portfolio.models import PortfolioProject
from tests.api.application_helpers import submitted
from tests.api.auth_helpers import CLIENT
from tests.api.test_review_api import APPROVAL, conclude, to_committee, url
from tests.db import alembic_config


def approved(
    applicant: TestClient, analyst: TestClient, board: TestClient, session: Session
) -> str:
    application_id = submitted(applicant, session)
    conclude(analyst, application_id)
    to_committee(analyst, application_id)
    response = board.post(url(application_id, "/decision"), json=APPROVAL, headers=CLIENT)
    assert response.status_code == 201
    return application_id


def test_an_approval_creates_an_active_project(
    applicant: TestClient, analyst: TestClient, board: TestClient, db_session: Session
) -> None:
    application_id = approved(applicant, analyst, board, db_session)

    project = db_session.scalars(select(PortfolioProject)).one()

    assert project.application_id == UUID(application_id)
    assert (project.status, project.invested_amount, project.fund_share_percent) == (
        "active",
        400_000,
        40.0,
    )
    application = db_session.get(Application, project.application_id)
    assert application is not None
    assert application.decided_at is not None
    assert project.planned_jobs == application.new_jobs_count
    assert project.investment_date == application.decided_at.date()
    assert project.planned_exit_date.year - project.investment_date.year == 5


def test_a_rejection_creates_nothing(
    applicant: TestClient, analyst: TestClient, board: TestClient, db_session: Session
) -> None:
    application_id = submitted(applicant, db_session)
    conclude(analyst, application_id)
    to_committee(analyst, application_id)
    board.post(
        url(application_id, "/decision"),
        json={"outcome": "rejected", "rationale": "Проект не соответствует стратегии фонда."},
        headers=CLIENT,
    )

    assert db_session.scalars(select(PortfolioProject)).all() == []


def test_the_migration_adds_projects_for_earlier_approvals(
    applicant: TestClient,
    analyst: TestClient,
    board: TestClient,
    db_session: Session,
    settings: Settings,
) -> None:
    application_id = approved(applicant, analyst, board, db_session)
    db_session.execute(delete(PortfolioProject))
    db_session.commit()
    db_session.close()
    config = alembic_config(settings.database_url)

    command.downgrade(config, "0020")
    command.upgrade(config, "head")

    project = db_session.scalars(select(PortfolioProject)).one()
    assert project.application_id == UUID(application_id)
    assert (project.invested_amount, project.status) == (400_000, "active")

from datetime import UTC, datetime
from uuid import UUID

import pytest
from alembic import command
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import clock
from app.core.config import Settings
from app.core.errors import AppError
from app.modules.applications.models import Application, ReviewStage
from app.modules.applications.stages import (
    advance_stage,
    current_stage,
    on_transition,
    return_stage,
    stages_of,
)
from app.modules.users.models import User
from tests.api.application_helpers import submitted
from tests.api.auth_helpers import CLIENT
from tests.api.test_review_api import APPROVAL, conclude, to_committee, url
from tests.db import alembic_config

NOTE = "Нужны подписанные договоры с поставщиками"


def load(session: Session, application_id: str) -> Application:
    session.expire_all()
    application = session.get(Application, UUID(application_id))
    assert application is not None
    return application


def trail(session: Session, application_id: str) -> list[tuple[str, str | None]]:
    session.expire_all()
    return [(stage.stage_code, stage.outcome) for stage in stages_of(session, UUID(application_id))]


def paused_at(stage: ReviewStage) -> datetime | None:
    return stage.paused_at


def analyst_id(session: Session) -> UUID:
    user_id = session.scalars(select(User.id).where(User.role == "analyst")).first()
    assert user_id is not None
    return user_id


def test_stages_follow_the_application_path(
    applicant: TestClient, analyst: TestClient, board: TestClient, db_session: Session
) -> None:
    application_id = submitted(applicant, db_session)
    application = load(db_session, application_id)
    actor = analyst_id(db_session)

    assert [stage["code"] for stage in application.review_route or []] == [
        "screening",
        "concept",
        "appraisal",
        "committee",
    ]
    assert trail(db_session, application_id) == [("screening", None)]

    advance_stage(db_session, application, actor)
    advance_stage(db_session, application, actor)
    with pytest.raises(AppError) as error:
        advance_stage(db_session, application, actor)
    assert error.value.params == {"reason": "last_review_stage"}
    db_session.commit()

    assert conclude(analyst, application_id).status_code == 200
    assert to_committee(analyst, application_id).json()["status"] == "committee"
    assert trail(db_session, application_id) == [
        ("screening", "passed"),
        ("concept", "passed"),
        ("appraisal", "passed"),
        ("committee", None),
    ]

    decision = board.post(url(application_id, "/decision"), json=APPROVAL, headers=CLIENT)
    assert decision.status_code == 201
    assert trail(db_session, application_id)[-1] == ("committee", "closed")


@pytest.mark.usefixtures("analyst")
def test_a_return_reopens_the_previous_stage(applicant: TestClient, db_session: Session) -> None:
    application_id = submitted(applicant, db_session)
    application = load(db_session, application_id)
    actor = analyst_id(db_session)

    with pytest.raises(AppError) as first:
        return_stage(db_session, application, actor, NOTE)
    assert first.value.params == {"reason": "first_stage"}

    advance_stage(db_session, application, actor)
    with pytest.raises(AppError) as short:
        return_stage(db_session, application, actor, "мало")
    assert short.value.params == {"reason": "note_too_short"}

    reopened = return_stage(db_session, application, actor, NOTE)
    db_session.commit()

    assert (reopened.stage_code, reopened.position) == ("screening", 3)
    assert trail(db_session, application_id) == [
        ("screening", "passed"),
        ("concept", "returned"),
        ("screening", None),
    ]
    returned = stages_of(db_session, UUID(application_id))[1]
    assert returned.note == NOTE


def test_a_pause_over_the_weekend_moves_the_stage_term(
    applicant: TestClient, db_session: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    application_id = submitted(applicant, db_session)
    application = load(db_session, application_id)
    stage = current_stage(db_session, application.id)
    assert stage is not None
    due = stage.due_at

    monkeypatch.setattr(clock, "utc_now", lambda: datetime(2027, 1, 15, 6, 0, tzinfo=UTC))
    on_transition(db_session, application, "T04", None)
    assert paused_at(stage) is not None

    monkeypatch.setattr(clock, "utc_now", lambda: datetime(2027, 1, 19, 6, 0, tzinfo=UTC))
    on_transition(db_session, application, "T05", None)

    assert paused_at(stage) is None
    assert stage.paused_working_days == 2
    assert stage.due_at > due


def test_an_info_request_pauses_the_stage_until_the_answer(
    applicant: TestClient, analyst: TestClient, db_session: Session
) -> None:
    application_id = submitted(applicant, db_session)

    created = analyst.post(
        url(application_id, "/info-requests"), json={"message": NOTE}, headers=CLIENT
    )
    assert created.status_code == 201
    db_session.expire_all()
    stage = current_stage(db_session, UUID(application_id))
    assert stage is not None
    assert stage.paused_at is not None

    answered = applicant.post(
        url(application_id, f"/info-requests/{created.json()['id']}/respond"),
        json={"response_message": "Договоры приложены"},
        headers=CLIENT,
    )
    assert answered.status_code == 200
    db_session.expire_all()
    resumed = current_stage(db_session, UUID(application_id))
    assert resumed is not None
    assert resumed.paused_at is None


def test_a_withdrawal_closes_the_open_stage(applicant: TestClient, db_session: Session) -> None:
    application_id = submitted(applicant, db_session)

    response = applicant.post(
        url(application_id, "/withdraw"), json={"reason": "Нашли другого инвестора"}, headers=CLIENT
    )

    assert response.status_code == 200
    assert trail(db_session, application_id) == [("screening", "closed")]


def test_the_migration_gives_open_applications_a_stage(
    applicant: TestClient,
    analyst: TestClient,
    db_session: Session,
    settings: Settings,
) -> None:
    in_review = submitted(applicant, db_session)
    asking = submitted(applicant, db_session)
    analyst.post(url(asking, "/info-requests"), json={"message": NOTE}, headers=CLIENT)
    at_committee = submitted(applicant, db_session)
    conclude(analyst, at_committee)
    to_committee(analyst, at_committee)
    db_session.close()

    config = alembic_config(settings.database_url)
    command.downgrade(config, "0026")
    command.upgrade(config, "0027")

    def only(application_id: str) -> ReviewStage:
        db_session.expire_all()
        stages = stages_of(db_session, UUID(application_id))
        assert len(stages) == 1
        return stages[0]

    assert only(in_review).stage_code == "appraisal"
    assert only(in_review).paused_at is None
    assert only(asking).stage_code == "appraisal"
    assert only(asking).paused_at is not None
    assert only(at_committee).stage_code == "committee"
    assert load(db_session, in_review).review_route is not None

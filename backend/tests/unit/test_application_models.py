from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core import clock
from app.modules.applications.models import (
    Application,
    ApplicationStatus,
    ApplicationStatusHistory,
    WizardStep,
)
from app.modules.applications.repository import ApplicationRepository
from app.modules.organizations.models import Organization
from app.modules.rules.evaluation_repository import RuleEvaluationRepository
from app.modules.rules.models import RuleEvaluation
from app.modules.rules.repository import ReferenceRepository
from app.modules.users.models import User, UserRole
from tests.unit.test_user_services import organization_fields

NOW = datetime(2026, 12, 13, 9, 0, tzinfo=UTC)


@pytest.fixture
def draft(db_session: Session) -> Application:
    organization = Organization(**organization_fields(country_code="KG"))
    db_session.add(organization)
    user = User(
        email="owner@example.test",
        password_hash="hash",
        full_name="Асель",
        role=UserRole.APPLICANT,
    )
    db_session.add(user)
    db_session.flush()
    profile = ReferenceRepository(db_session).active_profile()
    assert profile is not None
    return ApplicationRepository(db_session).add(
        Application(
            fund_profile_id=profile.id, organization_id=organization.id, created_by_id=user.id
        )
    )


def test_new_application_is_an_empty_draft(draft: Application) -> None:
    assert draft.status == ApplicationStatus.DRAFT
    assert draft.current_step == WizardStep.COMPANY
    assert draft.version == 1
    assert draft.other_financing == 0
    assert draft.number is None
    assert draft.title is None


def test_unknown_status_is_rejected_by_the_database(
    db_session: Session, draft: Application
) -> None:
    draft.status = "archived"

    with pytest.raises(IntegrityError):
        db_session.flush()


def test_submission_numbers_are_sequential_and_unique(
    db_session: Session, draft: Application
) -> None:
    repository = ApplicationRepository(db_session)
    assert repository.next_seq() == 1

    draft.seq = repository.next_seq()
    draft.number = "APP-000001"
    db_session.flush()

    assert repository.next_seq() == 2
    assert repository.for_organization(draft.organization_id) == [draft]


def test_history_is_returned_in_order(
    db_session: Session, draft: Application, monkeypatch: pytest.MonkeyPatch
) -> None:
    repository = ApplicationRepository(db_session)
    for minutes, (code, from_status, to_status) in enumerate(
        [("T01", "draft", "submitted"), ("T02", "submitted", "prescreening")]
    ):
        monkeypatch.setattr(clock, "utc_now", lambda m=minutes: NOW + timedelta(minutes=m))
        repository.add_history(
            ApplicationStatusHistory(
                application_id=draft.id,
                transition_code=code,
                from_status=from_status,
                to_status=to_status,
                actor_role="system",
            )
        )

    assert [entry.transition_code for entry in repository.history(draft.id)] == ["T01", "T02"]


def test_latest_rule_evaluation_wins(
    db_session: Session, draft: Application, monkeypatch: pytest.MonkeyPatch
) -> None:
    repository = RuleEvaluationRepository(db_session)
    for minutes, overall in enumerate(["not_eligible", "eligible"]):
        monkeypatch.setattr(clock, "utc_now", lambda m=minutes: NOW + timedelta(minutes=m))
        repository.add(
            RuleEvaluation(
                application_id=draft.id,
                fund_profile_id=draft.fund_profile_id,
                fund_profile_version=1,
                overall=overall,
                results=[],
                input_snapshot={},
            )
        )

    latest = repository.latest(draft.id)
    assert latest is not None
    assert latest.overall == "eligible"
    assert latest.created_at == NOW + timedelta(minutes=1)


def test_history_keeps_insert_order_when_times_are_equal(
    db_session: Session, draft: Application, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(clock, "utc_now", lambda: NOW)
    repository = ApplicationRepository(db_session)
    codes = ["T01", "T02", "T03", "T04", "T05"]
    for code in codes:
        repository.add_history(
            ApplicationStatusHistory(
                application_id=draft.id,
                transition_code=code,
                to_status="in_review",
                actor_role="system",
            )
        )

    history = repository.history(draft.id)
    assert [entry.transition_code for entry in history] == codes
    assert [entry.position for entry in history] == [1, 2, 3, 4, 5]

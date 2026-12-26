from datetime import UTC, date, datetime
from uuid import uuid4

import pytest
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import clock
from app.core.errors import AppError
from app.core.jobs.public import Job
from app.modules.applications import service
from app.modules.applications.models import ApplicationStatus, WizardStep
from app.modules.applications.prescreening import run_prescreening
from app.modules.applications.repository import ApplicationRepository
from app.modules.applications.schemas import ApplicationUpdate
from app.modules.organizations.public import OrganizationUpdate, update_organization
from app.modules.rules.repository import ReferenceRepository
from app.modules.users.models import UserRole
from app.modules.users.public import UserRead, get_user
from tests.factories import Draft, attach_required_documents, make_draft, make_staff

NOW = datetime(2026, 12, 31, 10, 0, tzinfo=UTC)


@pytest.fixture(autouse=True)
def frozen_clock(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(clock, "utc_now", lambda: NOW)


@pytest.fixture
def draft(db_session: Session) -> Draft:
    return make_draft(db_session)


@pytest.fixture
def owner(db_session: Session, draft: Draft) -> UserRead:
    user = get_user(db_session, draft.owner.id)
    assert user is not None
    return user


def staff(db_session: Session, role: UserRole) -> UserRead:
    user = get_user(db_session, make_staff(db_session, role).id)
    assert user is not None
    return user


def complete_fields(db_session: Session, **overrides: object) -> ApplicationUpdate:
    references = ReferenceRepository(db_session)
    sector = next(item for item in references.sectors() if item.code == "agro_industry")
    region = references.regions()[0]
    values: dict[str, object] = {
        "version": 1,
        "title": "Переработка плодов и ягод",
        "sector_id": sector.id,
        "project_region_id": region.id,
        "description": "Строительство цеха по переработке плодов и ягод. " * 6,
        "goals": "Создать рабочие места и увеличить экспорт продукции региона.",
        "new_jobs_count": 40,
        "planned_start_date": date(2027, 3, 1),
        "implementation_months": 24,
        "prohibited_flags": {
            "defense_dual_use": False,
            "gambling": False,
            "forced_or_child_labor": False,
            "political_parties": False,
        },
        "financing_type": "equity",
        "total_project_cost": 1_000_000,
        "requested_amount": 400_000,
        "own_contribution": 600_000,
        "investment_term_months": 60,
        "current_annual_revenue": 300_000,
        "projected_annual_revenue": 900_000,
        "projected_annual_net_profit": 150_000,
        "payback_months": 48,
        "exit_strategy": "founders_buyback",
    }
    return ApplicationUpdate.model_validate(values | overrides)


def filled(db_session: Session, owner: UserRead, draft: Draft, **overrides: object) -> None:
    changes = complete_fields(db_session, version=draft.application.version, **overrides)
    service.update_draft(db_session, owner, draft.application.id, changes)
    attach_required_documents(db_session, draft.application.id, owner.id)


def test_only_applicants_create_drafts(db_session: Session, owner: UserRead) -> None:
    created = service.create_draft(db_session, owner)

    assert created.status == ApplicationStatus.DRAFT
    assert created.organization_id == owner.organization_id
    with pytest.raises(AppError) as error:
        service.create_draft(db_session, staff(db_session, UserRole.ANALYST))
    assert error.value.code == "auth.forbidden"


def test_draft_update_saves_fields_and_bumps_the_version(
    db_session: Session, owner: UserRead, draft: Draft
) -> None:
    filled(db_session, owner, draft)

    assert draft.application.title == "Переработка плодов и ягод"
    assert draft.application.version == 2


def test_draft_update_rejects_unknown_references(
    db_session: Session, owner: UserRead, draft: Draft
) -> None:
    with pytest.raises(AppError) as error:
        service.update_draft(
            db_session, owner, draft.application.id, ApplicationUpdate(version=1, sector_id=uuid4())
        )

    assert error.value.code == "validation.failed"
    assert error.value.details is not None
    assert error.value.details[0].field == "sector_id"


def test_incomplete_submission_lists_what_is_missing(
    db_session: Session, owner: UserRead, draft: Draft
) -> None:
    service.update_draft(
        db_session, owner, draft.application.id, ApplicationUpdate(version=1, title="Новый проект")
    )

    with pytest.raises(AppError) as error:
        service.submit(db_session, owner, draft.application.id, consent_accepted=False)

    assert error.value.code == "application.incomplete"
    fields = [detail.field for detail in error.value.details or []]
    assert "title" not in fields
    assert {"sector_id", "requested_amount", "consent_accepted"} <= set(fields)
    assert draft.application.status == ApplicationStatus.DRAFT


def test_inconsistent_finances_are_reported(
    db_session: Session, owner: UserRead, draft: Draft
) -> None:
    filled(
        db_session,
        owner,
        draft,
        requested_amount=1_200_000,
        projected_annual_net_profit=900_000,
        planned_start_date=date(2026, 1, 1),
    )

    with pytest.raises(AppError) as error:
        service.submit(db_session, owner, draft.application.id, consent_accepted=True)

    problems = {(detail.field, detail.code) for detail in error.value.details or []}
    assert problems == {
        ("requested_amount", "greater_than_total"),
        ("total_project_cost", "sources_mismatch"),
        ("projected_annual_net_profit", "not_less_than_revenue"),
        ("planned_start_date", "in_past"),
    }


def test_submission_numbers_snapshots_and_prescreens(
    db_session: Session, owner: UserRead, draft: Draft
) -> None:
    filled(db_session, owner, draft)

    application = service.submit(db_session, owner, draft.application.id, consent_accepted=True)

    assert application.status == ApplicationStatus.SUBMITTED
    job = db_session.scalars(select(Job).where(Job.kind == "prescreening.run")).one()
    assert (job.kind, job.dedupe_key) == ("prescreening.run", f"prescreening:{application.id}")
    assert run_prescreening(db_session, application.id) == {"overall": "eligible"}
    assert application.status == ApplicationStatus.IN_REVIEW
    assert application.number == "APP-000001"
    assert application.submitted_at == NOW
    assert application.decision_due_at == datetime(2027, 2, 28, 10, 0, tzinfo=UTC)
    assert application.company_snapshot is not None
    assert application.company_snapshot["inn"] == "01234567890123"
    history = ApplicationRepository(db_session).history(application.id)
    assert [entry.transition_code for entry in history] == ["T01", "T02", "T03"]
    evaluation = service.evaluation_of(db_session, owner, application.id, "en")
    assert evaluation.overall == "eligible"
    assert evaluation.results[2].explanation == "Fund share of 40% does not exceed the 49% limit"


def test_a_project_that_breaks_a_rule_still_reaches_the_analyst(
    db_session: Session, owner: UserRead, draft: Draft
) -> None:
    filled(db_session, owner, draft, requested_amount=600_000, own_contribution=400_000)

    application = service.submit(db_session, owner, draft.application.id, consent_accepted=True)
    run_prescreening(db_session, application.id)

    assert application.status == ApplicationStatus.IN_REVIEW
    evaluation = service.evaluation_of(db_session, owner, application.id, "ky")
    assert evaluation.overall == "not_eligible"
    assert evaluation.results[2].explanation.startswith("Фонддун үлүшү 60%")


def test_submitted_application_is_no_longer_editable(
    db_session: Session, owner: UserRead, draft: Draft
) -> None:
    filled(db_session, owner, draft)
    service.submit(db_session, owner, draft.application.id, consent_accepted=True)

    with pytest.raises(AppError) as error:
        service.update_draft(
            db_session,
            owner,
            draft.application.id,
            ApplicationUpdate(version=draft.application.version),
        )

    assert error.value.code == "application.not_editable"


def test_withdrawal_keeps_the_reason_and_is_final(
    db_session: Session, owner: UserRead, draft: Draft
) -> None:
    filled(db_session, owner, draft)
    service.submit(db_session, owner, draft.application.id, consent_accepted=True)

    application = service.withdraw(
        db_session, owner, draft.application.id, "Нашли другого инвестора"
    )

    assert application.status == ApplicationStatus.WITHDRAWN
    assert application.withdrawal_reason == "Нашли другого инвестора"
    with pytest.raises(AppError) as error:
        service.withdraw(db_session, owner, draft.application.id, None)
    assert error.value.code == "application.invalid_transition"


def test_each_role_sees_only_its_applications(
    db_session: Session, owner: UserRead, draft: Draft
) -> None:
    other = make_draft(db_session, inn="99999999999999")
    analyst = staff(db_session, UserRole.ANALYST)
    board = staff(db_session, UserRole.BOARD)
    admin = staff(db_session, UserRole.ADMIN)

    def visible(user: UserRead) -> set[str]:
        return {str(item.id) for item in service.list_applications(db_session, user)}

    assert visible(owner) == {str(draft.application.id)}
    assert visible(analyst) == set()
    assert visible(admin) == {str(draft.application.id), str(other.application.id)}

    filled(db_session, owner, draft)
    service.submit(db_session, owner, draft.application.id, consent_accepted=True)

    assert visible(analyst) == {str(draft.application.id)}
    assert visible(board) == set()
    with pytest.raises(AppError) as error:
        service.get_accessible_application(db_session, board, draft.application.id)
    assert error.value.code == "resource.not_found"
    with pytest.raises(AppError):
        service.get_accessible_application(db_session, owner, other.application.id)


def test_board_sees_applications_from_the_committee_onwards(
    db_session: Session, owner: UserRead, draft: Draft
) -> None:
    board = staff(db_session, UserRole.BOARD)
    filled(db_session, owner, draft)
    service.submit(db_session, owner, draft.application.id, consent_accepted=True)
    draft.application.status = ApplicationStatus.COMMITTEE

    assert service.can_view(db_session, board, draft.application)
    service.withdraw(db_session, owner, draft.application.id, None)
    assert service.can_view(db_session, board, draft.application)


def test_only_an_analyst_reruns_the_rules(
    db_session: Session, owner: UserRead, draft: Draft
) -> None:
    analyst = staff(db_session, UserRole.ANALYST)
    filled(db_session, owner, draft)
    service.submit(db_session, owner, draft.application.id, consent_accepted=True)

    result = service.reevaluate(db_session, analyst, draft.application.id)

    assert result.overall == "eligible"
    with pytest.raises(AppError) as error:
        service.reevaluate(db_session, owner, draft.application.id)
    assert error.value.code == "auth.forbidden"


def test_draft_has_no_evaluation_yet(db_session: Session, owner: UserRead, draft: Draft) -> None:
    with pytest.raises(AppError) as error:
        service.evaluation_of(db_session, owner, draft.application.id, "ru")

    assert error.value.code == "resource.not_found"


@pytest.mark.parametrize(
    ("start", "months", "expected"),
    [
        (datetime(2026, 12, 31, tzinfo=UTC), 2, datetime(2027, 2, 28, tzinfo=UTC)),
        (datetime(2027, 12, 31, tzinfo=UTC), 2, datetime(2028, 2, 29, tzinfo=UTC)),
        (datetime(2026, 1, 15, tzinfo=UTC), 2, datetime(2026, 3, 15, tzinfo=UTC)),
        (datetime(2026, 11, 30, tzinfo=UTC), 14, datetime(2028, 1, 30, tzinfo=UTC)),
    ],
)
def test_decision_deadline_adds_calendar_months(
    start: datetime, months: int, expected: datetime
) -> None:
    assert service.add_calendar_months(start, months) == expected


def test_non_draft_is_not_editable(db_session: Session, owner: UserRead, draft: Draft) -> None:
    draft.application.status = ApplicationStatus.IN_REVIEW

    with pytest.raises(AppError) as error:
        service.update_draft(
            db_session,
            owner,
            draft.application.id,
            ApplicationUpdate(version=draft.application.version),
        )

    assert error.value.code == "application.not_editable"


def save(db_session: Session, owner: UserRead, draft: Draft, **values: object) -> None:
    changes = ApplicationUpdate.model_validate({"version": draft.application.version, **values})
    service.update_draft(db_session, owner, draft.application.id, changes)


def test_a_single_field_is_saved_without_the_rest(
    db_session: Session, owner: UserRead, draft: Draft
) -> None:
    save(db_session, owner, draft, title="Только название")

    assert draft.application.title == "Только название"
    assert draft.application.description is None
    assert draft.application.version == 2


def test_stale_version_is_a_conflict(db_session: Session, owner: UserRead, draft: Draft) -> None:
    save(db_session, owner, draft, title="Первая вкладка")

    with pytest.raises(AppError) as error:
        service.update_draft(
            db_session,
            owner,
            draft.application.id,
            ApplicationUpdate(version=1, title="Вторая вкладка"),
        )

    assert error.value.code == "application.version_conflict"
    assert error.value.status_code == 409
    assert draft.application.title == "Первая вкладка"
    assert draft.application.version == 2


def test_moving_past_the_company_step_needs_nothing(
    db_session: Session, owner: UserRead, draft: Draft
) -> None:
    save(db_session, owner, draft, current_step="project")

    assert draft.application.current_step == WizardStep.PROJECT


def test_moving_forward_checks_every_passed_step(
    db_session: Session, owner: UserRead, draft: Draft
) -> None:
    save(db_session, owner, draft, current_step="project")

    with pytest.raises(AppError) as error:
        save(db_session, owner, draft, title="Переработка плодов", current_step="review")

    assert error.value.code == "application.incomplete"
    fields = {detail.field for detail in error.value.details or []}
    assert {"sector_id", "description", "total_project_cost", "exit_strategy"} <= fields
    assert "title" not in fields
    db_session.refresh(draft.application)
    assert draft.application.current_step == WizardStep.PROJECT
    assert draft.application.title is None
    assert draft.application.version == 2


def test_finance_step_reports_wrong_sources(
    db_session: Session, owner: UserRead, draft: Draft
) -> None:
    filled(db_session, owner, draft, own_contribution=500_000)

    with pytest.raises(AppError) as error:
        save(db_session, owner, draft, current_step="review")

    details = [(detail.field, detail.code) for detail in error.value.details or []]
    assert details == [("total_project_cost", "sources_mismatch")]


def test_complete_steps_lead_to_review_and_back(
    db_session: Session, owner: UserRead, draft: Draft
) -> None:
    filled(db_session, owner, draft)

    save(db_session, owner, draft, current_step="review")
    save(db_session, owner, draft, current_step="company")

    assert draft.application.current_step == WizardStep.COMPANY


def test_short_text_is_saved_but_blocks_the_next_step(
    db_session: Session, owner: UserRead, draft: Draft
) -> None:
    save(db_session, owner, draft, current_step="project")
    save(db_session, owner, draft, title="Цех", description="Начало описания")

    assert draft.application.description == "Начало описания"
    with pytest.raises(AppError) as error:
        save(db_session, owner, draft, current_step="finance")

    details = {(detail.field, detail.code) for detail in error.value.details or []}
    assert {("title", "too_short"), ("description", "too_short")} <= details


def test_short_text_blocks_the_submission(
    db_session: Session, owner: UserRead, draft: Draft
) -> None:
    filled(db_session, owner, draft, goals="Коротко о целях")

    with pytest.raises(AppError) as error:
        service.submit(db_session, owner, draft.application.id, consent_accepted=True)

    assert ("goals", "too_short") in {
        (detail.field, detail.code) for detail in error.value.details or []
    }


def test_a_company_without_whole_shares_cannot_submit(db_session: Session) -> None:
    draft = make_draft(db_session)
    owner = UserRead.model_validate(draft.owner)
    changed = OrganizationUpdate.model_validate(
        {"founders": [{"full_name": "Асанов Эмиль", "share_percent": 75}], "managers": []}
    )
    update_organization(db_session, draft.organization.id, changed)

    with pytest.raises(AppError) as refused:
        service.submit(db_session, owner, draft.application.id, consent_accepted=True)

    codes = {detail.field: detail.code for detail in refused.value.details or []}
    assert codes["founders"] == "shares_not_whole"
    assert codes["managers"] == "required"

from datetime import UTC, date, datetime
from uuid import uuid4

import pytest
from sqlalchemy.orm import Session

from app.core import clock
from app.core.errors import AppError
from app.modules.applications import service
from app.modules.applications.models import ApplicationStatus
from app.modules.applications.schemas import ApplicationUpdate
from app.modules.rules.repository import ReferenceRepository
from app.modules.users.models import UserRole
from app.modules.users.public import UserRead, get_user
from tests.factories import Draft, make_draft, make_staff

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
    service.update_draft(
        db_session, owner, draft.application.id, complete_fields(db_session, **overrides)
    )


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
            db_session, owner, draft.application.id, ApplicationUpdate(sector_id=uuid4())
        )

    assert error.value.code == "validation.failed"
    assert error.value.details is not None
    assert error.value.details[0].field == "sector_id"


def test_non_draft_is_not_editable(db_session: Session, owner: UserRead, draft: Draft) -> None:
    draft.application.status = ApplicationStatus.IN_REVIEW

    with pytest.raises(AppError) as error:
        service.update_draft(db_session, owner, draft.application.id, ApplicationUpdate())

    assert error.value.code == "application.not_editable"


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
    assert visible(board) == set()
    assert visible(admin) == {str(draft.application.id), str(other.application.id)}
    with pytest.raises(AppError) as error:
        service.get_accessible_application(db_session, analyst, draft.application.id)
    assert error.value.code == "resource.not_found"
    with pytest.raises(AppError):
        service.get_accessible_application(db_session, owner, other.application.id)

    draft.application.status = ApplicationStatus.IN_REVIEW
    assert visible(analyst) == {str(draft.application.id)}
    assert {
        str(item.id)
        for item in service.list_applications(db_session, analyst, ApplicationStatus.COMMITTEE)
    } == set()


def test_board_sees_applications_from_the_committee_onwards(
    db_session: Session, draft: Draft
) -> None:
    board = staff(db_session, UserRole.BOARD)
    draft.application.status = ApplicationStatus.IN_REVIEW
    assert not service.can_view(db_session, board, draft.application)

    draft.application.status = ApplicationStatus.COMMITTEE
    assert service.can_view(db_session, board, draft.application)

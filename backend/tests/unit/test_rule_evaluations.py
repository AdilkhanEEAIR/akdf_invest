from uuid import uuid4

from sqlalchemy.orm import Session

from app.modules.rules.public import (
    RuleInput,
    active_profile,
    latest_evaluation,
    sector_code,
    store_evaluation,
)
from app.modules.rules.repository import ReferenceRepository
from tests.factories import make_draft


def test_active_profile_is_validated(db_session: Session) -> None:
    profile = active_profile(db_session)

    assert profile.version == 1
    assert profile.config.decision_deadline_months == 2


def test_sector_code_is_resolved_for_active_sectors(db_session: Session) -> None:
    sector = ReferenceRepository(db_session).sectors()[0]

    assert sector_code(db_session, sector.id) == sector.code
    assert sector_code(db_session, uuid4()) is None
    assert sector_code(db_session, None) is None


def test_stored_evaluation_is_read_in_every_language(db_session: Session) -> None:
    draft = make_draft(db_session)
    data = RuleInput(
        country_code="KG",
        financing_type="loan",
        requested_amount=600,
        total_project_cost=1_000,
        investment_term_months=60,
    )

    store_evaluation(
        db_session, application_id=draft.application.id, data=data, triggered_by_id=None
    )

    explanations = {}
    for locale in ("ru", "ky", "en"):
        stored = latest_evaluation(db_session, draft.application.id, locale)
        assert stored is not None
        assert stored.overall == "not_eligible"
        assert stored.fund_profile_version == 1
        explanations[locale] = next(r.explanation for r in stored.results if r.code == "R-002")
    assert explanations["en"].startswith("The fund does not issue loans")
    assert explanations["ky"].startswith("Фонд кредит")
    assert explanations["ru"].startswith("Фонд не выдаёт кредиты")


def test_no_evaluation_means_none(db_session: Session) -> None:
    assert latest_evaluation(db_session, make_draft(db_session).application.id, "ru") is None

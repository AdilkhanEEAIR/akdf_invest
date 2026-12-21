import copy
from typing import Any
from uuid import uuid4

import pytest
from pydantic import ValidationError
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.modules.organizations.models import Organization
from app.modules.organizations.public import OrganizationCreate, create_organization
from app.modules.rules.public import FundProfileConfig, RulesText
from app.modules.rules.repository import ReferenceRepository
from app.modules.rules.schemas import default_review_route
from app.modules.scoring.dataset import PRIORITY_SECTORS
from tests.unit.test_user_services import organization_fields


def active_config(session: Session) -> dict[str, Any]:
    profile = ReferenceRepository(session).active_profile()
    assert profile is not None
    return copy.deepcopy(profile.config)


def test_migration_loads_the_default_profile_and_references(db_session: Session) -> None:
    repository = ReferenceRepository(db_session)
    profile = repository.active_profile()

    assert profile is not None
    assert profile.code == "default"
    config = FundProfileConfig.model_validate(profile.config)
    assert config.parameters["max_fund_share_percent"] == 49
    assert config.parameters["max_investment_term_months"] == 84
    assert config.parameters["min_investment_amount"] == 200_000
    assert config.parameters["max_investment_amount"] == 20_000_000
    assert config.parameters["min_own_contribution_percent"] == 51
    priority = config.parameters["priority_sector_codes"]
    assert isinstance(priority, list)
    assert len(priority) == 19
    assert set(priority) == PRIORITY_SECTORS
    assert {sector.code for sector in repository.sectors()} - set(priority) == {"other"}
    assert [rule.code for rule in config.rules] == [f"R-00{index}" for index in range(1, 10)]
    text = RulesText.model_validate(profile.rules_text)
    assert len(text.ru) == len(text.ky) == len(text.en) == 8
    assert len(repository.sectors()) == 20
    assert len(repository.regions()) == 9


@pytest.mark.parametrize(
    ("change", "message"),
    [
        (lambda c: c["rules"].append(dict(c["rules"][0])), "unique"),
        (lambda c: c["rules"][0].update(parameter="missing"), "unknown parameter"),
        (lambda c: c["parameters"].update(max_fund_share_percent=["49"]), "must be a number"),
        (lambda c: c["rules"][2].update(inputs=["requested_amount"]), "needs 2 inputs"),
        (lambda c: c.update(currency="usd"), "currency"),
    ],
)
def test_invalid_profile_config_is_rejected(db_session: Session, change: Any, message: str) -> None:
    config = active_config(db_session)
    change(config)

    with pytest.raises(ValidationError, match=message):
        FundProfileConfig.model_validate(config)


def route_without_committee(config: dict[str, Any]) -> None:
    config["review_route"] = [
        stage for stage in config["review_route"] if stage["code"] != "committee"
    ]


def committee_first(config: dict[str, Any]) -> None:
    route = config["review_route"]
    config["review_route"] = [route[-1], *route[:-1]]


def only_committee(config: dict[str, Any]) -> None:
    config["review_route"] = config["review_route"][-1:]


def repeated_code(config: dict[str, Any]) -> None:
    config["review_route"][1]["code"] = config["review_route"][0]["code"]


@pytest.mark.parametrize(
    ("change", "message"),
    [
        (route_without_committee, "exactly one committee"),
        (committee_first, "exactly one committee"),
        (only_committee, "at least one in_review"),
        (repeated_code, "codes must be unique"),
        (lambda c: c["review_route"][0].update(working_days=0), "greater than or equal to 1"),
        (lambda c: c["review_route"][0].update(working_days=61), "less than or equal to 60"),
        (lambda c: c["review_route"][0].update(code="Stage 1"), "pattern"),
        (lambda c: c["review_route"][0]["names"].update(ky=""), "at least 1 character"),
        (lambda c: c.update(holidays=["2027-01-01", "2027-01-01"]), "must not repeat"),
        (lambda c: c.update(utc_offset_hours=15), "less than or equal to 14"),
    ],
)
def test_invalid_review_route_is_rejected(db_session: Session, change: Any, message: str) -> None:
    config = active_config(db_session)
    config.setdefault("review_route", [stage.model_dump() for stage in default_review_route()])
    change(config)

    with pytest.raises(ValidationError, match=message):
        FundProfileConfig.model_validate(config)


def test_a_profile_without_a_route_gets_the_default_one(db_session: Session) -> None:
    config = active_config(db_session)
    for field in ("review_route", "holidays", "utc_offset_hours"):
        config.pop(field, None)

    profile = FundProfileConfig.model_validate(config)

    assert [stage.code for stage in profile.review_route] == [
        "screening",
        "concept",
        "appraisal",
        "committee",
    ]
    assert [stage.working_days for stage in profile.review_route] == [5, 10, 20, 5]
    assert sum(stage.working_days for stage in profile.review_route) == 40
    assert profile.review_route[0].names.ky == "Алгачкы тандоо"
    assert profile.holidays == []
    assert profile.utc_offset_hours == 6


def test_rules_text_must_match_in_every_language() -> None:
    item = {"id": "share", "title": "Доля", "body": "Не больше 49%"}

    with pytest.raises(ValidationError, match="same conditions"):
        RulesText.model_validate({"ru": [item], "ky": [item | {"id": "term"}], "en": [item]})


def test_organization_accepts_a_known_region(db_session: Session) -> None:
    region = ReferenceRepository(db_session).regions()[0]

    organization = create_organization(
        db_session, OrganizationCreate.model_validate(organization_fields(region_id=region.id))
    )

    assert organization.region_id == region.id


def test_organization_rejects_an_unknown_region(db_session: Session) -> None:
    with pytest.raises(AppError) as error:
        create_organization(
            db_session, OrganizationCreate.model_validate(organization_fields(region_id=uuid4()))
        )

    assert error.value.code == "validation.failed"
    assert error.value.details is not None
    assert error.value.details[0].field == "region_id"


def test_database_enforces_the_region_reference(db_session: Session) -> None:
    db_session.add(Organization(**organization_fields(country_code="KG", region_id=uuid4())))

    with pytest.raises(IntegrityError, match="FOREIGN KEY"):
        db_session.flush()


def test_organization_requires_a_region() -> None:
    fields = organization_fields()
    del fields["region_id"]

    with pytest.raises(ValidationError) as error:
        OrganizationCreate.model_validate(fields)

    assert error.value.errors()[0]["loc"] == ("region_id",)


def test_database_requires_a_region(db_session: Session) -> None:
    db_session.add(Organization(**organization_fields(country_code="KG", region_id=None)))

    with pytest.raises(IntegrityError, match="NOT NULL"):
        db_session.flush()

from datetime import UTC, date, datetime
from typing import Any

import pytest
from pydantic import ValidationError
from sqlalchemy.orm import Session

from app.modules.organizations.public import (
    OrganizationCreate,
    OrganizationUpdate,
    create_organization,
    inn_taken,
)
from app.modules.users.public import (
    NewUser,
    UserRole,
    create_user,
    email_taken,
    get_credentials,
    get_user,
    record_login,
)
from app.modules.users.repository import UserRepository
from tests.factories import BISHKEK_REGION_ID


def organization_fields(**overrides: Any) -> dict[str, Any]:
    fields: dict[str, Any] = {
        "legal_name": "ОсОО «Ала-Тоо Агро»",
        "legal_form": "llc",
        "inn": "01234567890123",
        "registration_date": date(2019, 3, 14),
        "region_id": BISHKEK_REGION_ID,
        "address": "Бишкек, ул. Примерная, 1",
        "director_full_name": "Токтогулова Асель",
        "contact_phone": "+996555000111",
        "contact_email": "office@example.test",
        "employees_count": 25,
    }
    return fields | overrides


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("inn", "123"),
        ("contact_phone", "+7 999 000 11 22"),
        ("contact_email", "office"),
        ("registration_date", date(2999, 1, 1)),
        ("employees_count", -1),
        ("website", "ftp://example.test"),
        ("legal_form", "llp"),
    ],
)
def test_organization_fields_are_validated(field: str, value: object) -> None:
    with pytest.raises(ValidationError) as error:
        OrganizationCreate.model_validate(organization_fields(**{field: value}))

    assert error.value.errors()[0]["loc"] == (field,)


def test_organization_defaults_to_kyrgyzstan_and_trims_text() -> None:
    organization = OrganizationCreate.model_validate(organization_fields(address="  Ош, 2  "))

    assert organization.country_code == "KG"
    assert organization.address == "Ош, 2"


def test_users_and_organizations_are_created_and_found(db_session: Session) -> None:
    organization = create_organization(
        db_session, OrganizationCreate.model_validate(organization_fields())
    )
    user = create_user(
        db_session,
        NewUser(
            email="Owner@Example.Test",
            password_hash="hash",
            full_name="Асель",
            role=UserRole.APPLICANT,
            organization_id=organization.id,
        ),
    )

    assert inn_taken(db_session, "01234567890123")
    assert not inn_taken(db_session, "99999999999999")
    assert email_taken(db_session, "owner@example.test")
    assert get_user(db_session, user.id) == user
    credentials = get_credentials(db_session, "OWNER@example.test")
    assert credentials is not None
    assert credentials.password_hash == "hash"
    assert credentials.organization_id == organization.id
    assert get_credentials(db_session, "nobody@example.test") is None


def test_record_login_sets_the_time(db_session: Session) -> None:
    user = create_user(
        db_session,
        NewUser(email="a@example.test", password_hash="hash", full_name="А", role=UserRole.ADMIN),
    )
    moment = datetime(2026, 12, 12, 9, 0, tzinfo=UTC)

    record_login(db_session, user.id, moment)

    stored = UserRepository(db_session).get(user.id)
    assert stored is not None
    assert stored.last_login_at == moment


@pytest.mark.parametrize("field", ["region_id", "legal_name", "employees_count"])
def test_organization_update_cannot_clear_a_required_field(field: str) -> None:
    with pytest.raises(ValidationError, match=field):
        OrganizationUpdate.model_validate({field: None})


def test_organization_update_can_clear_the_website() -> None:
    assert OrganizationUpdate.model_validate({"website": None}).website is None

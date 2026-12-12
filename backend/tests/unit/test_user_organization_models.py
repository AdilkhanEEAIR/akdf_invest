from datetime import UTC, date, datetime, timedelta
from uuid import uuid4

import pytest
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core import clock
from app.modules.organizations.models import LegalForm, Organization
from app.modules.organizations.repository import OrganizationRepository
from app.modules.users.models import User, UserRole
from app.modules.users.repository import UserRepository
from tests.factories import BISHKEK_REGION_ID


def make_organization(inn: str = "01234567890123") -> Organization:
    return Organization(
        legal_name="ОсОО «Ала-Тоо Агро»",
        legal_form=LegalForm.LLC,
        inn=inn,
        registration_date=date(2019, 3, 14),
        country_code="KG",
        region_id=BISHKEK_REGION_ID,
        address="Бишкек, ул. Примерная, 1",
        director_full_name="Иванов Иван Иванович",
        contact_phone="+996555000111",
        contact_email="office@example.test",
        employees_count=25,
    )


def make_user(email: str = "Owner@Example.Test", role: str = UserRole.APPLICANT) -> User:
    return User(email=email, password_hash="hash", full_name="Тестовый Пользователь", role=role)


def test_organization_inn_is_unique(db_session: Session) -> None:
    repository = OrganizationRepository(db_session)
    repository.add(make_organization())

    assert repository.inn_exists("01234567890123")
    with pytest.raises(IntegrityError):
        repository.add(make_organization())


def test_user_email_is_normalized_and_unique_regardless_of_case(db_session: Session) -> None:
    repository = UserRepository(db_session)
    user = repository.add(make_user())

    assert user.email == "owner@example.test"
    assert repository.get_by_email("  OWNER@example.test ") is user
    assert repository.email_exists("owner@EXAMPLE.test")
    with pytest.raises(IntegrityError):
        repository.add(make_user(email="owner@example.TEST"))


def test_user_role_is_checked_by_the_database(db_session: Session) -> None:
    with pytest.raises(IntegrityError):
        UserRepository(db_session).add(make_user(role="superuser"))


def test_user_organization_must_exist(db_session: Session) -> None:
    user = make_user()
    user.organization_id = uuid4()

    with pytest.raises(IntegrityError):
        UserRepository(db_session).add(user)


def test_applicant_is_linked_to_organization(db_session: Session) -> None:
    organization = OrganizationRepository(db_session).add(make_organization())
    user = make_user()
    user.organization_id = organization.id
    UserRepository(db_session).add(user)
    db_session.commit()

    stored = UserRepository(db_session).get(user.id)
    assert stored is not None
    assert stored.organization_id == organization.id
    assert stored.locale == "ru"
    assert stored.is_active is True


def test_timestamps_come_from_the_clock(
    db_session: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    created = datetime(2026, 12, 12, 9, 0, tzinfo=UTC)
    monkeypatch.setattr(clock, "utc_now", lambda: created)
    user = UserRepository(db_session).add(make_user())
    db_session.commit()

    updated = created + timedelta(hours=1)
    monkeypatch.setattr(clock, "utc_now", lambda: updated)
    user.full_name = "Новое Имя"
    db_session.commit()

    assert user.created_at == created
    assert user.updated_at == updated

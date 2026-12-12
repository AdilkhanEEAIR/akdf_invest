from dataclasses import dataclass
from datetime import date
from uuid import NAMESPACE_URL, uuid5

from sqlalchemy.orm import Session

from app.modules.applications.models import Application
from app.modules.applications.repository import ApplicationRepository
from app.modules.organizations.models import LegalForm, Organization
from app.modules.rules.repository import ReferenceRepository
from app.modules.users.models import User, UserRole

BISHKEK_REGION_ID = uuid5(NAMESPACE_URL, "akdf-invest/region/bishkek")


@dataclass(frozen=True)
class Draft:
    application: Application
    organization: Organization
    owner: User


def make_organization(session: Session, inn: str = "01234567890123") -> Organization:
    organization = Organization(
        legal_name="ОсОО «Ала-Тоо Агро»",
        legal_form=LegalForm.LLC,
        inn=inn,
        registration_date=date(2019, 3, 14),
        country_code="KG",
        region_id=BISHKEK_REGION_ID,
        address="Бишкек, ул. Примерная, 1",
        director_full_name="Токтогулова Асель",
        contact_phone="+996555000111",
        contact_email="office@example.test",
        employees_count=25,
    )
    session.add(organization)
    session.flush()
    return organization


def make_draft(session: Session, inn: str = "01234567890123") -> Draft:
    organization = make_organization(session, inn)
    owner = User(
        email=f"owner-{inn}@example.test",
        password_hash="hash",
        full_name="Асель",
        role=UserRole.APPLICANT,
        organization_id=organization.id,
    )
    session.add(owner)
    session.flush()
    profile = ReferenceRepository(session).active_profile()
    assert profile is not None
    application = ApplicationRepository(session).add(
        Application(
            fund_profile_id=profile.id, organization_id=organization.id, created_by_id=owner.id
        )
    )
    return Draft(application=application, organization=organization, owner=owner)


def make_staff(session: Session, role: UserRole) -> User:
    user = User(
        email=f"{role.value}@example.test",
        password_hash="hash",
        full_name=f"Сотрудник {role.value}",
        role=role,
    )
    session.add(user)
    session.flush()
    return user

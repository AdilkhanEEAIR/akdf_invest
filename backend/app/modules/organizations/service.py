from uuid import UUID

from sqlalchemy.orm import Session

from app.modules.organizations.models import Organization
from app.modules.organizations.repository import OrganizationRepository
from app.modules.organizations.schemas import OrganizationCreate, OrganizationRead


def inn_taken(session: Session, inn: str) -> bool:
    return OrganizationRepository(session).inn_exists(inn)


def create_organization(session: Session, data: OrganizationCreate) -> OrganizationRead:
    organization = OrganizationRepository(session).add(Organization(**data.model_dump()))
    return OrganizationRead.model_validate(organization)


def get_organization(session: Session, organization_id: UUID) -> OrganizationRead | None:
    organization = OrganizationRepository(session).get(organization_id)
    return OrganizationRead.model_validate(organization) if organization else None

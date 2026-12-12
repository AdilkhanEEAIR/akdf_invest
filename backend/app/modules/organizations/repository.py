from uuid import UUID

from sqlalchemy import exists, select
from sqlalchemy.orm import Session

from app.modules.organizations.models import Organization


class OrganizationRepository:
    def __init__(self, session: Session) -> None:
        self.session = session

    def add(self, organization: Organization) -> Organization:
        self.session.add(organization)
        self.session.flush()
        return organization

    def get(self, organization_id: UUID) -> Organization | None:
        return self.session.get(Organization, organization_id)

    def get_by_inn(self, inn: str) -> Organization | None:
        return self.session.scalars(select(Organization).where(Organization.inn == inn)).first()

    def inn_exists(self, inn: str) -> bool:
        return bool(self.session.scalar(select(exists().where(Organization.inn == inn))))

    def ids_matching(self, text: str) -> list[UUID]:
        needle = text.casefold()
        rows = self.session.execute(
            select(Organization.id, Organization.legal_name, Organization.inn)
        )
        return [
            organization_id
            for organization_id, legal_name, inn in rows
            if needle in legal_name.casefold() or inn == text
        ]

from uuid import UUID

from sqlalchemy.orm import Session

from app.core.errors import AppError, ErrorDetail, conflict_error
from app.modules.organizations.models import Organization, PersonKind
from app.modules.organizations.profile import (
    Manager,
    read_lists,
    replace_accounts,
    replace_people,
)
from app.modules.organizations.repository import OrganizationRepository
from app.modules.organizations.schemas import (
    OrganizationCreate,
    OrganizationRead,
    OrganizationUpdate,
)
from app.modules.rules.public import is_active_region


def _ensure_region_exists(session: Session, region_id: UUID) -> None:
    if not is_active_region(session, region_id):
        raise AppError(
            "validation.failed",
            422,
            details=[ErrorDetail(field="region_id", code="not_found", message="unknown region")],
        )


def _read(session: Session, organization: Organization) -> OrganizationRead:
    lists = read_lists(session, organization.id)
    return OrganizationRead.model_validate(organization).model_copy(update=dict(lists))


def inn_taken(session: Session, inn: str) -> bool:
    return OrganizationRepository(session).inn_exists(inn)


def organization_by_inn(session: Session, inn: str) -> OrganizationRead | None:
    organization = OrganizationRepository(session).get_by_inn(inn)
    return _read(session, organization) if organization else None


def create_organization(session: Session, data: OrganizationCreate) -> OrganizationRead:
    _ensure_region_exists(session, data.region_id)
    organization = OrganizationRepository(session).add(Organization(**data.model_dump()))
    replace_people(
        session,
        organization.id,
        PersonKind.MANAGER,
        [Manager(full_name=organization.director_full_name)],
    )
    return _read(session, organization)


def get_organization(session: Session, organization_id: UUID) -> OrganizationRead | None:
    organization = OrganizationRepository(session).get(organization_id)
    return _read(session, organization) if organization else None


def update_organization(
    session: Session, organization_id: UUID, changes: OrganizationUpdate
) -> OrganizationRead:
    repository = OrganizationRepository(session)
    organization = repository.get(organization_id)
    if organization is None:
        raise AppError("resource.not_found", 404)
    values = changes.model_dump(exclude_unset=True, exclude={"founders", "managers", "accounts"})
    if "region_id" in values:
        _ensure_region_exists(session, values["region_id"])
    new_inn = values.get("inn")
    if new_inn is not None and new_inn != organization.inn and repository.inn_exists(new_inn):
        raise conflict_error("inn")
    for field, value in values.items():
        setattr(organization, field, value)
    session.flush()
    if changes.founders is not None:
        replace_people(session, organization.id, PersonKind.FOUNDER, changes.founders)
    if changes.managers is not None:
        replace_people(session, organization.id, PersonKind.MANAGER, changes.managers)
    if changes.accounts is not None:
        replace_accounts(session, organization.id, changes.accounts)
    return _read(session, organization)


def organization_ids_matching(session: Session, text: str) -> list[UUID]:
    return OrganizationRepository(session).ids_matching(text)

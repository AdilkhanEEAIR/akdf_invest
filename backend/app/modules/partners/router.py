from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.db import get_session
from app.core.pagination import Page, Pagination
from app.core.rate_limit import PARTNER_RULE, rate_limited
from app.modules.auth.public import require_roles
from app.modules.partners import service
from app.modules.partners.models import PartnerKind
from app.modules.users.public import UserRead, UserRole

router = APIRouter(tags=["partners"])

DbSession = Annotated[Session, Depends(get_session)]
Admin = Annotated[UserRead, Depends(require_roles(UserRole.ADMIN))]


@router.get("/partners")
def list_partners(
    session: DbSession,
    pagination: Pagination,
    kind: PartnerKind | None = None,
    region_id: UUID | None = None,
) -> Page[service.PublicPartner]:
    return service.list_public(session, pagination, kind, region_id)


@router.post(
    "/partners",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(rate_limited(PARTNER_RULE))],
)
def apply(data: service.PartnerWrite, session: DbSession) -> None:
    service.apply(session, data)


@router.get("/admin/partners")
def list_for_staff(
    _user: Admin,
    session: DbSession,
    pagination: Pagination,
    group: service.PartnerGroup = service.PartnerGroup.APPLIED,
) -> service.StaffPartners:
    return service.list_for_staff(session, pagination, group)


@router.post("/admin/partners/{partner_id}/decision")
def decide(
    partner_id: UUID, data: service.PartnerDecision, user: Admin, session: DbSession
) -> service.StaffPartner:
    return service.decide(session, user, partner_id, data)

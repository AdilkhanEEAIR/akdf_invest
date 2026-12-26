from datetime import datetime, timedelta
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import clock
from app.core.config import Settings
from app.core.errors import AppError, conflict_error
from app.core.security import hash_opaque_token, hash_password, new_opaque_token
from app.modules.audit.public import AuditActor, AuditEvent, record
from app.modules.auth.models import CompanyInvite
from app.modules.auth.schemas import AccountFields
from app.modules.organizations.public import OrganizationRead, get_organization
from app.modules.users.public import (
    NewUser,
    UserRead,
    UserRole,
    create_user,
    email_taken,
    organization_has_users,
)

INVITE_TTL = timedelta(days=7)


class InviteCheck(BaseModel):
    model_config = ConfigDict(extra="forbid")

    token: str = Field(min_length=1, max_length=200)


class InviteAccept(AccountFields):
    token: str = Field(min_length=1, max_length=200)


class InviteLink(BaseModel):
    invite_url: str
    expires_at: datetime


class InviteRead(BaseModel):
    organization_name: str
    expires_at: datetime


def issue_invite(
    session: Session, settings: Settings, user: UserRead, organization_id: UUID
) -> InviteLink:
    now = clock.utc_now()
    unused = select(CompanyInvite).where(
        CompanyInvite.organization_id == organization_id, CompanyInvite.used_at.is_(None)
    )
    for invite in session.scalars(unused):
        invite.used_at = now
    raw_token = new_opaque_token()
    invite = CompanyInvite(
        organization_id=organization_id,
        token_hash=hash_opaque_token(raw_token),
        expires_at=now + INVITE_TTL,
        created_by_id=user.id,
    )
    session.add(invite)
    record(
        session,
        AuditActor(role=user.role, user_id=user.id),
        AuditEvent("organization.invited", "organization", organization_id),
    )
    session.commit()
    base = settings.frontend_url.rstrip("/")
    return InviteLink(
        invite_url=f"{base}/ru/invite?token={raw_token}", expires_at=invite.expires_at
    )


def _usable(session: Session, raw_token: str) -> tuple[CompanyInvite, OrganizationRead]:
    invite = session.scalars(
        select(CompanyInvite).where(CompanyInvite.token_hash == hash_opaque_token(raw_token))
    ).first()
    if invite is None or not invite.is_usable_at(clock.utc_now()):
        raise AppError("auth.token_invalid", 400)
    organization = get_organization(session, invite.organization_id)
    if organization is None or organization_has_users(session, invite.organization_id):
        raise AppError("auth.token_invalid", 400)
    return invite, organization


def read_invite(session: Session, raw_token: str) -> InviteRead:
    invite, organization = _usable(session, raw_token)
    return InviteRead(organization_name=organization.legal_name, expires_at=invite.expires_at)


def accept_invite(session: Session, data: InviteAccept) -> tuple[UserRead, OrganizationRead]:
    invite, organization = _usable(session, data.token)
    if email_taken(session, data.email):
        raise conflict_error("email")
    user = create_user(
        session,
        NewUser(
            email=data.email,
            password_hash=hash_password(data.password),
            full_name=data.full_name,
            role=UserRole.APPLICANT,
            organization_id=organization.id,
            locale=data.locale,
        ),
    )
    invite.used_at = clock.utc_now()
    record(
        session,
        AuditActor(role=user.role, user_id=user.id),
        AuditEvent("organization.connected", "organization", organization.id),
    )
    return user, organization

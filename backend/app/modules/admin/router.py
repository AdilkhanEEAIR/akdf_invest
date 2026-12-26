from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.core.config import Settings, get_app_settings
from app.core.db import get_session
from app.core.errors import AppError
from app.core.pagination import Page, Pagination
from app.modules.ai import public as ai
from app.modules.audit import public as audit_public
from app.modules.auth.public import (
    AuthService,
    ResetLink,
    StaffUserCreate,
    forget_second_step,
    issue_reset_link,
    require_roles,
    revoke_user_sessions,
    users_with_second_step,
)
from app.modules.documents import public as documents
from app.modules.rules import public as rules
from app.modules.users import public as users
from app.modules.users.public import UserRead, UserRole

router = APIRouter(prefix="/admin", tags=["admin"])

Admin = Annotated[UserRead, Depends(require_roles(UserRole.ADMIN))]
DbSession = Annotated[Session, Depends(get_session)]
AppSettings = Annotated[Settings, Depends(get_app_settings)]


@router.get("/ai/providers")
def ai_providers(_: Admin, session: DbSession, settings: AppSettings) -> ai.ProvidersOverview:
    return ai.provider_overview(session, settings)


@router.get("/ai/calls")
def ai_calls(
    _: Admin,
    session: DbSession,
    pagination: Pagination,
    filters: Annotated[ai.CallFilters, Query()],
) -> Page[ai.LLMCallRead]:
    items, total = ai.list_calls(session, filters, pagination)
    return Page(items=items, page=pagination.page, page_size=pagination.page_size, total=total)


def _actor(user: UserRead) -> audit_public.AuditActor:
    return audit_public.AuditActor(role=user.role, user_id=user.id)


def _log(session: Session, user: UserRead, event: audit_public.AuditEvent) -> None:
    audit_public.record(session, _actor(user), event)


@router.get("/mail")
def mail_log(
    _: Admin,
    session: DbSession,
    settings: AppSettings,
    pagination: Pagination,
    filters: Annotated[users.MailFilters, Query()],
) -> users.MailPage:
    return users.list_mail(session, settings.mail_mode, filters, pagination)


class ManagedUser(UserRead):
    second_step: bool


def _managed(session: Session, found: list[UserRead]) -> list[ManagedUser]:
    connected = users_with_second_step(session, [user.id for user in found])
    return [ManagedUser(**user.model_dump(), second_step=user.id in connected) for user in found]


@router.get("/users")
def list_users(
    _: Admin,
    session: DbSession,
    pagination: Pagination,
    filters: Annotated[users.UserFilters, Query()],
) -> Page[ManagedUser]:
    found, total = users.list_users(session, filters, pagination)
    return Page(
        items=_managed(session, found),
        page=pagination.page,
        page_size=pagination.page_size,
        total=total,
    )


@router.post("/users", status_code=status.HTTP_201_CREATED)
def create_user(
    data: StaffUserCreate, admin: Admin, session: DbSession, settings: AppSettings
) -> ManagedUser:
    created = AuthService(session, settings).create_staff_user(data)
    _log(
        session,
        admin,
        audit_public.AuditEvent("user.created", "user", created.id, {"role": created.role}),
    )
    session.commit()
    return _managed(session, [created])[0]


@router.patch("/users/{user_id}")
def change_user(
    user_id: UUID, change: users.UserChange, admin: Admin, session: DbSession
) -> ManagedUser:
    if user_id == admin.id:
        raise AppError("auth.forbidden", 403)
    before, after = users.change_user(session, user_id, change)
    if before.role != after.role:
        _log(
            session,
            admin,
            audit_public.AuditEvent(
                "user.role_changed", "user", user_id, {"from": before.role, "to": after.role}
            ),
        )
    if before.is_active and not after.is_active:
        revoke_user_sessions(session, user_id)
        _log(session, admin, audit_public.AuditEvent("user.disabled", "user", user_id))
    if not before.is_active and after.is_active:
        _log(session, admin, audit_public.AuditEvent("user.enabled", "user", user_id))
    session.commit()
    return _managed(session, [after])[0]


@router.post("/users/{user_id}/second-step/reset", status_code=status.HTTP_204_NO_CONTENT)
def reset_second_step(user_id: UUID, admin: Admin, session: DbSession) -> Response:
    if user_id == admin.id:
        raise AppError("auth.forbidden", 403)
    if user_id not in users_with_second_step(session, [user_id]):
        raise AppError("resource.not_found", 404)
    forget_second_step(session, user_id)
    revoke_user_sessions(session, user_id)
    _log(session, admin, audit_public.AuditEvent("user.second_step_reset", "user", user_id))
    session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/users/{user_id}/substitutions")
def user_substitutions(user_id: UUID, _: Admin, session: DbSession) -> users.SubstitutionList:
    return users.list_substitutions(session, user_id)


@router.post("/users/{user_id}/substitutions", status_code=status.HTTP_201_CREATED)
def set_substitute(
    user_id: UUID, data: users.SubstitutionCreate, admin: Admin, session: DbSession
) -> users.SubstitutionRead:
    offset = rules.active_profile(session).config.utc_offset_hours
    return users.create_substitution(session, admin, user_id, data, offset)


@router.post("/users/{user_id}/substitutions/{substitution_id}/cancel")
def end_substitution(
    user_id: UUID, substitution_id: UUID, admin: Admin, session: DbSession
) -> users.SubstitutionRead:
    return users.cancel_substitution(session, admin, user_id, substitution_id)


@router.post("/users/{user_id}/reset-link")
def create_reset_link(
    user_id: UUID, admin: Admin, session: DbSession, settings: AppSettings
) -> ResetLink:
    if user_id == admin.id:
        raise AppError("auth.forbidden", 403)
    user = users.get_user(session, user_id)
    if user is None:
        raise AppError("resource.not_found", 404)
    link = issue_reset_link(session, settings, user)
    _log(session, admin, audit_public.AuditEvent("user.reset_link_issued", "user", user_id))
    session.commit()
    return link


@router.get("/fund-profile")
def read_fund_profile(_: Admin, session: DbSession) -> rules.FundProfileRead:
    return rules.read_profile(session)


@router.put("/fund-profile")
def save_fund_profile(
    data: rules.FundProfileWrite, admin: Admin, session: DbSession
) -> rules.FundProfileRead:
    saved = rules.save_profile(session, data, admin.id)
    _log(
        session,
        admin,
        audit_public.AuditEvent(
            "fund_profile.updated", "fund_profile", saved.id, {"version": saved.version}
        ),
    )
    session.commit()
    return saved


@router.post("/references/sectors", status_code=status.HTTP_201_CREATED)
def create_sector(data: rules.SectorCreate, admin: Admin, session: DbSession) -> rules.SectorItem:
    created = rules.create_sector(session, data)
    _log(
        session,
        admin,
        audit_public.AuditEvent("reference.created", "sector", created.id, {"code": created.code}),
    )
    session.commit()
    return created


@router.patch("/references/sectors/{sector_id}")
def update_sector(
    sector_id: UUID, data: rules.SectorUpdate, admin: Admin, session: DbSession
) -> rules.SectorItem:
    updated = rules.update_sector(session, sector_id, data)
    _log(
        session,
        admin,
        audit_public.AuditEvent(
            "reference.updated",
            "sector",
            sector_id,
            {"fields": sorted(data.model_dump(exclude_unset=True))},
        ),
    )
    session.commit()
    return updated


def _sync_required_documents(session: Session, admin: UserRead) -> None:
    rules.set_required_document_kinds(session, documents.submission_kinds(session), admin.id)


@router.get("/references/document-requirements")
def list_document_requirements(_: Admin, session: DbSession) -> documents.RequirementList:
    return documents.list_requirements(session)


@router.post("/references/document-requirements", status_code=status.HTTP_201_CREATED)
def create_document_requirement(
    data: documents.RequirementCreate, admin: Admin, session: DbSession
) -> documents.RequirementRead:
    created = documents.create_requirement(session, data)
    _sync_required_documents(session, admin)
    _log(
        session,
        admin,
        audit_public.AuditEvent(
            "reference.created", "document_requirement", created.id, {"code": created.code}
        ),
    )
    session.commit()
    return created


@router.patch("/references/document-requirements/{requirement_id}")
def update_document_requirement(
    requirement_id: UUID, data: documents.RequirementUpdate, admin: Admin, session: DbSession
) -> documents.RequirementRead:
    updated = documents.update_requirement(session, requirement_id, data)
    _sync_required_documents(session, admin)
    _log(
        session,
        admin,
        audit_public.AuditEvent(
            "reference.updated",
            "document_requirement",
            requirement_id,
            {"fields": sorted(data.model_dump(exclude_unset=True))},
        ),
    )
    session.commit()
    return updated


@router.post("/references/regions", status_code=status.HTTP_201_CREATED)
def create_region(data: rules.RegionCreate, admin: Admin, session: DbSession) -> rules.RegionItem:
    created = rules.create_region(session, data)
    _log(
        session,
        admin,
        audit_public.AuditEvent("reference.created", "region", created.id, {"code": created.code}),
    )
    session.commit()
    return created


@router.patch("/references/regions/{region_id}")
def update_region(
    region_id: UUID, data: rules.RegionUpdate, admin: Admin, session: DbSession
) -> rules.RegionItem:
    updated = rules.update_region(session, region_id, data)
    _log(
        session,
        admin,
        audit_public.AuditEvent(
            "reference.updated",
            "region",
            region_id,
            {"fields": sorted(data.model_dump(exclude_unset=True))},
        ),
    )
    session.commit()
    return updated


@router.get("/audit")
def audit_log(
    _: Admin,
    session: DbSession,
    pagination: Pagination,
    filters: Annotated[audit_public.AuditFilters, Query()],
) -> Page[audit_public.AuditEntry]:
    items, total = audit_public.list_entries(session, filters, pagination)
    names = users.full_names(session, {item.actor_id for item in items if item.actor_id})
    for item in items:
        item.actor_name = names.get(item.actor_id) if item.actor_id else None
    return Page(items=items, page=pagination.page, page_size=pagination.page_size, total=total)

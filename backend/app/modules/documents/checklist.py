from collections.abc import Sequence
from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import case, func, select
from sqlalchemy.orm import Session

from app.core import events
from app.core.errors import AppError, ErrorDetail
from app.core.i18n.translator import Locale
from app.modules.applications.public import ReviewState, get_accessible_application
from app.modules.documents.checks import CheckRead, checks_for
from app.modules.documents.models import (
    Document,
    DocumentItem,
    DocumentKind,
    DocumentRequirement,
    ItemStatus,
    RequiredFor,
    RequirementGroup,
)
from app.modules.documents.schemas import DocumentRead
from app.modules.documents.validation import RULES
from app.modules.users.public import UserRead, UserRole

Extension = Literal["pdf", "xlsx"]
MAX_VERSIONS = 5
REQUIRED = frozenset({RequiredFor.SUBMISSION, RequiredFor.COMMITTEE})


class RequirementView(BaseModel):
    code: str
    group_code: RequirementGroup
    name: str
    hint: str | None
    required_for: RequiredFor
    extensions: list[Extension]
    kind: DocumentKind


class VersionRead(DocumentRead):
    check: CheckRead | None = None


class ItemRead(BaseModel):
    id: UUID
    requirement: RequirementView
    status: ItemStatus
    note: str | None
    reviewed_at: datetime | None
    versions: list[VersionRead]


class Readiness(BaseModel):
    accepted: int
    required: int


class ItemList(BaseModel):
    items: list[ItemRead]
    ready: Readiness


class RequirementRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    code: str
    group_code: RequirementGroup
    name_ru: str
    name_ky: str
    name_en: str
    hint_ru: str | None
    hint_ky: str | None
    hint_en: str | None
    kind: DocumentKind
    required_for: RequiredFor
    extensions: list[Extension]
    position: int
    is_active: bool
    walk_in_only: bool


class RequirementList(BaseModel):
    items: list[RequirementRead]


class RequirementFields(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    group_code: RequirementGroup
    name_ru: str = Field(min_length=2, max_length=200)
    name_ky: str = Field(min_length=2, max_length=200)
    name_en: str = Field(min_length=2, max_length=200)
    hint_ru: str | None = Field(default=None, max_length=500)
    hint_ky: str | None = Field(default=None, max_length=500)
    hint_en: str | None = Field(default=None, max_length=500)
    kind: DocumentKind
    required_for: RequiredFor
    extensions: list[Extension] = Field(min_length=1, max_length=2)
    position: int = Field(ge=1, le=999)


class RequirementCreate(RequirementFields):
    code: str = Field(pattern=r"^[a-z0-9_]{1,40}$")


class RequirementUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    group_code: RequirementGroup | None = None
    name_ru: str | None = Field(default=None, min_length=2, max_length=200)
    name_ky: str | None = Field(default=None, min_length=2, max_length=200)
    name_en: str | None = Field(default=None, min_length=2, max_length=200)
    hint_ru: str | None = Field(default=None, max_length=500)
    hint_ky: str | None = Field(default=None, max_length=500)
    hint_en: str | None = Field(default=None, max_length=500)
    kind: DocumentKind | None = None
    required_for: RequiredFor | None = None
    extensions: list[Extension] | None = Field(default=None, min_length=1, max_length=2)
    position: int | None = Field(default=None, ge=1, le=999)
    is_active: bool | None = None


def active_requirements(session: Session) -> list[DocumentRequirement]:
    return list(
        session.scalars(
            select(DocumentRequirement)
            .where(DocumentRequirement.is_active.is_(True))
            .order_by(DocumentRequirement.position, DocumentRequirement.code)
        )
    )


def create_items(session: Session, event: events.ApplicationCreated) -> None:
    for requirement in active_requirements(session):
        if requirement.walk_in_only and not event.walk_in:
            continue
        session.add(
            DocumentItem(
                application_id=event.application_id,
                requirement_id=requirement.id,
                status=ItemStatus.REQUESTED,
            )
        )
    session.flush()


def items_with_requirements(
    session: Session, application_id: UUID
) -> list[tuple[DocumentItem, DocumentRequirement]]:
    rows = session.execute(
        select(DocumentItem, DocumentRequirement)
        .join(DocumentRequirement, DocumentRequirement.id == DocumentItem.requirement_id)
        .where(DocumentItem.application_id == application_id)
        .order_by(DocumentRequirement.position, DocumentRequirement.code)
    )
    return [(item, requirement) for item, requirement in rows.all()]


def item_versions(session: Session, item_id: UUID) -> list[Document]:
    return list(
        session.scalars(
            select(Document)
            .where(Document.item_id == item_id, Document.deleted_at.is_(None))
            .order_by(Document.version_no.desc())
        )
    )


def _view(requirement: DocumentRequirement, locale: Locale) -> RequirementView:
    return RequirementView(
        code=requirement.code,
        group_code=RequirementGroup(requirement.group_code),
        name=str(getattr(requirement, f"name_{locale}")),
        hint=getattr(requirement, f"hint_{locale}"),
        required_for=RequiredFor(requirement.required_for),
        extensions=[
            extension for extension in ("pdf", "xlsx") if extension in requirement.extensions
        ],
        kind=DocumentKind(requirement.kind),
    )


def _version_reads(session: Session, item_id: UUID, *, with_checks: bool) -> list[VersionRead]:
    versions = item_versions(session, item_id)
    checks = checks_for(session, [document.id for document in versions]) if with_checks else {}
    return [
        VersionRead.model_validate(document).model_copy(update={"check": checks.get(document.id)})
        for document in versions
    ]


def list_items(session: Session, user: UserRead, application_id: UUID, locale: Locale) -> ItemList:
    application = get_accessible_application(session, user, application_id)
    items = [
        ItemRead(
            id=item.id,
            requirement=_view(requirement, locale),
            status=ItemStatus(item.status),
            note=item.note,
            reviewed_at=item.reviewed_at,
            versions=_version_reads(session, item.id, with_checks=user.role != UserRole.APPLICANT),
        )
        for item, requirement in items_with_requirements(session, application.id)
    ]
    required = [item for item in items if item.requirement.required_for in REQUIRED]
    return ItemList(
        items=items,
        ready=Readiness(
            accepted=sum(1 for item in required if item.status == ItemStatus.ACCEPTED),
            required=len(required),
        ),
    )


def item_for_upload(
    session: Session, application_id: UUID, item_id: UUID
) -> tuple[DocumentItem, DocumentRequirement]:
    for item, requirement in items_with_requirements(session, application_id):
        if item.id == item_id:
            return item, requirement
    raise AppError("resource.not_found", 404)


def missing_codes(session: Session, application_id: UUID) -> list[str]:
    return [
        requirement.code
        for item, requirement in items_with_requirements(session, application_id)
        if requirement.required_for == RequiredFor.SUBMISSION
        and item.status == ItemStatus.REQUESTED
    ]


def awaited_documents(session: Session, application_id: UUID) -> list[str]:
    return [
        requirement.name_ru
        for item, requirement in items_with_requirements(session, application_id)
        if requirement.required_for in REQUIRED
        and item.status in {ItemStatus.REQUESTED, ItemStatus.RETURNED}
    ]


def is_document_accepted(session: Session, application_id: UUID, code: str) -> bool:
    return any(
        requirement.code == code and item.status == ItemStatus.ACCEPTED
        for item, requirement in items_with_requirements(session, application_id)
    )


def pending_codes(session: Session, application_id: UUID) -> list[str]:
    return [
        requirement.code
        for item, requirement in items_with_requirements(session, application_id)
        if requirement.required_for in REQUIRED and item.status != ItemStatus.ACCEPTED
    ]


def review_states(session: Session, application_ids: Sequence[UUID]) -> dict[UUID, ReviewState]:
    received = func.sum(case((DocumentItem.status == ItemStatus.RECEIVED, 1), else_=0))
    rows = session.execute(
        select(DocumentItem.application_id, received, func.max(DocumentItem.reviewed_at))
        .where(DocumentItem.application_id.in_(application_ids))
        .group_by(DocumentItem.application_id)
    )
    return {row[0]: ReviewState(received=int(row[1]), reviewed_at=row[2]) for row in rows}


def next_version(session: Session, item: DocumentItem) -> int:
    count = session.scalar(
        select(func.count()).where(Document.item_id == item.id, Document.deleted_at.is_(None))
    )
    if (count or 0) >= MAX_VERSIONS:
        raise AppError("document.limit_reached", 409)
    latest = session.scalar(
        select(func.max(Document.version_no)).where(
            Document.item_id == item.id, Document.deleted_at.is_(None)
        )
    )
    return (latest or 0) + 1


def mark_received(item: DocumentItem) -> None:
    item.status = ItemStatus.RECEIVED


def after_delete(session: Session, document: Document) -> None:
    item = session.get(DocumentItem, document.item_id) if document.item_id else None
    if item is None:
        return
    left = item_versions(session, item.id)
    if not left:
        item.status = ItemStatus.REQUESTED
    elif item.status == ItemStatus.ACCEPTED and left[0].version_no < document.version_no:
        item.status = ItemStatus.RECEIVED
    else:
        return
    item.reviewed_at = None
    item.reviewed_by_id = None


def submission_kinds(session: Session) -> list[str]:
    kinds = [
        requirement.kind
        for requirement in active_requirements(session)
        if requirement.required_for == RequiredFor.SUBMISSION and not requirement.walk_in_only
    ]
    return list(dict.fromkeys(kinds))


def list_requirements(session: Session) -> RequirementList:
    rows = session.scalars(
        select(DocumentRequirement).order_by(DocumentRequirement.position, DocumentRequirement.code)
    )
    return RequirementList(items=[RequirementRead.model_validate(row) for row in rows])


def _check_extensions(kind: str, extensions: list[str]) -> None:
    allowed = {extension.removeprefix(".") for extension in RULES[DocumentKind(kind)].extensions}
    if not set(extensions) <= allowed:
        raise AppError(
            "validation.failed",
            422,
            details=[ErrorDetail(field="extensions", code="not_allowed", message="not_allowed")],
        )


def create_requirement(session: Session, data: RequirementCreate) -> RequirementRead:
    _check_extensions(data.kind, list(data.extensions))
    taken = session.scalars(
        select(DocumentRequirement.id).where(DocumentRequirement.code == data.code)
    ).first()
    if taken is not None:
        raise AppError("resource.conflict", 409)
    requirement = DocumentRequirement(**data.model_dump(), is_active=True)
    session.add(requirement)
    session.flush()
    return RequirementRead.model_validate(requirement)


def update_requirement(
    session: Session, requirement_id: UUID, data: RequirementUpdate
) -> RequirementRead:
    requirement = session.get(DocumentRequirement, requirement_id)
    if requirement is None:
        raise AppError("resource.not_found", 404)
    if requirement.walk_in_only and (
        data.is_active is False or data.required_for not in {None, RequiredFor.SUBMISSION}
    ):
        raise AppError(
            "validation.failed",
            422,
            details=[ErrorDetail(field="is_active", code="not_allowed", message="not_allowed")],
        )
    for name, value in data.model_dump(exclude_unset=True).items():
        if value is not None or name.startswith("hint_"):
            setattr(requirement, name, value)
    _check_extensions(requirement.kind, requirement.extensions)
    session.flush()
    return RequirementRead.model_validate(requirement)

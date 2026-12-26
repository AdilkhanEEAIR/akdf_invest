from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import clock
from app.core.errors import AppError
from app.modules.applications.public import (
    ApplicationStatus,
    InfoRequestCreate,
    create_info_request,
    get_accessible_application,
)
from app.modules.audit.public import AuditActor, AuditEvent, record
from app.modules.documents.models import Document, DocumentItem, DocumentRequirement, ItemStatus
from app.modules.documents.scanning import require_scanned
from app.modules.users.public import UserRead, UserRole

MIN_NOTE_LENGTH = 5


class AcceptRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    document_id: UUID


class ReturnedItem(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    id: UUID
    note: str = Field(min_length=MIN_NOTE_LENGTH, max_length=1000)


class ReturnRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    items: list[ReturnedItem] = Field(min_length=1, max_length=30)
    message: str | None = Field(default=None, max_length=2000)
    due_at: datetime | None = None


class ReviewResult(BaseModel):
    id: UUID
    status: ItemStatus
    info_request_id: UUID | None


def _actor(user: UserRead) -> AuditActor:
    return AuditActor(role=user.role, user_id=user.id)


def _analyst(user: UserRead) -> None:
    if user.role != UserRole.ANALYST:
        raise AppError("auth.forbidden", 403)


def _in_review(session: Session, user: UserRead, application_id: UUID) -> None:
    application = get_accessible_application(session, user, application_id)
    if application.status != ApplicationStatus.IN_REVIEW:
        raise AppError("application.not_editable", 409)


def accept_item(
    session: Session, user: UserRead, item_id: UUID, data: AcceptRequest
) -> ReviewResult:
    _analyst(user)
    item = session.get(DocumentItem, item_id)
    if item is None:
        raise AppError("resource.not_found", 404)
    _in_review(session, user, item.application_id)
    latest = session.scalars(
        select(Document)
        .where(Document.item_id == item.id, Document.deleted_at.is_(None))
        .order_by(Document.version_no.desc())
    ).first()
    if latest is None:
        raise AppError("resource.not_found", 404)
    if latest.id != data.document_id:
        raise AppError("document.version_outdated", 409)
    require_scanned(latest)
    item.status = ItemStatus.ACCEPTED
    item.note = None
    item.reviewed_by_id = user.id
    item.reviewed_at = clock.utc_now()
    record(
        session,
        _actor(user),
        AuditEvent(
            "document_item.accepted",
            "document_item",
            item.id,
            {"document_id": str(latest.id), "version_no": latest.version_no},
        ),
    )
    session.commit()
    return ReviewResult(id=item.id, status=ItemStatus.ACCEPTED, info_request_id=None)


def _message(names: list[tuple[str, str]], extra: str | None) -> str:
    lines = ["Проверьте и загрузите заново документы:"]
    lines.extend(f"— {name}: {note}" for name, note in names)
    if extra:
        lines.extend(["", extra])
    return "\n".join(lines)


def return_items(
    session: Session, user: UserRead, application_id: UUID, data: ReturnRequest
) -> list[ReviewResult]:
    _analyst(user)
    _in_review(session, user, application_id)
    ids = [entry.id for entry in data.items]
    if len(set(ids)) != len(ids):
        raise AppError("validation.failed", 422)
    rows = session.execute(
        select(DocumentItem, DocumentRequirement)
        .join(DocumentRequirement, DocumentRequirement.id == DocumentItem.requirement_id)
        .where(DocumentItem.application_id == application_id, DocumentItem.id.in_(ids))
    ).all()
    found = {item.id: (item, requirement) for item, requirement in rows}
    if len(found) != len(ids):
        raise AppError("resource.not_found", 404)
    notes = [(found[entry.id][1].name_ru, entry.note) for entry in data.items]
    request = create_info_request(
        session,
        user,
        application_id,
        InfoRequestCreate(message=_message(notes, data.message), due_at=data.due_at),
    )
    now = clock.utc_now()
    results = []
    for entry in data.items:
        item = found[entry.id][0]
        item.status = ItemStatus.RETURNED
        item.note = entry.note
        item.reviewed_by_id = user.id
        item.reviewed_at = now
        item.info_request_id = request.id
        results.append(
            ReviewResult(id=item.id, status=ItemStatus.RETURNED, info_request_id=request.id)
        )
    record(
        session,
        _actor(user),
        AuditEvent(
            "document_item.returned",
            "application",
            application_id,
            {"items": [str(item_id) for item_id in ids], "info_request_id": str(request.id)},
        ),
    )
    session.commit()
    return results

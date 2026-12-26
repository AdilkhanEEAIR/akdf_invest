import hashlib
from dataclasses import dataclass
from pathlib import Path
from uuid import UUID

from sqlalchemy.orm import Session

from app.core import clock, events
from app.core.errors import AppError
from app.core.storage import FileStorage
from app.modules.applications.public import (
    ApplicationStatus,
    acts_for_company,
    get_accessible_application,
)
from app.modules.audit.public import AuditActor, AuditEvent, record
from app.modules.documents.checklist import (
    after_delete,
    item_for_upload,
    mark_received,
    next_version,
)
from app.modules.documents.checks import start_check
from app.modules.documents.extraction import enqueue_extraction
from app.modules.documents.models import Document, DocumentKind, TextStatus
from app.modules.documents.repository import DocumentRepository
from app.modules.documents.scanning import (
    enqueue_scan,
    first_status,
    is_enabled,
    require_scanned,
)
from app.modules.documents.texts import BANK_STATEMENTS
from app.modules.documents.validation import (
    PDF,
    check_file,
    clean_filename,
    extension_of,
)
from app.modules.users.public import UserRead, UserRole

EDITABLE = frozenset({ApplicationStatus.DRAFT, ApplicationStatus.INFO_REQUESTED})


@dataclass(frozen=True)
class DownloadFile:
    path: Path
    filename: str
    mime_type: str


def _editable_application(session: Session, user: UserRead, application_id: UUID) -> UUID:
    application = get_accessible_application(session, user, application_id)
    if not acts_for_company(user, application):
        raise AppError("auth.forbidden", 403)
    if application.status not in EDITABLE or (
        user.role != UserRole.APPLICANT and application.status != ApplicationStatus.DRAFT
    ):
        raise AppError("application.not_editable", 409)
    return application.id


def list_documents(session: Session, user: UserRead, application_id: UUID) -> list[Document]:
    application = get_accessible_application(session, user, application_id)
    return DocumentRepository(session).for_application(application.id)


@dataclass(frozen=True)
class NewUpload:
    item_id: UUID
    filename: str | None
    content: bytes


def upload_document(
    session: Session, storage: FileStorage, user: UserRead, application_id: UUID, upload: NewUpload
) -> Document:
    owned_id = _editable_application(session, user, application_id)
    content = upload.content
    name = clean_filename(upload.filename)
    item, requirement = item_for_upload(session, owned_id, upload.item_id)
    if extension_of(name).removeprefix(".") not in requirement.extensions:
        raise AppError("document.type_not_allowed", 415)
    kind = DocumentKind(requirement.kind)
    version = next_version(session, item)
    mime_type = check_file(kind, name, content)
    repository = DocumentRepository(session)
    document = repository.add(
        Document(
            application_id=owned_id,
            kind=kind,
            original_filename=name,
            storage_key=storage.save(content),
            mime_type=mime_type,
            size_bytes=len(content),
            sha256=hashlib.sha256(content).hexdigest(),
            uploaded_by_id=user.id,
            text_status=TextStatus.PENDING if mime_type == PDF else TextStatus.NOT_APPLICABLE,
            item_id=item.id,
            version_no=version,
            scan_status=first_status(),
        )
    )
    mark_received(item)
    if is_enabled():
        enqueue_scan(session, document)
    if mime_type == PDF:
        enqueue_extraction(session, document)
    if kind == DocumentKind.FINANCIAL_MODEL:
        start_check(session, document)
    if requirement.code == BANK_STATEMENTS:
        events.publish(session, events.StatementUploaded(owned_id, document.id))
    record(
        session,
        _actor(user),
        AuditEvent(
            "document.uploaded",
            "document",
            document.id,
            {"kind": kind, "application_id": str(owned_id), "size_bytes": len(content)},
        ),
    )
    session.commit()
    return document


def _actor(user: UserRead) -> AuditActor:
    return AuditActor(role=user.role, user_id=user.id)


def _accessible_document(session: Session, user: UserRead, document_id: UUID) -> Document:
    document = DocumentRepository(session).get(document_id)
    if document is None:
        raise AppError("resource.not_found", 404)
    get_accessible_application(session, user, document.application_id)
    return document


def download_document(
    session: Session, storage: FileStorage, user: UserRead, document_id: UUID
) -> DownloadFile:
    document = _accessible_document(session, user, document_id)
    require_scanned(document)
    record(session, _actor(user), AuditEvent("document.downloaded", "document", document.id))
    session.commit()
    return DownloadFile(
        path=storage.path_for(document.storage_key),
        filename=document.original_filename,
        mime_type=document.mime_type,
    )


def delete_document(
    session: Session, storage: FileStorage, user: UserRead, document_id: UUID
) -> None:
    document = _accessible_document(session, user, document_id)
    _editable_application(session, user, document.application_id)
    document.deleted_at = clock.utc_now()
    session.flush()
    after_delete(session, document)
    record(session, _actor(user), AuditEvent("document.deleted", "document", document.id))
    session.commit()
    storage.delete(document.storage_key)

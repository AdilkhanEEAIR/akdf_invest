from dataclasses import dataclass
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, Request, UploadFile, status
from fastapi.responses import FileResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.config import Settings, get_app_settings
from app.core.db import get_session
from app.core.errors import AppError
from app.core.i18n.translator import Locale, negotiate_locale
from app.core.storage import FileStorage
from app.modules.auth.public import CurrentUser
from app.modules.documents import checklist, review, service
from app.modules.documents.models import DocumentKind
from app.modules.documents.schemas import DocumentRead
from app.modules.documents.validation import MAX_UPLOAD_BYTES
from app.modules.users.public import UserRead

router = APIRouter(tags=["documents"])

DbSession = Annotated[Session, Depends(get_session)]
CHUNK_BYTES = 1024 * 1024


def get_storage(settings: Annotated[Settings, Depends(get_app_settings)]) -> FileStorage:
    return FileStorage(settings.storage_dir)


Storage = Annotated[FileStorage, Depends(get_storage)]


@dataclass(frozen=True)
class DocumentContext:
    user: UserRead
    session: Session
    storage: FileStorage


def get_context(user: CurrentUser, session: DbSession, storage: Storage) -> DocumentContext:
    return DocumentContext(user=user, session=session, storage=storage)


Context = Annotated[DocumentContext, Depends(get_context)]


class DocumentList(BaseModel):
    items: list[DocumentRead]


async def _read_limited(upload: UploadFile) -> bytes:
    chunks: list[bytes] = []
    total = 0
    while chunk := await upload.read(CHUNK_BYTES):
        total += len(chunk)
        if total > MAX_UPLOAD_BYTES:
            raise AppError("document.too_large", 413)
        chunks.append(chunk)
    return b"".join(chunks)


@router.get("/applications/{application_id}/documents")
def list_documents(application_id: UUID, user: CurrentUser, session: DbSession) -> DocumentList:
    items = service.list_documents(session, user, application_id)
    return DocumentList(items=[DocumentRead.model_validate(item) for item in items])


def request_locale(request: Request) -> Locale:
    return negotiate_locale(request.headers.get("accept-language"))


@router.get("/applications/{application_id}/document-items")
def list_document_items(
    application_id: UUID,
    user: CurrentUser,
    session: DbSession,
    locale: Annotated[Locale, Depends(request_locale)],
) -> checklist.ItemList:
    return checklist.list_items(session, user, application_id, locale)


class ReviewResults(BaseModel):
    items: list[review.ReviewResult]


@router.post("/document-items/{item_id}/accept")
def accept_document_item(
    item_id: UUID, payload: review.AcceptRequest, user: CurrentUser, session: DbSession
) -> review.ReviewResult:
    return review.accept_item(session, user, item_id, payload)


@router.post("/applications/{application_id}/document-items/return")
def return_document_items(
    application_id: UUID, payload: review.ReturnRequest, user: CurrentUser, session: DbSession
) -> ReviewResults:
    return ReviewResults(items=review.return_items(session, user, application_id, payload))


@router.post("/applications/{application_id}/documents", status_code=status.HTTP_201_CREATED)
async def upload_document(
    application_id: UUID,
    file: Annotated[UploadFile, File()],
    context: Context,
    kind: Annotated[DocumentKind | None, Form()] = None,
    item_id: Annotated[UUID | None, Form()] = None,
) -> DocumentRead:
    if kind is None and item_id is None:
        raise AppError("validation.failed", 422)
    upload = service.NewUpload(
        kind=kind, item_id=item_id, filename=file.filename, content=await _read_limited(file)
    )
    document = service.upload_document(
        context.session, context.storage, context.user, application_id, upload
    )
    return DocumentRead.model_validate(document)


@router.get("/documents/{document_id}/download")
def download_document(
    document_id: UUID, user: CurrentUser, session: DbSession, storage: Storage
) -> FileResponse:
    found = service.download_document(session, storage, user, document_id)
    return FileResponse(
        found.path,
        media_type=found.mime_type,
        filename=found.filename,
        headers={"X-Content-Type-Options": "nosniff"},
    )


@router.delete("/documents/{document_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_document(
    document_id: UUID, user: CurrentUser, session: DbSession, storage: Storage
) -> None:
    service.delete_document(session, storage, user, document_id)

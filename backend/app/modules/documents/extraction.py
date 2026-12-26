import hashlib
import io
from typing import Any
from uuid import UUID

from pypdf import PdfReader
from pypdf.errors import PdfReadError
from sqlalchemy.orm import Session

from app.core import events
from app.core.jobs.public import Job, JobRegistry, NewJob, PermanentJobError, enqueue
from app.core.storage import FileStorage
from app.modules.documents.checks import register_checks
from app.modules.documents.models import Document, DocumentText, TextStatus
from app.modules.documents.repository import DocumentRepository
from app.modules.documents.scanning import register_scans

EXTRACT_TEXT = "document.extract_text"
MAX_PAGES = 300
EXTRACT_ATTEMPTS = 3


def enqueue_extraction(session: Session, document: Document) -> Job:
    return enqueue(
        session,
        NewJob(
            kind=EXTRACT_TEXT,
            payload={"document_id": str(document.id)},
            max_attempts=EXTRACT_ATTEMPTS,
            dedupe_key=f"extract_text:{document.id}",
            application_id=document.application_id,
            created_by_id=document.uploaded_by_id,
        ),
    )


def _fail(session: Session, document: Document, reason: str) -> PermanentJobError:
    document.text_status = TextStatus.FAILED
    document.text_error = reason
    session.commit()
    return PermanentJobError(f"document.{reason}")


def read_pages(content: bytes) -> list[str]:
    reader = PdfReader(io.BytesIO(content))
    if len(reader.pages) > MAX_PAGES:
        raise ValueError(str(len(reader.pages)))
    return [page.extract_text() or "" for page in reader.pages]


def extract_text(session: Session, storage: FileStorage, document_id: UUID) -> dict[str, Any]:
    document = DocumentRepository(session).get(document_id)
    if document is None:
        raise PermanentJobError("document.not_found")
    try:
        pages = read_pages(storage.read(document.storage_key))
    except PdfReadError as error:
        raise _fail(session, document, "unreadable") from error
    except ValueError as error:
        raise _fail(session, document, "too_many_pages") from error
    document.page_count = len(pages)
    char_count = sum(len(page.strip()) for page in pages)
    if char_count == 0:
        raise _fail(session, document, "no_text_layer")
    DocumentRepository(session).save_text(
        DocumentText(
            document_id=document.id,
            pages=pages,
            char_count=char_count,
            text_sha256=hashlib.sha256("\f".join(pages).encode()).hexdigest(),
        )
    )
    document.text_status = TextStatus.EXTRACTED
    document.text_error = None
    events.publish(
        session, events.DocumentTextExtracted(document.application_id, document.id, document.kind)
    )
    session.commit()
    return {"pages": len(pages), "chars": char_count}


def register_jobs(registry: JobRegistry, storage: FileStorage) -> None:
    def handle(session: Session, job: Job) -> dict[str, Any]:
        return extract_text(session, storage, UUID(str(job.payload["document_id"])))

    registry.register(EXTRACT_TEXT, handle)
    register_checks(registry, storage)
    register_scans(registry, storage)

from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import clock, events
from app.core.jobs.public import Job, JobRegistry, NewJob, PermanentJobError, enqueue
from app.core.storage import FileStorage
from app.modules.documents.models import CheckStatus, Document, DocumentCheck
from app.modules.documents.repository import DocumentRepository
from app.modules.documents.validation import XLSX
from app.modules.documents.workbook import (
    FindingCode,
    UnreadableWorkbookError,
    inspect_workbook,
)

CHECK_WORKBOOK = "document.check_workbook"
CHECK_ATTEMPTS = 3


class FindingDetails(BaseModel):
    count: int
    total: int | None
    places: list[str]


class FindingRead(BaseModel):
    code: FindingCode
    details: FindingDetails


class CheckRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    status: CheckStatus
    findings: list[FindingRead]
    checked_at: datetime | None


def start_check(session: Session, document: Document) -> None:
    applicable = document.mime_type == XLSX
    session.add(
        DocumentCheck(
            document_id=document.id,
            status=CheckStatus.PENDING if applicable else CheckStatus.NOT_APPLICABLE,
            findings=[],
        )
    )
    session.flush()
    if applicable:
        enqueue(
            session,
            NewJob(
                kind=CHECK_WORKBOOK,
                payload={"document_id": str(document.id)},
                max_attempts=CHECK_ATTEMPTS,
                dedupe_key=f"{CHECK_WORKBOOK}:{document.id}",
                application_id=document.application_id,
                created_by_id=document.uploaded_by_id,
            ),
        )


def checks_for(session: Session, document_ids: list[UUID]) -> dict[UUID, CheckRead]:
    rows = session.scalars(select(DocumentCheck).where(DocumentCheck.document_id.in_(document_ids)))
    return {row.document_id: CheckRead.model_validate(row) for row in rows}


def check_workbook(session: Session, storage: FileStorage, document_id: UUID) -> dict[str, Any]:
    document = DocumentRepository(session).get(document_id)
    check = session.scalars(
        select(DocumentCheck).where(DocumentCheck.document_id == document_id)
    ).one_or_none()
    if document is None or check is None:
        raise PermanentJobError("document.not_found")
    check.checked_at = clock.utc_now()
    try:
        findings = inspect_workbook(storage.read(document.storage_key))
    except UnreadableWorkbookError as error:
        check.status = CheckStatus.FAILED
        session.commit()
        raise PermanentJobError("document.unreadable") from error
    check.status = CheckStatus.DONE
    check.findings = [finding.as_json() for finding in findings]
    events.publish(session, events.WorkbookChecked(document.application_id, document.id))
    session.commit()
    return {"findings": [finding.code.value for finding in findings]}


def register_checks(registry: JobRegistry, storage: FileStorage) -> None:
    def handle(session: Session, job: Job) -> dict[str, Any]:
        return check_workbook(session, storage, UUID(str(job.payload["document_id"])))

    registry.register(CHECK_WORKBOOK, handle)

import socket
import struct
from dataclasses import dataclass
from typing import Any
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import clock
from app.core.errors import AppError
from app.core.jobs.public import Job, JobRegistry, NewJob, PermanentJobError, enqueue
from app.core.storage import FileStorage
from app.modules.audit.public import SYSTEM, AuditEvent, record
from app.modules.documents.models import Document, DocumentItem, ItemStatus, ScanStatus

SCAN = "document.scan"
RESCAN = "document.rescan"
SCAN_ATTEMPTS = 3
RESCAN_LIMIT = 200
CHUNK = 65_536
ANSWER_LIMIT = 4096
TIMEOUT_SECONDS = 60


@dataclass(frozen=True)
class Scanner:
    host: str
    port: int


class ScannerError(Exception):
    pass


_scanner: list[Scanner] = []


def configure_scanning(host: str, port: int) -> None:
    _scanner[:] = [Scanner(host, port)] if host else []


def is_enabled() -> bool:
    return bool(_scanner)


def first_status() -> ScanStatus:
    return ScanStatus.PENDING if is_enabled() else ScanStatus.OFF


def _answer(connection: socket.socket) -> str:
    answer = b""
    while b"\0" not in answer and len(answer) < ANSWER_LIMIT:
        part = connection.recv(ANSWER_LIMIT)
        if not part:
            break
        answer += part
    return answer.split(b"\0", 1)[0].decode("utf-8", "replace").strip()


def find_threat(scanner: Scanner, content: bytes) -> str | None:
    try:
        with socket.create_connection((scanner.host, scanner.port), TIMEOUT_SECONDS) as connection:
            connection.sendall(b"zINSTREAM\0")
            for start in range(0, len(content), CHUNK):
                part = content[start : start + CHUNK]
                connection.sendall(struct.pack("!I", len(part)) + part)
            connection.sendall(struct.pack("!I", 0))
            answer = _answer(connection)
    except OSError as error:
        raise ScannerError(str(error)) from error
    _, _, result = answer.partition(": ")
    if result == "OK":
        return None
    if result.endswith(" FOUND"):
        return result.removesuffix(" FOUND")
    raise ScannerError(answer or "empty answer")


def effective(status: ScanStatus) -> ScanStatus:
    waiting = status in {ScanStatus.PENDING, ScanStatus.FAILED}
    return ScanStatus.OFF if waiting and not is_enabled() else status


def require_scanned(document: Document) -> None:
    status = effective(ScanStatus(document.scan_status))
    if status == ScanStatus.INFECTED:
        raise AppError("document.infected", 409)
    if status in {ScanStatus.PENDING, ScanStatus.FAILED}:
        raise AppError("document.not_scanned", 409)


def enqueue_scan(session: Session, document: Document, reason: str = "") -> None:
    enqueue(
        session,
        NewJob(
            kind=SCAN,
            payload={"document_id": str(document.id)},
            max_attempts=SCAN_ATTEMPTS,
            dedupe_key=f"{SCAN}:{document.id}{reason}",
            application_id=document.application_id,
        ),
    )


def _enqueue_unscanned(
    session: Session, statuses: tuple[ScanStatus, ...], reason: str
) -> list[UUID]:
    documents = session.scalars(
        select(Document)
        .where(Document.scan_status.in_(statuses), Document.deleted_at.is_(None))
        .order_by(Document.created_at)
        .limit(RESCAN_LIMIT)
    ).all()
    for document in documents:
        enqueue_scan(session, document, reason)
    return [document.id for document in documents]


def _close_infected(session: Session, document: Document, threat: str) -> None:
    item = session.get(DocumentItem, document.item_id) if document.item_id else None
    latest = session.scalars(
        select(Document.id)
        .where(Document.item_id == document.item_id, Document.deleted_at.is_(None))
        .order_by(Document.version_no.desc())
        .limit(1)
    ).first()
    if item is not None and latest == document.id:
        item.status = ItemStatus.REQUESTED
        item.reviewed_at = None
        item.reviewed_by_id = None
    record(
        session,
        SYSTEM,
        AuditEvent("document.infected", "document", document.id, {"threat": threat}),
    )


def scan_document(session: Session, storage: FileStorage, document_id: UUID) -> dict[str, Any]:
    document = session.get(Document, document_id)
    if document is None or document.deleted_at is not None:
        raise PermanentJobError("document.not_found")
    if not _scanner or document.scan_status in {ScanStatus.CLEAN, ScanStatus.INFECTED}:
        return {"scan_status": document.scan_status}
    try:
        threat = find_threat(_scanner[0], storage.read(document.storage_key))
    except ScannerError:
        document.scan_status = ScanStatus.FAILED
        session.commit()
        raise
    document.scan_status = ScanStatus.CLEAN if threat is None else ScanStatus.INFECTED
    if threat is not None:
        _close_infected(session, document, threat)
    _enqueue_unscanned(session, (ScanStatus.FAILED,), f":after:{document.id}")
    session.commit()
    return {"scan_status": document.scan_status}


def register_scans(registry: JobRegistry, storage: FileStorage) -> None:
    def scan(session: Session, job: Job) -> dict[str, Any]:
        return scan_document(session, storage, UUID(str(job.payload["document_id"])))

    def rescan(session: Session, _job: Job) -> dict[str, Any]:
        if not is_enabled():
            return {"queued": 0}
        reason = f":{clock.utc_now():%Y-%m-%d}"
        queued = _enqueue_unscanned(session, (ScanStatus.OFF, ScanStatus.FAILED), reason)
        session.commit()
        return {"queued": len(queued)}

    registry.register(SCAN, scan)
    registry.register(RESCAN, rescan)

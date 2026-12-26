from dataclasses import dataclass
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modules.documents.models import (
    Document,
    DocumentItem,
    DocumentKind,
    DocumentRequirement,
    DocumentText,
    TextStatus,
)
from app.modules.documents.validation import PDF, XLSX

BANK_STATEMENTS = "bank_statements"


@dataclass(frozen=True)
class PlanText:
    document_id: UUID
    text_sha256: str
    pages: list[str]


@dataclass(frozen=True)
class ModelFile:
    document_id: UUID
    sha256: str
    storage_key: str


def _latest(session: Session, application_id: UUID, kind: DocumentKind) -> Document | None:
    return session.scalars(
        select(Document)
        .where(
            Document.application_id == application_id,
            Document.kind == kind,
            Document.deleted_at.is_(None),
        )
        .order_by(Document.created_at.desc())
    ).first()


def financial_model_file(session: Session, application_id: UUID) -> ModelFile | None:
    latest = _latest(session, application_id, DocumentKind.FINANCIAL_MODEL)
    if latest is None or latest.mime_type != XLSX:
        return None
    return ModelFile(latest.id, latest.sha256, latest.storage_key)


@dataclass(frozen=True)
class StatementFile:
    document_id: UUID
    sha256: str
    storage_key: str
    is_pdf: bool


def bank_statement_file(session: Session, application_id: UUID) -> StatementFile | None:
    latest = session.scalars(
        select(Document)
        .join(DocumentItem, DocumentItem.id == Document.item_id)
        .join(DocumentRequirement, DocumentRequirement.id == DocumentItem.requirement_id)
        .where(
            Document.application_id == application_id,
            Document.deleted_at.is_(None),
            DocumentRequirement.code == BANK_STATEMENTS,
        )
        .order_by(Document.created_at.desc())
    ).first()
    if latest is None:
        return None
    return StatementFile(
        latest.id, latest.sha256, latest.storage_key, is_pdf=latest.mime_type == PDF
    )


def business_plan_text(session: Session, application_id: UUID) -> PlanText | None:
    latest = _latest(session, application_id, DocumentKind.BUSINESS_PLAN)
    if latest is None or latest.text_status != TextStatus.EXTRACTED:
        return None
    text = session.get(DocumentText, latest.id)
    if text is None:
        return None
    return PlanText(document_id=latest.id, text_sha256=text.text_sha256, pages=list(text.pages))


@dataclass(frozen=True)
class DocumentPage:
    document_id: UUID
    document_name: str
    kind: str
    page: int
    text: str


@dataclass(frozen=True)
class ReadableDocuments:
    pages: list[DocumentPage]
    unread: list[str]


def _current_documents(session: Session, application_id: UUID) -> list[Document]:
    rows = session.scalars(
        select(Document)
        .where(Document.application_id == application_id, Document.deleted_at.is_(None))
        .order_by(Document.created_at, Document.id)
    )
    latest = {(row.item_id or row.id, row.kind): row for row in rows}
    return sorted(latest.values(), key=lambda row: row.kind != DocumentKind.BUSINESS_PLAN)


def current_document_ids(session: Session, application_id: UUID) -> set[UUID]:
    return {row.id for row in _current_documents(session, application_id)}


def _is_bank_statement(session: Session, document: Document) -> bool:
    code = session.scalar(
        select(DocumentRequirement.code)
        .join(DocumentItem, DocumentItem.requirement_id == DocumentRequirement.id)
        .where(DocumentItem.id == document.item_id)
    )
    return code == BANK_STATEMENTS


def readable_pages(session: Session, application_id: UUID) -> ReadableDocuments:
    found = ReadableDocuments(pages=[], unread=[])
    for row in _current_documents(session, application_id):
        text = session.get(DocumentText, row.id)
        private = _is_bank_statement(session, row)
        if row.text_status != TextStatus.EXTRACTED or text is None or private:
            found.unread.append(row.original_filename)
            continue
        found.pages.extend(
            DocumentPage(row.id, row.original_filename, row.kind, number, content)
            for number, content in enumerate(text.pages, start=1)
            if content.strip()
        )
    return found

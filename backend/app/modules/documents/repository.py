from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.modules.documents.models import Document, DocumentText


class DocumentRepository:
    def __init__(self, session: Session) -> None:
        self.session = session

    def add(self, document: Document) -> Document:
        self.session.add(document)
        self.session.flush()
        return document

    def get(self, document_id: UUID) -> Document | None:
        document = self.session.get(Document, document_id)
        return document if document is not None and document.deleted_at is None else None

    def for_application(self, application_id: UUID) -> list[Document]:
        query = (
            select(Document)
            .where(Document.application_id == application_id, Document.deleted_at.is_(None))
            .order_by(Document.created_at, Document.id)
        )
        return list(self.session.scalars(query))

    def count_of_kind(self, application_id: UUID, kind: str) -> int:
        query = select(func.count()).where(
            Document.application_id == application_id,
            Document.kind == kind,
            Document.deleted_at.is_(None),
        )
        return self.session.scalar(query) or 0

    def save_text(self, text: DocumentText) -> None:
        self.session.merge(text)
        self.session.flush()

    def text(self, document_id: UUID) -> DocumentText | None:
        return self.session.get(DocumentText, document_id)

    def kinds(self, application_id: UUID) -> set[str]:
        query = select(Document.kind).where(
            Document.application_id == application_id, Document.deleted_at.is_(None)
        )
        return set(self.session.scalars(query))

from dataclasses import dataclass
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modules.documents.models import Document, DocumentKind, DocumentText, TextStatus


@dataclass(frozen=True)
class PlanText:
    document_id: UUID
    text_sha256: str
    pages: list[str]


def business_plan_text(session: Session, application_id: UUID) -> PlanText | None:
    latest = session.scalars(
        select(Document)
        .where(
            Document.application_id == application_id,
            Document.kind == DocumentKind.BUSINESS_PLAN,
            Document.deleted_at.is_(None),
        )
        .order_by(Document.created_at.desc())
    ).first()
    if latest is None or latest.text_status != TextStatus.EXTRACTED:
        return None
    text = session.get(DocumentText, latest.id)
    if text is None:
        return None
    return PlanText(document_id=latest.id, text_sha256=text.text_sha256, pages=list(text.pages))

from typing import Protocol
from uuid import UUID

from sqlalchemy.orm import Session


class DocumentCodesProvider(Protocol):
    def __call__(self, session: Session, application_id: UUID) -> list[str]: ...


_missing: list[DocumentCodesProvider] = []
_pending: list[DocumentCodesProvider] = []


def set_documents_providers(missing: DocumentCodesProvider, pending: DocumentCodesProvider) -> None:
    _missing[:] = [missing]
    _pending[:] = [pending]


def missing_documents(session: Session, application_id: UUID) -> list[str]:
    return _missing[0](session, application_id) if _missing else []


def pending_documents(session: Session, application_id: UUID) -> list[str]:
    return _pending[0](session, application_id) if _pending else []

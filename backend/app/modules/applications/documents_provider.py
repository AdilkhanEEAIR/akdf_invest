from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime
from typing import Protocol
from uuid import UUID

from sqlalchemy.orm import Session


class DocumentCodesProvider(Protocol):
    def __call__(self, session: Session, application_id: UUID) -> list[str]: ...


@dataclass(frozen=True)
class ReviewState:
    received: int
    reviewed_at: datetime | None


class ReviewStateProvider(Protocol):
    def __call__(
        self, session: Session, application_ids: Sequence[UUID]
    ) -> dict[UUID, ReviewState]: ...


_missing: list[DocumentCodesProvider] = []
_pending: list[DocumentCodesProvider] = []
_states: list[ReviewStateProvider] = []


def set_documents_providers(missing: DocumentCodesProvider, pending: DocumentCodesProvider) -> None:
    _missing[:] = [missing]
    _pending[:] = [pending]


def set_review_state_provider(provider: ReviewStateProvider) -> None:
    _states[:] = [provider]


def missing_documents(session: Session, application_id: UUID) -> list[str]:
    return _missing[0](session, application_id) if _missing else []


def pending_documents(session: Session, application_id: UUID) -> list[str]:
    return _pending[0](session, application_id) if _pending else []


def review_states(session: Session, application_ids: Sequence[UUID]) -> dict[UUID, ReviewState]:
    return _states[0](session, application_ids) if _states else {}

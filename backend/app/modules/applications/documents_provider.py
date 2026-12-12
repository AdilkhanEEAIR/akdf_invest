from collections.abc import Sequence
from typing import Protocol
from uuid import UUID

from sqlalchemy.orm import Session


class AttachedDocumentsProvider(Protocol):
    def __call__(self, session: Session, application_id: UUID) -> set[str]: ...


_providers: list[AttachedDocumentsProvider] = []


def set_documents_provider(provider: AttachedDocumentsProvider) -> None:
    _providers.clear()
    _providers.append(provider)


def attached_kinds(session: Session, application_id: UUID) -> set[str]:
    return _providers[0](session, application_id) if _providers else set()


def missing_documents(session: Session, application_id: UUID, required: Sequence[str]) -> list[str]:
    attached = attached_kinds(session, application_id)
    return [kind for kind in required if kind not in attached]

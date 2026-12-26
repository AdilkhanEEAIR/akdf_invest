from collections.abc import Callable
from dataclasses import dataclass
from uuid import UUID

from sqlalchemy.orm import Session


@dataclass(frozen=True)
class ApplicationCreated:
    application_id: UUID
    walk_in: bool = False


@dataclass(frozen=True)
class ApplicationSubmitted:
    application_id: UUID


@dataclass(frozen=True)
class ApplicationApproved:
    application_id: UUID


@dataclass(frozen=True)
class PrescreeningCompleted:
    application_id: UUID


@dataclass(frozen=True)
class DocumentTextExtracted:
    application_id: UUID
    document_id: UUID
    kind: str


@dataclass(frozen=True)
class WorkbookChecked:
    application_id: UUID
    document_id: UUID


@dataclass(frozen=True)
class StatementUploaded:
    application_id: UUID
    document_id: UUID


@dataclass(frozen=True)
class AssignmentChanged:
    assignment_id: UUID


Listener = Callable[[Session, object], None]
_listeners: dict[type, list[Listener]] = {}


def subscribe[E](event_type: type[E], handler: Callable[[Session, E], None]) -> None:
    def listener(session: Session, event: object) -> None:
        if isinstance(event, event_type):
            handler(session, event)

    _listeners.setdefault(event_type, []).append(listener)


def publish(session: Session, event: object) -> None:
    for listener in _listeners.get(type(event), []):
        listener(session, event)


def reset() -> None:
    _listeners.clear()

from dataclasses import dataclass, field
from uuid import UUID

from sqlalchemy.orm import Session

from app.core.request_context import current_client_ip, current_request_id
from app.modules.audit.models import AuditLog

FORBIDDEN_KEYS = frozenset({"password", "token", "refresh_token", "access_token", "text"})


@dataclass(frozen=True)
class AuditActor:
    role: str
    user_id: UUID | None = None


SYSTEM = AuditActor(role="system")
GUEST = AuditActor(role="guest")


@dataclass(frozen=True)
class AuditEvent:
    action: str
    entity_type: str
    entity_id: UUID | str | None = None
    details: dict[str, object] = field(default_factory=dict)


def record(session: Session, actor: AuditActor, event: AuditEvent) -> None:
    unsafe = FORBIDDEN_KEYS.intersection(event.details)
    if unsafe:
        message = f"audit details must not contain {sorted(unsafe)}"
        raise ValueError(message)
    session.add(
        AuditLog(
            actor_id=actor.user_id,
            actor_role=actor.role,
            action=event.action,
            entity_type=event.entity_type,
            entity_id=str(event.entity_id) if event.entity_id is not None else None,
            request_id=current_request_id(),
            ip_address=current_client_ip(),
            details=dict(event.details),
        )
    )

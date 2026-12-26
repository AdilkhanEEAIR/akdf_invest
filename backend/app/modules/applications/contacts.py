from datetime import date, datetime, timedelta
from uuid import UUID

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import clock
from app.core.errors import AppError, ErrorDetail
from app.core.workdays import local_date
from app.modules.applications.behalf import behalf
from app.modules.applications.info_service import assign_if_free
from app.modules.applications.models import ApplicationStatus, ContactEntry, ContactKind
from app.modules.applications.service import audit_actor, get_accessible_application
from app.modules.audit.public import AuditEvent, record
from app.modules.rules.public import active_profile
from app.modules.users.public import UserRead, UserRole, full_names

EDIT_WINDOW = timedelta(days=1)
CLOCK_SKEW = timedelta(minutes=5)


class ContactFields(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    kind: ContactKind
    happened_at: AwareDatetime
    participants: str = Field(min_length=1, max_length=300)
    summary: str = Field(min_length=3, max_length=2000)
    next_step: str | None = Field(default=None, min_length=1, max_length=300)
    next_step_due: date | None = None


class ContactUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    kind: ContactKind | None = None
    happened_at: AwareDatetime | None = None
    participants: str | None = Field(default=None, min_length=1, max_length=300)
    summary: str | None = Field(default=None, min_length=3, max_length=2000)
    next_step: str | None = Field(default=None, min_length=1, max_length=300)
    next_step_due: date | None = None


class ContactRead(BaseModel):
    id: UUID
    application_id: UUID
    kind: ContactKind
    happened_at: datetime
    participants: str
    summary: str
    next_step: str | None
    next_step_due: date | None
    step_done_at: datetime | None
    step_done_by_name: str | None
    author_id: UUID
    author_name: str | None
    created_at: datetime
    is_edited: bool
    can_edit: bool


class ContactList(BaseModel):
    items: list[ContactRead]


def _analyst(user: UserRead) -> None:
    if user.role != UserRole.ANALYST:
        raise AppError("auth.forbidden", 403)


def _invalid(field: str, code: str) -> AppError:
    detail = ErrorDetail(field=field, code=code, message=code)
    return AppError("validation.failed", 422, details=[detail])


def _check(session: Session, data: ContactFields) -> None:
    if data.happened_at > clock.utc_now() + CLOCK_SKEW:
        raise _invalid("happened_at", "in_future")
    if data.next_step and data.next_step_due is None:
        raise _invalid("next_step_due", "required")
    if data.next_step_due is not None:
        if not data.next_step:
            raise _invalid("next_step", "required")
        offset = active_profile(session).config.utc_offset_hours
        if data.next_step_due < local_date(data.happened_at, offset):
            raise _invalid("next_step_due", "before_contact")


def _can_edit(user: UserRead, entry: ContactEntry) -> bool:
    return entry.author_id == user.id and clock.utc_now() < entry.created_at + EDIT_WINDOW


def _read(session: Session, user: UserRead, entries: list[ContactEntry]) -> list[ContactRead]:
    people = {entry.author_id for entry in entries}
    people |= {entry.step_done_by_id for entry in entries if entry.step_done_by_id}
    names = full_names(session, people)
    return [
        ContactRead(
            id=entry.id,
            application_id=entry.application_id,
            kind=ContactKind(entry.kind),
            happened_at=entry.happened_at,
            participants=entry.participants,
            summary=entry.summary,
            next_step=entry.next_step,
            next_step_due=entry.next_step_due,
            step_done_at=entry.step_done_at,
            step_done_by_name=names.get(entry.step_done_by_id) if entry.step_done_by_id else None,
            author_id=entry.author_id,
            author_name=names.get(entry.author_id),
            created_at=entry.created_at,
            is_edited=entry.edited_at is not None,
            can_edit=_can_edit(user, entry),
        )
        for entry in entries
    ]


def _record(
    session: Session, user: UserRead, action: str, entry: ContactEntry, **more: object
) -> None:
    details = {
        "application_id": str(entry.application_id),
        "kind": entry.kind,
        **more,
        **behalf(session, user.id, entry.application_id),
    }
    record(session, audit_actor(user), AuditEvent(action, "contact", entry.id, details))


def list_contacts(session: Session, user: UserRead, application_id: UUID) -> list[ContactRead]:
    _analyst(user)
    application = get_accessible_application(session, user, application_id)
    entries = session.scalars(
        select(ContactEntry)
        .where(ContactEntry.application_id == application.id)
        .order_by(ContactEntry.happened_at.desc(), ContactEntry.created_at.desc())
    )
    return _read(session, user, list(entries))


def add_contact(
    session: Session, user: UserRead, application_id: UUID, data: ContactFields
) -> ContactRead:
    _analyst(user)
    application = get_accessible_application(session, user, application_id)
    _check(session, data)
    if application.status == ApplicationStatus.IN_REVIEW:
        assign_if_free(application, user)
    entry = ContactEntry(application_id=application.id, author_id=user.id, **data.model_dump())
    session.add(entry)
    session.flush()
    _record(session, user, "contact.created", entry)
    session.commit()
    return _read(session, user, [entry])[0]


def _entry(session: Session, user: UserRead, contact_id: UUID) -> ContactEntry:
    _analyst(user)
    entry = session.get(ContactEntry, contact_id)
    if entry is None:
        raise AppError("resource.not_found", 404)
    return entry


def update_contact(
    session: Session, user: UserRead, contact_id: UUID, data: ContactUpdate
) -> ContactRead:
    entry = _entry(session, user, contact_id)
    if not _can_edit(user, entry):
        raise AppError("contact.not_editable", 409)
    sent = data.model_dump(exclude_unset=True)
    for name in ("kind", "happened_at", "participants", "summary"):
        if name in sent and sent[name] is None:
            raise _invalid(name, "required")
    if "next_step" in sent and sent["next_step"] is None:
        sent["next_step_due"] = None
    current = {name: getattr(entry, name) for name in ContactFields.model_fields}
    merged = ContactFields.model_validate(current | sent)
    _check(session, merged)
    values = merged.model_dump()
    changed = sorted(name for name, value in values.items() if value != current[name])
    if changed:
        for name in changed:
            setattr(entry, name, values[name])
        if "next_step" in changed or "next_step_due" in changed:
            entry.step_done_at = None
            entry.step_done_by_id = None
        entry.edited_at = clock.utc_now()
        _record(session, user, "contact.updated", entry, fields=changed)
        session.commit()
    return _read(session, user, [entry])[0]


def finish_step(session: Session, user: UserRead, contact_id: UUID) -> ContactRead:
    entry = _entry(session, user, contact_id)
    if entry.next_step is None:
        raise AppError("contact.not_editable", 409)
    if entry.step_done_at is None:
        entry.step_done_at = clock.utc_now()
        entry.step_done_by_id = user.id
        _record(session, user, "contact.step_done", entry)
        session.commit()
    return _read(session, user, [entry])[0]

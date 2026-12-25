from uuid import UUID

from fastapi import APIRouter, status

from app.modules.applications import contacts
from app.modules.applications.contacts import (
    ContactFields,
    ContactList,
    ContactRead,
    ContactUpdate,
)
from app.modules.applications.router import DbSession
from app.modules.auth.public import CurrentUser

router = APIRouter(tags=["contacts"])


@router.get("/applications/{application_id}/contacts")
def list_contacts(application_id: UUID, user: CurrentUser, session: DbSession) -> ContactList:
    return ContactList(items=contacts.list_contacts(session, user, application_id))


@router.post("/applications/{application_id}/contacts", status_code=status.HTTP_201_CREATED)
def add_contact(
    application_id: UUID, payload: ContactFields, user: CurrentUser, session: DbSession
) -> ContactRead:
    return contacts.add_contact(session, user, application_id, payload)


@router.patch("/contacts/{contact_id}")
def update_contact(
    contact_id: UUID, payload: ContactUpdate, user: CurrentUser, session: DbSession
) -> ContactRead:
    return contacts.update_contact(session, user, contact_id, payload)


@router.post("/contacts/{contact_id}/step-done")
def finish_step(contact_id: UUID, user: CurrentUser, session: DbSession) -> ContactRead:
    return contacts.finish_step(session, user, contact_id)

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.db import get_session
from app.modules.auth.public import CurrentUser
from app.modules.counterparties import links

router = APIRouter(prefix="/applications/{application_id}/company-links", tags=["counterparties"])

DbSession = Annotated[Session, Depends(get_session)]


@router.get("")
def list_links(application_id: UUID, user: CurrentUser, session: DbSession) -> links.CompanyLinks:
    return links.list_links(session, user, application_id)


@router.post("")
def add_link(
    application_id: UUID, data: links.LinkCreate, user: CurrentUser, session: DbSession
) -> links.CompanyLinks:
    return links.add_link(session, user, application_id, data)


@router.put("/matches")
def decide_match(
    application_id: UUID, data: links.MatchDecision, user: CurrentUser, session: DbSession
) -> links.CompanyLinks:
    return links.decide_match(session, user, application_id, data)


@router.delete("/{link_id}")
def remove_link(
    application_id: UUID, link_id: UUID, user: CurrentUser, session: DbSession
) -> links.CompanyLinks:
    return links.remove_link(session, user, application_id, link_id)

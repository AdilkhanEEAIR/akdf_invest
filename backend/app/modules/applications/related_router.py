from uuid import UUID

from fastapi import APIRouter

from app.modules.applications.related import RelatedApplications, related_applications
from app.modules.applications.router import DbSession, RequestLocale
from app.modules.auth.public import CurrentUser

router = APIRouter(tags=["applications"])


@router.get("/applications/{application_id}/related")
def list_related(
    application_id: UUID, user: CurrentUser, session: DbSession, locale: RequestLocale
) -> RelatedApplications:
    return related_applications(session, user, application_id, locale)

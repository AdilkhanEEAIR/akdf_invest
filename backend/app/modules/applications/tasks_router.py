from fastapi import APIRouter

from app.modules.applications.router import DbSession, RequestLocale
from app.modules.applications.tasks import TaskList, personal_tasks
from app.modules.auth.public import CurrentUser

router = APIRouter(prefix="/tasks", tags=["tasks"])


@router.get("")
def my_tasks(user: CurrentUser, session: DbSession, locale: RequestLocale) -> TaskList:
    return personal_tasks(session, user, locale)

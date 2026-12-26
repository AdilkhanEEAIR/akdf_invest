from datetime import date
from typing import Annotated

from fastapi import APIRouter, Query

from app.modules.applications.discipline import ManagementReports, management_reports
from app.modules.applications.overview import Overview, overview
from app.modules.applications.router import DbSession, RequestLocale
from app.modules.auth.public import CurrentUser

router = APIRouter(prefix="/overview", tags=["overview"])

DateFilter = Annotated[date | None, Query()]


@router.get("")
def management_overview(
    user: CurrentUser,
    session: DbSession,
    locale: RequestLocale,
    date_from: DateFilter = None,
    date_to: DateFilter = None,
) -> Overview:
    return overview(session, user, locale, date_from, date_to)


@router.get("/reports")
def deadline_reports(
    user: CurrentUser,
    session: DbSession,
    locale: RequestLocale,
    date_from: DateFilter = None,
    date_to: DateFilter = None,
) -> ManagementReports:
    return management_reports(session, user, locale, date_from, date_to)

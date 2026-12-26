from datetime import date
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, UploadFile, status
from fastapi.responses import FileResponse
from pydantic import StringConstraints
from sqlalchemy.orm import Session

from app.core.config import Settings, get_app_settings
from app.core.db import get_session
from app.core.storage import FileStorage
from app.modules.auth.public import CurrentUser
from app.modules.documents.public import read_limited
from app.modules.portfolio import (
    company_reports,
    obligations,
    returns,
    tranche_release,
    tranches,
    visits,
)
from app.modules.portfolio.files import ProjectContext, Upload, stored_file
from app.modules.portfolio.own import OwnProjectList, own_projects

router = APIRouter(prefix="/portfolio", tags=["portfolio"])

DbSession = Annotated[Session, Depends(get_session)]
Text = Annotated[str, Form(), StringConstraints(strip_whitespace=True, min_length=3)]
Comment = Annotated[str | None, Form(), StringConstraints(strip_whitespace=True, max_length=2000)]


def _context(
    user: CurrentUser,
    session: DbSession,
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ProjectContext:
    return ProjectContext(user, session, FileStorage(settings.storage_dir))


Context = Annotated[ProjectContext, Depends(_context)]


async def _upload(file: Annotated[UploadFile, File()]) -> Upload:
    return Upload(file.filename, await read_limited(file))


ProofUpload = Annotated[Upload, Depends(_upload)]


async def _optional_upload(file: Annotated[UploadFile | None, File()] = None) -> Upload | None:
    return Upload(file.filename, await read_limited(file)) if file else None


OptionalUpload = Annotated[Upload | None, Depends(_optional_upload)]


@router.get("/my-projects")
def my_projects(user: CurrentUser, session: DbSession) -> OwnProjectList:
    return own_projects(session, user)


@router.get("/projects/{project_id}/obligations")
def list_obligations(
    project_id: UUID, user: CurrentUser, session: DbSession
) -> obligations.ObligationList:
    return obligations.list_obligations(session, user, project_id)


@router.post("/projects/{project_id}/obligations", status_code=status.HTTP_201_CREATED)
def create_obligation(
    project_id: UUID, body: obligations.ObligationWrite, user: CurrentUser, session: DbSession
) -> obligations.ObligationRead:
    return obligations.create_obligation(session, user, project_id, body)


@router.patch("/obligations/{obligation_id}")
def update_obligation(
    obligation_id: UUID, body: obligations.ObligationWrite, user: CurrentUser, session: DbSession
) -> obligations.ObligationRead:
    return obligations.update_obligation(session, user, obligation_id, body)


@router.post("/obligations/{obligation_id}/submit")
def submit_obligation(
    obligation_id: UUID, upload: ProofUpload, context: Context, comment: Comment = None
) -> obligations.ObligationRead:
    return obligations.submit_obligation(context, obligation_id, upload, comment or None)


@router.post("/obligations/{obligation_id}/review")
def review_obligation(
    obligation_id: UUID, body: obligations.ObligationReview, user: CurrentUser, session: DbSession
) -> obligations.ObligationRead:
    return obligations.review_obligation(session, user, obligation_id, body)


@router.get("/projects/{project_id}/tranches")
def list_tranches(project_id: UUID, user: CurrentUser, session: DbSession) -> tranches.TrancheList:
    return tranches.list_tranches(session, user, project_id)


@router.post("/projects/{project_id}/tranches", status_code=status.HTTP_201_CREATED)
def create_tranche(
    project_id: UUID, body: tranches.TrancheWrite, user: CurrentUser, session: DbSession
) -> tranches.TrancheRead:
    return tranches.create_tranche(session, user, project_id, body)


@router.patch("/tranches/{tranche_id}")
def update_tranche(
    tranche_id: UUID, body: tranches.TrancheWrite, user: CurrentUser, session: DbSession
) -> tranches.TrancheRead:
    return tranches.update_tranche(session, user, tranche_id, body)


@router.delete("/tranches/{tranche_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_tranche(tranche_id: UUID, user: CurrentUser, session: DbSession) -> None:
    tranches.delete_tranche(session, user, tranche_id)


@router.post("/tranches/{tranche_id}/request")
def request_tranche(
    tranche_id: UUID, user: CurrentUser, session: DbSession
) -> tranches.TrancheRead:
    return tranche_release.request_tranche(session, user, tranche_id)


@router.post("/tranches/{tranche_id}/decide")
def decide_tranche(
    tranche_id: UUID, body: tranche_release.TrancheDecide, user: CurrentUser, session: DbSession
) -> tranches.TrancheRead:
    return tranche_release.decide_tranche(session, user, tranche_id, body)


@router.post("/tranches/{tranche_id}/pay")
def pay_tranche(
    tranche_id: UUID, body: tranche_release.TranchePay, user: CurrentUser, session: DbSession
) -> tranches.TrancheRead:
    return tranche_release.pay_tranche(session, user, tranche_id, body)


@router.get("/projects/{project_id}/reports")
def list_reports(
    project_id: UUID, user: CurrentUser, session: DbSession
) -> company_reports.ReportList:
    return company_reports.list_reports(session, user, project_id)


def _figures(
    revenue: Annotated[int, Form(ge=0, le=company_reports.LIMIT)],
    net_profit: Annotated[int, Form(ge=-company_reports.LIMIT, le=company_reports.LIMIT)],
    jobs: Annotated[int, Form(ge=0, le=company_reports.MAX_JOBS)],
    comment: Comment = None,
) -> company_reports.ReportFigures:
    return company_reports.ReportFigures(revenue, net_profit, jobs, comment or None)


@router.post("/reports/{report_id}/submit")
def submit_report(
    report_id: UUID,
    figures: Annotated[company_reports.ReportFigures, Depends(_figures)],
    upload: OptionalUpload,
    context: Context,
) -> company_reports.ReportRead:
    return company_reports.submit_report(context, report_id, figures, upload)


@router.post("/reports/{report_id}/review")
def review_report(
    report_id: UUID, body: company_reports.ReportReview, user: CurrentUser, session: DbSession
) -> company_reports.ReportRead:
    return company_reports.review_report(session, user, report_id, body)


@router.get("/projects/{project_id}/visits")
def list_visits(project_id: UUID, user: CurrentUser, session: DbSession) -> visits.VisitList:
    return visits.list_visits(session, user, project_id)


def _visit(
    visited_on: Annotated[date, Form()],
    participants: Annotated[
        str, Form(), StringConstraints(strip_whitespace=True, min_length=3, max_length=500)
    ],
    findings: Annotated[
        str, Form(), StringConstraints(strip_whitespace=True, min_length=3, max_length=5000)
    ],
) -> visits.VisitWrite:
    return visits.VisitWrite(visited_on, participants, findings)


async def _photos(
    photos: Annotated[list[UploadFile] | None, File(max_length=visits.MAX_PHOTOS)] = None,
) -> list[Upload]:
    return [Upload(photo.filename, await read_limited(photo)) for photo in photos or []]


@router.post("/projects/{project_id}/visits", status_code=status.HTTP_201_CREATED)
def create_visit(
    project_id: UUID,
    data: Annotated[visits.VisitWrite, Depends(_visit)],
    photos: Annotated[list[Upload], Depends(_photos)],
    context: Context,
) -> visits.VisitRead:
    return visits.create_visit(context, project_id, data, photos)


@router.get("/returns")
def portfolio_returns(user: CurrentUser, session: DbSession) -> returns.PortfolioReturns:
    return returns.portfolio_returns(session, user)


@router.get("/projects/{project_id}/returns")
def read_returns(project_id: UUID, user: CurrentUser, session: DbSession) -> returns.Returns:
    return returns.project_returns(session, user, project_id)


@router.post("/projects/{project_id}/cashflows", status_code=status.HTTP_201_CREATED)
def add_cashflow(
    project_id: UUID, body: returns.CashflowWrite, user: CurrentUser, session: DbSession
) -> returns.Returns:
    return returns.add_cashflow(session, user, project_id, body)


@router.delete("/cashflows/{cashflow_id}")
def delete_cashflow(cashflow_id: UUID, user: CurrentUser, session: DbSession) -> returns.Returns:
    return returns.delete_cashflow(session, user, cashflow_id)


@router.put("/projects/{project_id}/exit-plan")
def save_exit_plan(
    project_id: UUID, body: returns.ExitPlanWrite, user: CurrentUser, session: DbSession
) -> returns.Returns:
    return returns.save_exit_plan(session, user, project_id, body)


@router.get("/files/{file_id}")
def download_file(file_id: UUID, context: Context) -> FileResponse:
    found = stored_file(context, file_id)
    return FileResponse(
        found.path,
        media_type=found.mime_type,
        filename=found.filename,
        headers={"X-Content-Type-Options": "nosniff"},
    )

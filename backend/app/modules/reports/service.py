from dataclasses import dataclass
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import clock
from app.core.errors import AppError
from app.core.jobs.public import Job, JobRegistry, NewJob, PermanentJobError, enqueue
from app.core.storage import FileStorage
from app.modules.applications.public import (
    ApplicationStatus,
    application_record,
    closed_round_record,
    get_accessible_application,
)
from app.modules.audit.public import AuditActor, AuditEvent, record
from app.modules.reports.context import ReportRequest, build_context
from app.modules.reports.dossier import DossierSource, build_dossier
from app.modules.reports.generators import GENERATORS, MIME_TYPES
from app.modules.reports.labels import load_labels
from app.modules.reports.models import GeneratedReport, ReportKind, ReportStatus
from app.modules.reports.packs import register_pack_job
from app.modules.rules.public import profile_info
from app.modules.users.public import UserRead, UserRole, get_user

REPORT_GENERATE = "report.generate"
CLEANUP = "report.cleanup"
DOSSIER_KEPT_FOR = timedelta(days=7)
REPORT_ATTEMPTS = 3
PROTOCOL_AUTHORS = frozenset({UserRole.ANALYST, UserRole.BOARD})
VIEWERS = frozenset({UserRole.ANALYST, UserRole.BOARD, UserRole.ADMIN})


@dataclass(frozen=True)
class ReportFiles:
    storage: FileStorage
    templates_dir: Path


@dataclass(frozen=True)
class DownloadFile:
    path: Path
    filename: str
    mime_type: str


def _actor(user: UserRead) -> AuditActor:
    return AuditActor(role=user.role, user_id=user.id)


def list_reports(session: Session, user: UserRead, application_id: UUID) -> list[GeneratedReport]:
    if user.role not in VIEWERS:
        raise AppError("auth.forbidden", 403)
    get_accessible_application(session, user, application_id)
    return list(
        session.scalars(
            select(GeneratedReport)
            .where(GeneratedReport.application_id == application_id)
            .order_by(GeneratedReport.created_at.desc())
        )
    )


def request_report(
    session: Session, user: UserRead, application_id: UUID, kind: ReportKind, locale: str
) -> tuple[GeneratedReport, Job]:
    protocol = kind == ReportKind.BOARD_PROTOCOL
    if user.role not in (PROTOCOL_AUTHORS if protocol else {UserRole.ANALYST}):
        raise AppError("auth.forbidden", 403)
    application = get_accessible_application(session, user, application_id)
    if application.status in (ApplicationStatus.DRAFT, ApplicationStatus.WITHDRAWN):
        raise AppError("application.invalid_transition", 409)
    if protocol and closed_round_record(session, application_id, "ru") is None:
        raise AppError("report.not_ready", 409)
    report = GeneratedReport(
        application_id=application_id,
        kind=kind.value,
        status=ReportStatus.PENDING,
        locale=locale,
        requested_by_id=user.id,
    )
    session.add(report)
    session.flush()
    job = enqueue(
        session,
        NewJob(
            kind=REPORT_GENERATE,
            payload={"report_id": str(report.id)},
            max_attempts=REPORT_ATTEMPTS,
            dedupe_key=f"report:{report.id}",
            application_id=application_id,
            created_by_id=user.id,
        ),
    )
    report.job_id = job.id
    session.commit()
    return report, job


def _template_dir(session: Session, files: ReportFiles, application_id: UUID) -> Path:
    application = application_record(session, application_id)
    profile = profile_info(session, application.fund_profile_id) if application else None
    folder = files.templates_dir / (profile.code if profile else "default")
    return folder if folder.exists() else files.templates_dir / "default"


def _render(
    session: Session, files: ReportFiles, report: GeneratedReport, generated_by: str
) -> tuple[bytes, str]:
    templates = _template_dir(session, files, report.application_id)
    labels = load_labels(templates, report.locale)
    request = ReportRequest(
        application_id=report.application_id, locale=report.locale, generated_by=generated_by
    )
    kind = ReportKind(report.kind)
    if kind == ReportKind.DOSSIER:
        source = DossierSource(session, files.storage, templates, labels, request)
        return build_dossier(source), ".zip"
    generator = GENERATORS[kind]
    context = build_context(session, request, labels)
    content = generator.render(
        templates / generator.template, context, report.locale, labels.missing
    )
    voting = context["voting"]
    suffix = ""
    if kind == ReportKind.BOARD_PROTOCOL and isinstance(voting, dict):
        suffix = f"-{voting['position']}"
    return content, f"{suffix}.{generator.extension}"


def generate_report(session: Session, files: ReportFiles, report_id: UUID) -> dict[str, Any]:
    report = session.get(GeneratedReport, report_id)
    if report is None:
        raise PermanentJobError("resource.not_found")
    requester = get_user(session, report.requested_by_id)
    content, ending = _render(session, files, report, requester.full_name if requester else "")
    application = application_record(session, report.application_id)
    number = application.number if application and application.number else "application"
    report.storage_key = files.storage.save(content)
    report.filename = f"{number}-{report.kind}{ending}"
    report.size_bytes = len(content)
    report.status = ReportStatus.READY
    record(
        session,
        AuditActor(role=requester.role if requester else "system", user_id=report.requested_by_id),
        AuditEvent("report.generated", "report", report.id, {"kind": report.kind}),
    )
    session.commit()
    return {"report_id": str(report.id), "size_bytes": len(content)}


def download_report(
    session: Session, storage: FileStorage, user: UserRead, report_id: UUID
) -> DownloadFile:
    if user.role not in VIEWERS:
        raise AppError("auth.forbidden", 403)
    report = session.get(GeneratedReport, report_id)
    if report is None:
        raise AppError("resource.not_found", 404)
    get_accessible_application(session, user, report.application_id)
    if report.status != ReportStatus.READY or report.storage_key is None or not report.filename:
        raise AppError("report.not_ready", 409)
    record(session, _actor(user), AuditEvent("report.downloaded", "report", report.id))
    session.commit()
    return DownloadFile(
        path=storage.path_for(report.storage_key),
        filename=report.filename,
        mime_type=MIME_TYPES[ReportKind(report.kind)],
    )


def delete_old_dossiers(session: Session, storage: FileStorage, now: datetime) -> dict[str, Any]:
    old = list(
        session.scalars(
            select(GeneratedReport).where(
                GeneratedReport.kind == ReportKind.DOSSIER,
                GeneratedReport.status != ReportStatus.PENDING,
                GeneratedReport.updated_at < now - DOSSIER_KEPT_FOR,
            )
        )
    )
    keys = [report.storage_key for report in old if report.storage_key]
    for report in old:
        session.delete(report)
    session.commit()
    for key in keys:
        storage.delete(key)
    return {"deleted": len(old)}


def _mark_failed(session: Session, report_id: UUID) -> None:
    session.rollback()
    report = session.get(GeneratedReport, report_id)
    if report is not None:
        report.status = ReportStatus.FAILED
        session.commit()


def register_jobs(registry: JobRegistry, files: ReportFiles) -> None:
    def handle(session: Session, job: Job) -> dict[str, Any]:
        report_id = UUID(str(job.payload["report_id"]))
        try:
            return generate_report(session, files, report_id)
        except PermanentJobError:
            _mark_failed(session, report_id)
            raise
        except Exception:
            session.rollback()
            if job.attempts >= job.max_attempts:
                _mark_failed(session, report_id)
            raise

    def cleanup(session: Session, _job: Job) -> dict[str, Any]:
        return delete_old_dossiers(session, files.storage, clock.utc_now())

    registry.register(REPORT_GENERATE, handle)
    registry.register(CLEANUP, cleanup)
    register_pack_job(registry, files.storage)

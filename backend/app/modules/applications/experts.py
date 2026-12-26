from datetime import date, datetime
from enum import StrEnum
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import clock
from app.core.errors import AppError, ErrorDetail, conflict_error
from app.core.workdays import local_date
from app.modules.applications.behalf import behalf
from app.modules.applications.info_service import assign_if_free
from app.modules.applications.models import (
    Application,
    ApplicationStatus,
    ExpertOpinion,
    OpinionStatus,
    OpinionVerdict,
)
from app.modules.applications.service import audit_actor, get_accessible_application
from app.modules.audit.public import AuditEvent, record
from app.modules.rules.public import active_profile
from app.modules.users.public import (
    Expertise,
    NotificationType,
    UserRead,
    UserRole,
    experts,
    full_names,
    notify,
)

READERS = frozenset({UserRole.ANALYST, UserRole.BOARD, UserRole.ADMIN})
REVIEW_STATUSES = frozenset({ApplicationStatus.IN_REVIEW, ApplicationStatus.INFO_REQUESTED})
ANSWER_STATUSES = REVIEW_STATUSES | {ApplicationStatus.COMMITTEE}
VERDICT_ORDER = {
    OpinionVerdict.NEGATIVE: 0,
    OpinionVerdict.WITH_REMARKS: 1,
    OpinionVerdict.POSITIVE: 2,
}


class OpinionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    expertise: Expertise
    assigned_to_id: UUID
    due_on: date
    question: str | None = Field(default=None, min_length=1, max_length=1000)


class OpinionSubmit(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    verdict: OpinionVerdict
    body: str = Field(min_length=20, max_length=5000)


class OpinionRead(BaseModel):
    id: UUID
    application_id: UUID
    application_number: str | None
    application_title: str | None
    expertise: Expertise
    assigned_to_id: UUID
    assigned_to_name: str | None
    requested_by_name: str | None
    question: str | None
    due_on: date
    is_overdue: bool
    status: OpinionStatus
    verdict: OpinionVerdict | None
    body: str | None
    created_at: datetime
    submitted_at: datetime | None
    can_submit: bool


class OpinionList(BaseModel):
    items: list[OpinionRead]


class ApplicationOpinions(OpinionList):
    required: list[Expertise]
    ready: bool


class ExpertRead(BaseModel):
    id: UUID
    full_name: str
    expertise: Expertise


class ExpertList(BaseModel):
    items: list[ExpertRead]


class Gap(StrEnum):
    MISSING = "missing"
    WAITING = "waiting"


def _analyst(user: UserRead) -> None:
    if user.role != UserRole.ANALYST:
        raise AppError("auth.forbidden", 403)


def _invalid(field: str, code: str) -> AppError:
    return AppError(
        "validation.failed", 422, details=[ErrorDetail(field=field, code=code, message=code)]
    )


def _today(session: Session) -> date:
    return local_date(clock.utc_now(), active_profile(session).config.utc_offset_hours)


def _rows(session: Session, application_id: UUID) -> list[ExpertOpinion]:
    return list(
        session.scalars(
            select(ExpertOpinion)
            .where(ExpertOpinion.application_id == application_id)
            .order_by(ExpertOpinion.created_at.desc())
        )
    )


def _read(session: Session, rows: list[ExpertOpinion]) -> list[OpinionRead]:
    names = full_names(
        session, {row.assigned_to_id for row in rows} | {row.requested_by_id for row in rows}
    )
    today = _today(session)
    found = session.scalars(
        select(Application).where(Application.id.in_({row.application_id for row in rows}))
    )
    applications = {item.id: item for item in found}
    items = []
    for row in rows:
        application = applications[row.application_id]
        waiting = row.status == OpinionStatus.REQUESTED
        items.append(
            OpinionRead(
                id=row.id,
                application_id=row.application_id,
                application_number=application.number,
                application_title=application.title,
                expertise=Expertise(row.expertise),
                assigned_to_id=row.assigned_to_id,
                assigned_to_name=names.get(row.assigned_to_id),
                requested_by_name=names.get(row.requested_by_id),
                question=row.question,
                due_on=row.due_on,
                is_overdue=waiting and row.due_on < today,
                status=OpinionStatus(row.status),
                verdict=OpinionVerdict(row.verdict) if row.verdict else None,
                body=row.body,
                created_at=row.created_at,
                submitted_at=row.submitted_at,
                can_submit=waiting and application.status in ANSWER_STATUSES,
            )
        )
    return items


def opinion_gaps(session: Session, application_id: UUID) -> list[tuple[Expertise, Gap]]:
    rows = _rows(session, application_id)
    waiting = {row.expertise for row in rows if row.status == OpinionStatus.REQUESTED}
    answered = {row.expertise for row in rows if row.status == OpinionStatus.SUBMITTED}
    required = set(active_profile(session).config.required_expertise)
    return [
        (kind, Gap.WAITING if kind in waiting else Gap.MISSING)
        for kind in Expertise
        if kind in waiting or (kind in required and kind not in answered)
    ]


def _severity(item: OpinionRead) -> int:
    return VERDICT_ORDER[item.verdict] if item.verdict else len(VERDICT_ORDER)


def list_opinions(session: Session, user: UserRead, application_id: UUID) -> ApplicationOpinions:
    if user.role not in READERS:
        raise AppError("auth.forbidden", 403)
    application = get_accessible_application(session, user, application_id)
    items = _read(session, _rows(session, application.id))
    required = [Expertise(kind) for kind in active_profile(session).config.required_expertise]
    return ApplicationOpinions(
        items=sorted(items, key=_severity),
        required=required,
        ready=not opinion_gaps(session, application.id),
    )


def _log(session: Session, user: UserRead, action: str, row: ExpertOpinion) -> None:
    details: dict[str, object] = {
        "application_id": str(row.application_id),
        "expertise": row.expertise,
        **behalf(session, user.id, row.application_id),
    }
    if row.verdict:
        details["verdict"] = row.verdict
    record(session, audit_actor(user), AuditEvent(action, "expert_opinion", row.id, details))


def _tell(
    session: Session,
    row: ExpertOpinion,
    application: Application,
    kind: NotificationType,
    recipients: list[UUID | None],
) -> None:
    params = {
        "number": application.number or "",
        "title": application.title or "",
        "expertise": row.expertise,
    }
    notify(session, recipients, kind, application.id, params)


def request_opinion(
    session: Session, user: UserRead, application_id: UUID, data: OpinionRequest
) -> OpinionRead:
    _analyst(user)
    application = get_accessible_application(session, user, application_id)
    if application.status not in REVIEW_STATUSES:
        raise AppError(
            "application.invalid_transition",
            409,
            params={
                "from_status": application.status,
                "to_status": ApplicationStatus.IN_REVIEW.value,
            },
        )
    person = {item.id: item for item in experts(session)}.get(data.assigned_to_id)
    if person is None or person.expertise != data.expertise:
        raise _invalid("assigned_to_id", "not_found")
    if data.due_on < _today(session):
        raise _invalid("due_on", "in_past")
    if any(
        row.expertise == data.expertise and row.status == OpinionStatus.REQUESTED
        for row in _rows(session, application.id)
    ):
        raise conflict_error("expertise")
    row = ExpertOpinion(application_id=application.id, requested_by_id=user.id, **data.model_dump())
    session.add(row)
    session.flush()
    if application.status == ApplicationStatus.IN_REVIEW:
        assign_if_free(application, user)
    _tell(session, row, application, NotificationType.EXPERT_REQUESTED, [row.assigned_to_id])
    _log(session, user, "expert_opinion.requested", row)
    session.commit()
    return _read(session, [row])[0]


def cancel_opinion(session: Session, user: UserRead, opinion_id: UUID) -> None:
    _analyst(user)
    row = session.get(ExpertOpinion, opinion_id)
    if row is None:
        raise AppError("resource.not_found", 404)
    if row.status != OpinionStatus.REQUESTED:
        raise AppError("expert.not_open", 409)
    _log(session, user, "expert_opinion.cancelled", row)
    session.delete(row)
    session.commit()


def own_opinions(session: Session, user: UserRead) -> list[OpinionRead]:
    if user.role != UserRole.EXPERT:
        raise AppError("auth.forbidden", 403)
    rows = session.scalars(select(ExpertOpinion).where(ExpertOpinion.assigned_to_id == user.id))
    items = _read(session, list(rows))
    waiting = sorted((item for item in items if item.can_submit), key=lambda item: item.due_on)
    rest = [item for item in items if not item.can_submit]
    rest.sort(key=lambda item: item.submitted_at or item.created_at, reverse=True)
    return waiting + rest


def submit_opinion(
    session: Session, user: UserRead, opinion_id: UUID, data: OpinionSubmit
) -> OpinionRead:
    if user.role != UserRole.EXPERT:
        raise AppError("auth.forbidden", 403)
    row = session.get(ExpertOpinion, opinion_id)
    if row is None or row.assigned_to_id != user.id:
        raise AppError("resource.not_found", 404)
    application = session.get_one(Application, row.application_id)
    if row.status != OpinionStatus.REQUESTED or application.status not in ANSWER_STATUSES:
        raise AppError("expert.not_open", 409)
    row.status = OpinionStatus.SUBMITTED
    row.verdict = data.verdict
    row.body = data.body
    row.submitted_at = clock.utc_now()
    _tell(
        session,
        row,
        application,
        NotificationType.EXPERT_SUBMITTED,
        [row.requested_by_id, application.assigned_analyst_id],
    )
    _log(session, user, "expert_opinion.submitted", row)
    session.commit()
    return _read(session, [row])[0]


def list_experts(session: Session, user: UserRead) -> list[ExpertRead]:
    _analyst(user)
    return [
        ExpertRead(id=item.id, full_name=item.full_name, expertise=item.expertise)
        for item in experts(session)
        if item.expertise
    ]

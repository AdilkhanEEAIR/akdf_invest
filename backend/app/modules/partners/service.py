from datetime import date, datetime, timedelta
from enum import StrEnum
from typing import Annotated, Any, cast
from uuid import UUID

from pydantic import AfterValidator, BaseModel, ConfigDict, Field
from sqlalchemy import ColumnElement, CursorResult, and_, delete, func, or_, select, update
from sqlalchemy.orm import Session

from app.core import clock
from app.core.errors import AppError, ErrorDetail
from app.core.jobs.public import Job, JobRegistry
from app.core.pagination import Page, PageParams
from app.core.workdays import local_date
from app.modules.audit.public import AuditActor, AuditEvent, record
from app.modules.partners.models import Partner, PartnerKind, PartnerStatus
from app.modules.rules.public import active_profile, is_active_region
from app.modules.users.public import UserLocale, UserRead, full_names

CLEANUP = "partners.cleanup"
KEEP_REJECTED = timedelta(days=90)
MAX_TERM = timedelta(days=3 * 366)


def _today(session: Session) -> date:
    return local_date(clock.utc_now(), active_profile(session).config.utc_offset_hours)


def _unique(languages: list[UserLocale]) -> list[UserLocale]:
    return [language for language in UserLocale if language in languages]


class PartnerWrite(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    name: str = Field(min_length=3, max_length=200)
    kind: PartnerKind
    region_id: UUID
    languages: Annotated[list[UserLocale], AfterValidator(_unique)] = Field(min_length=1)
    about: str = Field(min_length=20, max_length=500)
    contact: str = Field(min_length=5, max_length=200)


class PartnerAction(StrEnum):
    ACCREDIT = "accredit"
    REJECT = "reject"
    SUSPEND = "suspend"


class PartnerGroup(StrEnum):
    APPLIED = "applied"
    ACTIVE = "active"
    HIDDEN = "hidden"


class PartnerDecision(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    action: PartnerAction
    until: date | None = None
    reason: str = Field(min_length=3, max_length=500)


class PublicPartner(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    kind: PartnerKind
    region_id: UUID
    languages: list[UserLocale]
    about: str
    contact: str
    accredited_until: date | None


class StaffPartner(PublicPartner):
    status: PartnerStatus
    expired: bool
    reason: str | None
    decided_by: str | None
    decided_at: datetime | None
    created_at: datetime


class StaffPartners(Page[StaffPartner]):
    applied_total: int


RESULTS: dict[PartnerAction, tuple[PartnerStatus, frozenset[PartnerStatus]]] = {
    PartnerAction.ACCREDIT: (
        PartnerStatus.ACCREDITED,
        frozenset({PartnerStatus.APPLIED, PartnerStatus.ACCREDITED, PartnerStatus.SUSPENDED}),
    ),
    PartnerAction.REJECT: (PartnerStatus.REJECTED, frozenset({PartnerStatus.APPLIED})),
    PartnerAction.SUSPEND: (PartnerStatus.SUSPENDED, frozenset({PartnerStatus.ACCREDITED})),
}


def _invalid(field: str, code: str) -> AppError:
    return AppError(
        "validation.failed", 422, details=[ErrorDetail(field=field, code=code, message=code)]
    )


def apply(session: Session, data: PartnerWrite) -> Partner:
    if not is_active_region(session, data.region_id):
        raise _invalid("region_id", "not_found")
    partner = Partner(**data.model_dump())
    session.add(partner)
    session.commit()
    return partner


def _is_active(today: date) -> ColumnElement[bool]:
    return and_(
        Partner.status == PartnerStatus.ACCREDITED,
        Partner.accredited_until >= today,
    )


def list_public(
    session: Session, params: PageParams, kind: PartnerKind | None, region_id: UUID | None
) -> Page[PublicPartner]:
    conditions = [_is_active(_today(session))]
    if kind:
        conditions.append(Partner.kind == kind)
    if region_id:
        conditions.append(Partner.region_id == region_id)
    rows = session.scalars(
        select(Partner)
        .where(*conditions)
        .order_by(func.lower(Partner.name), Partner.id)
        .offset(params.offset)
        .limit(params.page_size)
    )
    return Page(
        items=[PublicPartner.model_validate(row) for row in rows],
        page=params.page,
        page_size=params.page_size,
        total=session.scalar(select(func.count()).select_from(Partner).where(*conditions)) or 0,
    )


def _staff_view(session: Session, rows: list[Partner]) -> list[StaffPartner]:
    today = _today(session)
    names = full_names(session, [row.decided_by_id for row in rows if row.decided_by_id])
    return [
        StaffPartner(
            **PublicPartner.model_validate(row).model_dump(),
            status=PartnerStatus(row.status),
            expired=row.status == PartnerStatus.ACCREDITED
            and row.accredited_until is not None
            and row.accredited_until < today,
            reason=row.reason,
            decided_by=names.get(row.decided_by_id) if row.decided_by_id else None,
            decided_at=row.decided_at,
            created_at=row.created_at,
        )
        for row in rows
    ]


def list_for_staff(session: Session, params: PageParams, group: PartnerGroup) -> StaffPartners:
    today = _today(session)
    is_new = Partner.status == PartnerStatus.APPLIED
    is_hidden = or_(
        Partner.status.in_([PartnerStatus.SUSPENDED, PartnerStatus.REJECTED]),
        and_(Partner.status == PartnerStatus.ACCREDITED, Partner.accredited_until < today),
    )
    views: dict[PartnerGroup, tuple[ColumnElement[bool], ColumnElement[Any]]] = {
        PartnerGroup.APPLIED: (is_new, Partner.created_at.asc()),
        PartnerGroup.ACTIVE: (_is_active(today), Partner.accredited_until.asc()),
        PartnerGroup.HIDDEN: (is_hidden, Partner.decided_at.desc()),
    }
    condition, order = views[group]
    rows = session.scalars(
        select(Partner)
        .where(condition)
        .order_by(order, Partner.id)
        .offset(params.offset)
        .limit(params.page_size)
    ).all()
    count = select(func.count()).select_from(Partner)
    return StaffPartners(
        items=_staff_view(session, list(rows)),
        page=params.page,
        page_size=params.page_size,
        total=session.scalar(count.where(condition)) or 0,
        applied_total=session.scalar(count.where(is_new)) or 0,
    )


def _term(session: Session, data: PartnerDecision) -> date | None:
    if data.action != PartnerAction.ACCREDIT:
        return None
    today = _today(session)
    if data.until is None:
        raise _invalid("until", "required")
    if not today <= data.until <= today + MAX_TERM:
        raise _invalid("until", "out_of_range")
    return data.until


def decide(
    session: Session, user: UserRead, partner_id: UUID, data: PartnerDecision
) -> StaffPartner:
    until = _term(session, data)
    status, allowed = RESULTS[data.action]
    changed = cast(
        "CursorResult[Any]",
        session.execute(
            update(Partner)
            .where(Partner.id == partner_id, Partner.status.in_(allowed))
            .values(
                status=status,
                accredited_until=until,
                reason=data.reason,
                decided_by_id=user.id,
                decided_at=clock.utc_now(),
            )
        ),
    )
    partner = session.get(Partner, partner_id)
    if partner is None:
        raise AppError("resource.not_found", 404)
    if changed.rowcount == 0:
        raise AppError("resource.conflict", 409)
    details: dict[str, object] = {"reason": data.reason, "until": until and until.isoformat()}
    record(
        session,
        AuditActor(role=user.role, user_id=user.id),
        AuditEvent(f"partner.{status}", "partner", partner_id, details),
    )
    session.commit()
    return _staff_view(session, [partner])[0]


def delete_old_rejected(session: Session, now: datetime) -> dict[str, Any]:
    deleted = cast(
        "CursorResult[Any]",
        session.execute(
            delete(Partner).where(
                Partner.status == PartnerStatus.REJECTED, Partner.decided_at < now - KEEP_REJECTED
            )
        ),
    )
    session.commit()
    return {"deleted": deleted.rowcount}


def register_jobs(registry: JobRegistry) -> None:
    def cleanup(session: Session, _job: Job) -> dict[str, Any]:
        return delete_old_rejected(session, clock.utc_now())

    registry.register(CLEANUP, cleanup)

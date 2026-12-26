from dataclasses import dataclass
from datetime import date, datetime, timedelta
from enum import StrEnum
from typing import Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import clock
from app.core.errors import AppError, ErrorDetail
from app.core.i18n.translator import Locale
from app.core.jobs.public import Job, JobRegistry
from app.core.storage import FileStorage
from app.core.workdays import local_date
from app.modules.applications.public import (
    check_manager,
    overdue_applications,
    overview_data,
    reports_data,
)
from app.modules.audit.public import AuditActor, AuditEvent, record
from app.modules.portfolio.public import portfolio_summary
from app.modules.reports.models import ManagementPack
from app.modules.reports.pack_files import (
    PPTX_MIME,
    MonthTotals,
    PackData,
    render_pack_book,
    render_pack_slides,
)
from app.modules.reports.sheets import MIME_TYPE
from app.modules.rules.public import active_profile
from app.modules.users.public import UserRead

MONTHLY_PACK = "packs.monthly"
MONTH_PATTERN = r"^20\d{2}-(0[1-9]|1[0-2])$"
SYSTEM = AuditActor(role="system")


class PackFormat(StrEnum):
    XLSX = "xlsx"
    PPTX = "pptx"


PACK_MIME = {PackFormat.XLSX: MIME_TYPE, PackFormat.PPTX: PPTX_MIME}


class PackWrite(BaseModel):
    model_config = ConfigDict(extra="forbid")

    month: str = Field(pattern=MONTH_PATTERN)
    locale: Locale = "ru"


class PackRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    month: str
    locale: Locale
    created_at: datetime


class PackList(BaseModel):
    items: list[PackRead]
    latest_month: str


@dataclass(frozen=True)
class PackFile:
    filename: str
    content: bytes
    media_type: str


def _today(session: Session) -> date:
    return local_date(clock.utc_now(), active_profile(session).config.utc_offset_hours)


def _previous(first: date) -> date:
    return (first - timedelta(days=1)).replace(day=1)


def _last_day(first: date) -> date:
    return (first + timedelta(days=31)).replace(day=1) - timedelta(days=1)


def latest_month(session: Session) -> date:
    return _previous(_today(session).replace(day=1))


def _totals(session: Session, first: date, locale: Locale) -> MonthTotals:
    last = _last_day(first)
    return MonthTotals(
        overview=overview_data(session, locale, first, last),
        reports=reports_data(session, locale, first, last),
    )


def _make(
    session: Session, storage: FileStorage, data: PackWrite, author: UserRead | None
) -> ManagementPack:
    existing = session.scalars(
        select(ManagementPack).where(
            ManagementPack.month == data.month, ManagementPack.locale == data.locale
        )
    ).first()
    if existing is not None:
        return existing
    first = date.fromisoformat(f"{data.month}-01")
    content = PackData(
        month=first,
        made_on=_today(session),
        locale=data.locale,
        current=_totals(session, first, data.locale),
        previous=_totals(session, _previous(first), data.locale),
        overdue=overdue_applications(session, data.locale),
        portfolio=portfolio_summary(session),
    )
    pack = ManagementPack(
        month=data.month,
        locale=data.locale,
        xlsx_key=storage.save(render_pack_book(content)),
        pptx_key=storage.save(render_pack_slides(content)),
        created_by_id=author.id if author else None,
    )
    session.add(pack)
    session.flush()
    record(
        session,
        AuditActor(role=author.role, user_id=author.id) if author else SYSTEM,
        AuditEvent(
            "overview.pack_made",
            "management_pack",
            pack.id,
            {"month": data.month, "locale": data.locale},
        ),
    )
    session.commit()
    return pack


def list_packs(session: Session, user: UserRead) -> PackList:
    check_manager(user)
    packs = session.scalars(
        select(ManagementPack).order_by(ManagementPack.month.desc(), ManagementPack.locale)
    )
    return PackList(
        items=[PackRead.model_validate(pack) for pack in packs],
        latest_month=latest_month(session).strftime("%Y-%m"),
    )


def make_pack(session: Session, user: UserRead, storage: FileStorage, data: PackWrite) -> PackRead:
    check_manager(user)
    if data.month > latest_month(session).strftime("%Y-%m"):
        raise AppError(
            "validation.failed",
            422,
            details=[
                ErrorDetail(field="month", code="not_finished", message="month is not over yet")
            ],
        )
    return PackRead.model_validate(_make(session, storage, data, user))


def pack_file(
    session: Session, user: UserRead, storage: FileStorage, target: tuple[UUID, PackFormat]
) -> PackFile:
    check_manager(user)
    pack_id, kind = target
    pack = session.get(ManagementPack, pack_id)
    if pack is None:
        raise AppError("resource.not_found", 404)
    content = storage.read(pack.xlsx_key if kind == PackFormat.XLSX else pack.pptx_key)
    record(
        session,
        AuditActor(role=user.role, user_id=user.id),
        AuditEvent("overview.pack_downloaded", "management_pack", pack.id, {"kind": kind.value}),
    )
    session.commit()
    return PackFile(f"akdf-{pack.month}-{pack.locale}.{kind.value}", content, PACK_MIME[kind])


def register_pack_job(registry: JobRegistry, storage: FileStorage) -> None:
    def monthly(session: Session, _job: Job) -> dict[str, Any]:
        month = latest_month(session).strftime("%Y-%m")
        return {"pack_id": str(_make(session, storage, PackWrite(month=month), None).id)}

    registry.register(MONTHLY_PACK, monthly)

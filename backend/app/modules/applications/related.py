from dataclasses import dataclass
from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.core.i18n.translator import Locale
from app.modules.applications.models import Application, ApplicationStatus, Decision
from app.modules.applications.service import get_accessible_application, visible_query
from app.modules.applications.voting_service import decision_reasons
from app.modules.organizations.public import get_organization
from app.modules.users.public import UserRead, UserRole

SIMILAR_LIMIT = 5
AMOUNT_SPREAD_PERCENT = 10


class RelatedItem(BaseModel):
    id: UUID
    number: str | None
    title: str | None
    status: ApplicationStatus
    organization_name: str | None
    requested_amount: int | None
    approved_amount: int | None
    submitted_at: datetime | None
    decided_at: datetime | None
    refusal_reasons: list[str]
    same_region: bool
    amount_difference_percent: int | None


class RelatedApplications(BaseModel):
    same_company: list[RelatedItem]
    similar: list[RelatedItem]


def _amount_gap(current: Application, other: Application) -> float | None:
    if not current.requested_amount or other.requested_amount is None:
        return None
    gap = abs(other.requested_amount - current.requested_amount) * 100 / current.requested_amount
    return gap if gap <= AMOUNT_SPREAD_PERCENT else None


def _same_region(current: Application, other: Application) -> bool:
    return (
        current.project_region_id is not None
        and current.project_region_id == other.project_region_id
    )


def _item(
    session: Session, current: Application, other: Application, locale: Locale
) -> RelatedItem:
    organization = get_organization(session, other.organization_id)
    decision = session.scalars(
        select(Decision).where(Decision.application_id == other.id)
    ).one_or_none()
    gap = _amount_gap(current, other)
    return RelatedItem(
        id=other.id,
        number=other.number,
        title=other.title,
        status=ApplicationStatus(other.status),
        organization_name=organization.legal_name if organization else None,
        requested_amount=other.requested_amount,
        approved_amount=decision.approved_amount if decision else None,
        submitted_at=other.submitted_at,
        decided_at=other.decided_at,
        refusal_reasons=decision_reasons(session, decision, locale) if decision else [],
        same_region=_same_region(current, other),
        amount_difference_percent=None if gap is None else round(gap),
    )


def _similar(session: Session, current: Application) -> list[Application]:
    if current.sector_id is None:
        return []
    amount = current.requested_amount or 0
    spread = amount * AMOUNT_SPREAD_PERCENT / 100
    found = session.scalars(
        select(Application).where(
            Application.organization_id != current.organization_id,
            Application.status != ApplicationStatus.DRAFT,
            Application.sector_id == current.sector_id,
            or_(
                Application.project_region_id == current.project_region_id,
                Application.requested_amount.between(amount - spread, amount + spread),
            ),
        )
    )

    def closeness(other: Application) -> tuple[int, float, float]:
        gap = _amount_gap(current, other)
        matched = int(_same_region(current, other)) + int(gap is not None)
        submitted = other.submitted_at.timestamp() if other.submitted_at else 0.0
        return -matched, AMOUNT_SPREAD_PERCENT + 1 if gap is None else gap, -submitted

    return sorted(found, key=closeness)[:SIMILAR_LIMIT]


def related_applications(
    session: Session, user: UserRead, application_id: UUID, locale: Locale
) -> RelatedApplications:
    if user.role != UserRole.ANALYST:
        raise AppError("auth.forbidden", 403)
    current = get_accessible_application(session, user, application_id)
    earlier = session.scalars(
        select(Application)
        .where(
            Application.organization_id == current.organization_id,
            Application.id != current.id,
            Application.status != ApplicationStatus.DRAFT,
        )
        .order_by(Application.submitted_at.desc())
    )
    return RelatedApplications(
        same_company=[_item(session, current, other, locale) for other in earlier],
        similar=[_item(session, current, other, locale) for other in _similar(session, current)],
    )


class ApplicationRef(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    number: str | None
    title: str | None
    status: ApplicationStatus


@dataclass(frozen=True)
class SubmittedCompany:
    organization_id: UUID
    snapshot: dict[str, Any]


def submitted_company(session: Session, application_id: UUID) -> SubmittedCompany | None:
    application = session.get(Application, application_id)
    if application is None or not application.company_snapshot:
        return None
    return SubmittedCompany(application.organization_id, application.company_snapshot)


def latest_application(
    session: Session, user: UserRead, organization_id: UUID
) -> ApplicationRef | None:
    found = session.scalars(
        visible_query(user, None)
        .where(
            Application.organization_id == organization_id,
            Application.status != ApplicationStatus.DRAFT,
        )
        .order_by(Application.submitted_at.desc())
        .limit(1)
    ).first()
    return ApplicationRef.model_validate(found) if found else None

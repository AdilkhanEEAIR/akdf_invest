from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
from typing import Any
from uuid import UUID

from pydantic import BaseModel
from sqlalchemy import ColumnElement, Select, and_, case, func, select
from sqlalchemy.orm import Session

from app.core import clock
from app.core.errors import AppError, ErrorDetail
from app.core.i18n.translator import Locale
from app.core.workdays import fund_zone, local_date, working_days_between
from app.modules.applications.models import (
    Application,
    ApplicationStatus,
    Decision,
    DecisionOutcome,
    ReviewStage,
    StageOutcome,
    Vote,
)
from app.modules.applications.voting import VoteChoice
from app.modules.rules.public import (
    FundProfileConfig,
    active_profile,
    region_items,
    rejection_reasons,
    sector_items,
)
from app.modules.users.public import UserRead, UserRole, analyst_ids, full_names

DEFAULT_PERIOD_DAYS = 365
IN_WORK_STATUSES = (ApplicationStatus.IN_REVIEW, ApplicationStatus.INFO_REQUESTED)


class StageCount(BaseModel):
    code: str
    title: str
    count: int


class StageDuration(BaseModel):
    code: str
    title: str
    norm_days: int | None
    average_days: float | None
    finished: int


class Decisions(BaseModel):
    approved: int
    rejected: int


class ReasonCount(BaseModel):
    code: str
    title: str
    votes: int


class GroupTotal(BaseModel):
    id: UUID | None
    title: str | None
    count: int
    requested_amount: int


class AnalystLoad(BaseModel):
    analyst_id: UUID | None
    name: str | None
    in_work: int
    overdue: int


class Overview(BaseModel):
    date_from: date
    date_to: date
    submitted: int
    approved_of_submitted: int
    requested_amount: int
    overdue: list[StageCount]
    funnel: list[StageCount]
    durations: list[StageDuration]
    decisions: Decisions
    rejection_reasons: list[ReasonCount]
    regions: list[GroupTotal]
    sectors: list[GroupTotal]
    workload: list[AnalystLoad]


@dataclass(frozen=True)
class Period:
    date_from: date
    date_to: date
    start: datetime
    end: datetime

    def contains(self, column: Any) -> ColumnElement[bool]:
        return and_(column >= self.start, column < self.end)


def day_start(day: date, utc_offset_hours: int) -> datetime:
    return datetime.combine(day, time.min, tzinfo=fund_zone(utc_offset_hours))


def period_of(date_from: date | None, date_to: date | None, config: FundProfileConfig) -> Period:
    offset = config.utc_offset_hours
    last = date_to or local_date(clock.utc_now(), offset)
    first = date_from or last - timedelta(days=DEFAULT_PERIOD_DAYS - 1)
    if first > last:
        raise AppError(
            "validation.failed",
            422,
            details=[
                ErrorDetail(field="date_from", code="after_date_to", message="period is reversed")
            ],
        )
    return Period(
        date_from=first,
        date_to=last,
        start=day_start(first, offset),
        end=day_start(last + timedelta(days=1), offset),
    )


def overdue_stage(now: datetime) -> ColumnElement[bool]:
    return and_(
        ReviewStage.finished_at.is_(None),
        ReviewStage.paused_at.is_(None),
        ReviewStage.due_at < now,
    )


def rejected_for(reason_code: str) -> Select[UUID]:
    return (
        select(Decision.application_id)
        .join(Vote, Vote.round_id == Decision.voting_round_id)
        .where(
            Decision.outcome == DecisionOutcome.REJECTED,
            Vote.choice == VoteChoice.AGAINST,
            Vote.reason_code == reason_code,
        )
    )


def stage_titles(
    session: Session, config: FundProfileConfig, codes: set[str], locale: Locale
) -> dict[str, str]:
    titles = {stage.code: str(getattr(stage.names, locale)) for stage in config.review_route}
    missing = codes - set(titles)
    if missing:
        routes = session.scalars(
            select(Application.review_route)
            .join(ReviewStage, ReviewStage.application_id == Application.id)
            .where(ReviewStage.stage_code.in_(missing))
            .distinct()
        )
        for route in routes:
            for stage in route or []:
                if stage["code"] in missing:
                    titles.setdefault(stage["code"], str(stage["names"][locale]))
    return titles


def _reached(session: Session, period: Period) -> dict[str, int]:
    rows = session.execute(
        select(ReviewStage.stage_code, func.count(ReviewStage.application_id.distinct()))
        .join(Application, Application.id == ReviewStage.application_id)
        .where(period.contains(Application.submitted_at))
        .group_by(ReviewStage.stage_code)
    )
    return dict(rows.all())


def _overdue(session: Session, now: datetime) -> dict[str, int]:
    rows = session.execute(
        select(ReviewStage.stage_code, func.count())
        .where(overdue_stage(now))
        .group_by(ReviewStage.stage_code)
    )
    return dict(rows.all())


def _lengths(session: Session, period: Period, config: FundProfileConfig) -> dict[str, list[int]]:
    rows = session.execute(
        select(
            ReviewStage.stage_code,
            ReviewStage.started_at,
            ReviewStage.finished_at,
            ReviewStage.paused_working_days,
        )
        .join(Application, Application.id == ReviewStage.application_id)
        .where(
            period.contains(ReviewStage.finished_at),
            ReviewStage.outcome.in_([StageOutcome.PASSED, StageOutcome.CLOSED]),
            Application.status != ApplicationStatus.WITHDRAWN,
        )
    )
    lengths: dict[str, list[int]] = {}
    for code, started_at, finished_at, paused in rows:
        if finished_at is None:
            continue
        days = working_days_between(
            started_at, finished_at, config.holidays, config.utc_offset_hours
        )
        lengths.setdefault(code, []).append(max(days - paused, 0))
    return lengths


def _decisions(session: Session, period: Period) -> Decisions:
    rows = session.execute(
        select(Application.status, func.count())
        .where(
            period.contains(Application.decided_at),
            Application.status.in_([ApplicationStatus.APPROVED, ApplicationStatus.REJECTED]),
        )
        .group_by(Application.status)
    )
    counts = dict(rows.all())
    return Decisions(
        approved=counts.get(ApplicationStatus.APPROVED, 0),
        rejected=counts.get(ApplicationStatus.REJECTED, 0),
    )


def _reasons(session: Session, period: Period, locale: Locale) -> list[ReasonCount]:
    rows = session.execute(
        select(Vote.reason_code, func.count())
        .join(Decision, Decision.voting_round_id == Vote.round_id)
        .join(Application, Application.id == Decision.application_id)
        .where(
            Decision.outcome == DecisionOutcome.REJECTED,
            Vote.choice == VoteChoice.AGAINST,
            period.contains(Application.decided_at),
        )
        .group_by(Vote.reason_code)
    )
    votes = dict(rows.all())
    found = [
        ReasonCount(code=item.code, title=item.name, votes=votes[item.code])
        for item in rejection_reasons(session, locale)
        if item.code in votes
    ]
    return sorted(found, key=lambda item: -item.votes)


def _groups(
    session: Session, period: Period, column: Any, titles: dict[UUID, str]
) -> list[GroupTotal]:
    rows = session.execute(
        select(column, func.count(), func.coalesce(func.sum(Application.requested_amount), 0))
        .where(period.contains(Application.submitted_at))
        .group_by(column)
    )
    groups = [
        GroupTotal(id=key, title=titles.get(key), count=count, requested_amount=int(amount))
        for key, count, amount in rows
    ]
    return sorted(groups, key=lambda item: (-item.count, -item.requested_amount, item.title or ""))


def _workload(session: Session, now: datetime) -> list[AnalystLoad]:
    rows = session.execute(
        select(
            Application.assigned_analyst_id,
            func.count(),
            func.sum(case((ReviewStage.id.is_not(None), 1), else_=0)),
        )
        .outerjoin(
            ReviewStage, and_(ReviewStage.application_id == Application.id, overdue_stage(now))
        )
        .where(Application.status.in_(IN_WORK_STATUSES))
        .group_by(Application.assigned_analyst_id)
    ).all()
    loads = {analyst_id: (int(total), int(late)) for analyst_id, total, late in rows}
    people = set(analyst_ids(session)) | {key for key in loads if key is not None}
    names = full_names(session, people)
    result = [
        AnalystLoad(
            analyst_id=person,
            name=names.get(person),
            in_work=loads.get(person, (0, 0))[0],
            overdue=loads.get(person, (0, 0))[1],
        )
        for person in people
    ]
    result.sort(key=lambda item: (-item.in_work, item.name or ""))
    if None in loads:
        total, late = loads[None]
        result.append(AnalystLoad(analyst_id=None, name=None, in_work=total, overdue=late))
    return result


def _submitted(session: Session, period: Period) -> tuple[int, int, int]:
    total, approved, amount = session.execute(
        select(
            func.count(),
            func.coalesce(
                func.sum(case((Application.status == ApplicationStatus.APPROVED, 1), else_=0)), 0
            ),
            func.coalesce(func.sum(Application.requested_amount), 0),
        ).where(period.contains(Application.submitted_at))
    ).one()
    return int(total), int(approved), int(amount)


def check_manager(user: UserRead) -> None:
    if user.role not in {UserRole.BOARD, UserRole.ADMIN}:
        raise AppError("auth.forbidden", 403)


def overview(
    session: Session,
    user: UserRead,
    locale: Locale,
    date_from: date | None = None,
    date_to: date | None = None,
) -> Overview:
    check_manager(user)
    return overview_data(session, locale, date_from, date_to)


def overview_data(
    session: Session, locale: Locale, date_from: date | None, date_to: date | None
) -> Overview:
    config = active_profile(session).config
    period = period_of(date_from, date_to, config)
    now = clock.utc_now()
    reached = _reached(session, period)
    late = _overdue(session, now)
    lengths = _lengths(session, period, config)
    titles = stage_titles(session, config, {*reached, *late, *lengths}, locale)
    norms = {stage.code: stage.working_days for stage in config.review_route}
    submitted, approved, amount = _submitted(session, period)
    name = f"name_{locale}"
    return Overview(
        date_from=period.date_from,
        date_to=period.date_to,
        submitted=submitted,
        approved_of_submitted=approved,
        requested_amount=amount,
        overdue=[
            StageCount(code=code, title=title, count=late[code])
            for code, title in titles.items()
            if code in late
        ],
        funnel=[
            StageCount(code=code, title=title, count=reached.get(code, 0))
            for code, title in titles.items()
            if code in norms or code in reached
        ],
        durations=[
            StageDuration(
                code=code,
                title=title,
                norm_days=norms.get(code),
                average_days=(
                    round(sum(lengths[code]) / len(lengths[code]), 1) if code in lengths else None
                ),
                finished=len(lengths.get(code, [])),
            )
            for code, title in titles.items()
            if code in norms or code in lengths
        ],
        decisions=_decisions(session, period),
        rejection_reasons=_reasons(session, period, locale),
        regions=_groups(
            session,
            period,
            Application.project_region_id,
            {
                UUID(item.id): str(getattr(item, name))
                for item in region_items(session, include_inactive=True)
            },
        ),
        sectors=_groups(
            session,
            period,
            Application.sector_id,
            {
                UUID(item.id): str(getattr(item, name))
                for item in sector_items(session, include_inactive=True)
            },
        ),
        workload=_workload(session, now),
    )

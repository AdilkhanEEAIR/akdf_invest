from collections import Counter, defaultdict
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import date, datetime
from uuid import UUID

from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import clock
from app.core.i18n.translator import Locale
from app.core.workdays import working_days_between
from app.modules.applications.models import Application, Decision, DecisionOutcome, ReviewStage
from app.modules.applications.overview import (
    Period,
    check_manager,
    overdue_stage,
    period_of,
    stage_titles,
)
from app.modules.rules.public import FundProfileConfig, active_profile, region_items
from app.modules.users.public import UserRead, full_names

LONGEST_PAUSES = 5


class RegionReport(BaseModel):
    id: UUID | None
    title: str | None
    submitted: int
    requested_amount: int
    approved: int
    approved_amount: int
    jobs: int


class StageDiscipline(BaseModel):
    code: str
    title: str
    finished: int
    on_time: int


class AnalystDiscipline(BaseModel):
    analyst_id: UUID | None
    name: str | None
    applications: int
    finished: int
    on_time: int


class Pause(BaseModel):
    application_id: UUID
    number: str | None
    title: str | None
    days: int


class ManagementReports(BaseModel):
    date_from: date
    date_to: date
    regions: list[RegionReport]
    stages: list[StageDiscipline]
    analysts: list[AnalystDiscipline]
    pauses: list[Pause]


class OverdueApplication(BaseModel):
    number: str | None
    title: str | None
    stage: str
    due_on: date
    days: int
    analyst: str | None


@dataclass(frozen=True)
class FinishedStage:
    application_id: UUID
    analyst_id: UUID | None
    number: str | None
    title: str | None
    code: str
    on_time: bool
    paused_days: int
    by_board: bool


def _finished(session: Session, period: Period) -> list[FinishedStage]:
    rows = session.execute(
        select(ReviewStage, Application)
        .join(Application, Application.id == ReviewStage.application_id)
        .where(period.contains(ReviewStage.finished_at))
    )
    found = []
    for stage, application in rows:
        committees = {
            item["code"] for item in application.review_route or [] if item["status"] == "committee"
        }
        found.append(
            FinishedStage(
                application_id=application.id,
                analyst_id=application.assigned_analyst_id,
                number=application.number,
                title=application.title,
                code=stage.stage_code,
                on_time=stage.finished_at is not None and stage.finished_at <= stage.due_at,
                paused_days=stage.paused_working_days,
                by_board=stage.stage_code in committees,
            )
        )
    return found


def _regions(session: Session, period: Period, locale: Locale) -> list[RegionReport]:
    submitted = {
        region: (int(count), int(amount))
        for region, count, amount in session.execute(
            select(
                Application.project_region_id,
                func.count(),
                func.coalesce(func.sum(Application.requested_amount), 0),
            )
            .where(period.contains(Application.submitted_at))
            .group_by(Application.project_region_id)
        )
    }
    approved = {
        region: (int(count), int(amount), int(jobs))
        for region, count, amount, jobs in session.execute(
            select(
                Application.project_region_id,
                func.count(),
                func.coalesce(func.sum(Decision.approved_amount), 0),
                func.coalesce(func.sum(Application.new_jobs_count), 0),
            )
            .join(Decision, Decision.application_id == Application.id)
            .where(
                Decision.outcome == DecisionOutcome.APPROVED,
                period.contains(Application.decided_at),
            )
            .group_by(Application.project_region_id)
        )
    }
    titles = {
        UUID(item.id): str(getattr(item, f"name_{locale}"))
        for item in region_items(session, include_inactive=True)
    }
    rows = [
        RegionReport(
            id=region,
            title=titles.get(region) if region else None,
            submitted=submitted.get(region, (0, 0))[0],
            requested_amount=submitted.get(region, (0, 0))[1],
            approved=approved.get(region, (0, 0, 0))[0],
            approved_amount=approved.get(region, (0, 0, 0))[1],
            jobs=approved.get(region, (0, 0, 0))[2],
        )
        for region in {*submitted, *approved}
    ]
    return sorted(rows, key=lambda row: (-row.submitted, -row.approved, row.title or ""))


def _stages(finished: Iterable[FinishedStage], titles: dict[str, str]) -> list[StageDiscipline]:
    total: Counter[str] = Counter()
    kept: Counter[str] = Counter()
    for item in finished:
        total[item.code] += 1
        kept[item.code] += item.on_time
    return [
        StageDiscipline(code=code, title=title, finished=total[code], on_time=kept[code])
        for code, title in titles.items()
        if code in total
    ]


def _analysts(session: Session, finished: Iterable[FinishedStage]) -> list[AnalystDiscipline]:
    grouped: dict[UUID | None, list[FinishedStage]] = defaultdict(list)
    for item in finished:
        if not item.by_board:
            grouped[item.analyst_id].append(item)
    names = full_names(session, {key for key in grouped if key is not None})
    rows = [
        AnalystDiscipline(
            analyst_id=analyst,
            name=names.get(analyst) if analyst else None,
            applications=len({item.application_id for item in items}),
            finished=len(items),
            on_time=sum(item.on_time for item in items),
        )
        for analyst, items in grouped.items()
    ]
    return sorted(rows, key=lambda row: (row.name is None, -row.finished, row.name or ""))


def _pauses(finished: Iterable[FinishedStage]) -> list[Pause]:
    days: Counter[UUID] = Counter()
    known: dict[UUID, FinishedStage] = {}
    for item in finished:
        if item.paused_days > 0:
            days[item.application_id] += item.paused_days
            known[item.application_id] = item
    return [
        Pause(
            application_id=application_id,
            number=known[application_id].number,
            title=known[application_id].title,
            days=total,
        )
        for application_id, total in days.most_common(LONGEST_PAUSES)
    ]


def reports_data(
    session: Session, locale: Locale, date_from: date | None, date_to: date | None
) -> ManagementReports:
    config = active_profile(session).config
    period = period_of(date_from, date_to, config)
    finished = _finished(session, period)
    titles = stage_titles(session, config, {item.code for item in finished}, locale)
    return ManagementReports(
        date_from=period.date_from,
        date_to=period.date_to,
        regions=_regions(session, period, locale),
        stages=_stages(finished, titles),
        analysts=_analysts(session, finished),
        pauses=_pauses(finished),
    )


def management_reports(
    session: Session,
    user: UserRead,
    locale: Locale,
    date_from: date | None = None,
    date_to: date | None = None,
) -> ManagementReports:
    check_manager(user)
    return reports_data(session, locale, date_from, date_to)


def _late(due_at: datetime, now: datetime, config: FundProfileConfig) -> int:
    return max(working_days_between(due_at, now, config.holidays, config.utc_offset_hours), 1)


def overdue_applications(session: Session, locale: Locale) -> list[OverdueApplication]:
    config = active_profile(session).config
    now = clock.utc_now()
    rows = session.execute(
        select(ReviewStage, Application)
        .join(Application, Application.id == ReviewStage.application_id)
        .where(overdue_stage(now))
        .order_by(ReviewStage.due_at)
    ).all()
    titles = stage_titles(session, config, {stage.stage_code for stage, _ in rows}, locale)
    names = full_names(
        session, {item.assigned_analyst_id for _, item in rows if item.assigned_analyst_id}
    )
    return [
        OverdueApplication(
            number=application.number,
            title=application.title,
            stage=titles.get(stage.stage_code, stage.stage_code),
            due_on=stage.due_at.date(),
            days=_late(stage.due_at, now, config),
            analyst=(
                names.get(application.assigned_analyst_id)
                if application.assigned_analyst_id
                else None
            ),
        )
        for stage, application in rows
    ]

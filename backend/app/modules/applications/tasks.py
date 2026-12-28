from datetime import date, datetime, time, timedelta
from enum import StrEnum
from uuid import UUID

from pydantic import BaseModel
from sqlalchemy import and_, func, or_, select
from sqlalchemy.orm import Session

from app.core import clock
from app.core.errors import AppError
from app.core.i18n.translator import Locale
from app.core.workdays import add_working_days, fund_zone, local_date, working_days_between
from app.modules.applications.documents_provider import ReviewState, review_states
from app.modules.applications.models import (
    Application,
    ApplicationStatus,
    Comment,
    Conclusion,
    ContactEntry,
    InfoRequest,
    ReviewStage,
    StageOutcome,
)
from app.modules.applications.prescreening import STAGE_WARNING_WORKING_DAYS
from app.modules.applications.stages import route_of
from app.modules.rules.public import FundProfileConfig, active_profile
from app.modules.users.public import UserRead, UserRole, replaced_by

LIMIT = 100
WEEK_DAYS = 7
ANSWER_WORKING_DAYS = 1
END_OF_DAY = time(23, 59, 59)
OPEN_STATUSES = (
    ApplicationStatus.IN_REVIEW,
    ApplicationStatus.INFO_REQUESTED,
    ApplicationStatus.COMMITTEE,
)


class TaskKind(StrEnum):
    REWORK = "rework"
    ANSWER = "answer"
    DOCUMENTS = "documents"
    STAGE = "stage"
    CONTACT = "contact"
    UNASSIGNED = "unassigned"


class TaskGroup(StrEnum):
    OVERDUE = "overdue"
    TODAY = "today"
    WEEK = "week"
    LATER = "later"


class TaskReason(BaseModel):
    kind: TaskKind
    count: int = 1
    text: str | None = None


class TaskItem(BaseModel):
    application_id: UUID
    number: str | None
    title: str | None
    organization_name: str | None
    stage_name: str
    stage_started_at: datetime
    due_at: datetime
    group: TaskGroup
    reasons: list[TaskReason]
    instead_of: str | None = None


class TaskList(BaseModel):
    items: list[TaskItem]
    total: int
    urgent: int


URGENT = frozenset({TaskGroup.OVERDUE, TaskGroup.TODAY})


class _Facts:
    def __init__(self, session: Session, people: list[UUID], ids: list[UUID]) -> None:
        self.stages: dict[UUID, list[ReviewStage]] = {}
        for stage in session.scalars(
            select(ReviewStage)
            .where(ReviewStage.application_id.in_(ids))
            .order_by(ReviewStage.position)
        ):
            self.stages.setdefault(stage.application_id, []).append(stage)
        self.requests: dict[UUID, InfoRequest] = {
            request.application_id: request
            for request in session.scalars(
                select(InfoRequest)
                .where(InfoRequest.application_id.in_(ids))
                .order_by(InfoRequest.created_at)
            )
        }
        comments = session.execute(
            select(Comment.application_id, func.max(Comment.created_at))
            .where(Comment.application_id.in_(ids), Comment.author_id.in_(people))
            .group_by(Comment.application_id)
        )
        self.comments: dict[UUID, datetime] = {row[0]: row[1] for row in comments}
        conclusions = session.execute(
            select(Conclusion.application_id, Conclusion.updated_at).where(
                Conclusion.application_id.in_(ids)
            )
        )
        self.conclusions: dict[UUID, datetime] = {row[0]: row[1] for row in conclusions}
        self.steps: dict[UUID, list[ContactEntry]] = {}
        self.contacts: dict[UUID, datetime] = {}
        for entry in session.scalars(
            select(ContactEntry)
            .where(ContactEntry.application_id.in_(ids))
            .order_by(ContactEntry.next_step_due, ContactEntry.created_at)
        ):
            latest = self.contacts.get(entry.application_id, entry.created_at)
            self.contacts[entry.application_id] = max(latest, entry.created_at)
            if entry.next_step is not None and entry.step_done_at is None:
                self.steps.setdefault(entry.application_id, []).append(entry)
        self.reviews: dict[UUID, ReviewState] = review_states(session, ids)

    def last_action(self, application_id: UUID, current: ReviewStage) -> datetime:
        review = self.reviews.get(application_id)
        moments = (
            current.started_at,
            self.comments.get(application_id),
            self.conclusions.get(application_id),
            self.contacts.get(application_id),
            review.reviewed_at if review else None,
        )
        return max(moment for moment in moments if moment is not None)


class _Collector:
    def __init__(
        self, config: FundProfileConfig, facts: _Facts, now: datetime, replaced: dict[UUID, str]
    ) -> None:
        self.config = config
        self.replaced = replaced
        self.facts = facts
        self.now = now

    def _after(self, moment: datetime) -> datetime:
        return add_working_days(
            moment, ANSWER_WORKING_DAYS, self.config.holidays, self.config.utc_offset_hours
        )

    def _group(self, due_at: datetime) -> TaskGroup:
        if due_at < self.now:
            return TaskGroup.OVERDUE
        offset = self.config.utc_offset_hours
        today, day = local_date(self.now, offset), local_date(due_at, offset)
        if day == today:
            return TaskGroup.TODAY
        return TaskGroup.WEEK if day <= today + timedelta(days=WEEK_DAYS) else TaskGroup.LATER

    def _stage_is_close(self, stage: ReviewStage) -> bool:
        left = working_days_between(
            self.now, stage.due_at, self.config.holidays, self.config.utc_offset_hours
        )
        return stage.due_at < self.now or left <= STAGE_WARNING_WORKING_DAYS

    def _end_of(self, day: date) -> datetime:
        zone = fund_zone(self.config.utc_offset_hours)
        return datetime.combine(day, END_OF_DAY, tzinfo=zone)

    def _contact(self, application: Application) -> list[tuple[TaskReason, datetime]]:
        steps = self.facts.steps.get(application.id, [])
        due = steps[0].next_step_due if steps else None
        if due is None:
            return []
        reason = TaskReason(kind=TaskKind.CONTACT, count=len(steps), text=steps[0].next_step)
        return [(reason, self._end_of(due))]

    def _reasons(
        self, application: Application, stages: list[ReviewStage]
    ) -> list[tuple[TaskReason, datetime]]:
        current = stages[-1]
        if application.assigned_analyst_id is None:
            due_at = self._after(stages[0].started_at)
            return [(TaskReason(kind=TaskKind.UNASSIGNED), due_at)]
        if application.status != ApplicationStatus.IN_REVIEW:
            return self._contact(application)
        found: list[tuple[TaskReason, datetime]] = []
        committee = {stage.code for stage in route_of(application) if stage.status == "committee"}
        if any(
            stage.stage_code in committee and stage.outcome == StageOutcome.RETURNED
            for stage in stages
        ):
            found.append((TaskReason(kind=TaskKind.REWORK), current.due_at))
        request = self.facts.requests.get(application.id)
        answered_at = request.responded_at if request else None
        if answered_at and self.facts.last_action(application.id, current) <= answered_at:
            found.append((TaskReason(kind=TaskKind.ANSWER), self._after(answered_at)))
        review = self.facts.reviews.get(application.id)
        if review and review.received:
            reason = TaskReason(kind=TaskKind.DOCUMENTS, count=review.received)
            found.append((reason, current.due_at))
        if self._stage_is_close(current):
            found.append((TaskReason(kind=TaskKind.STAGE), current.due_at))
        return found + self._contact(application)

    def item(self, application: Application, locale: Locale) -> TaskItem | None:
        stages = self.facts.stages.get(application.id)
        if not stages:
            return None
        found = self._reasons(application, stages)
        if not found:
            return None
        due_at = min(due for _, due in found)
        names = {stage.code: str(getattr(stage.names, locale)) for stage in route_of(application)}
        code = stages[-1].stage_code
        legal_name = (application.company_snapshot or {}).get("legal_name")
        return TaskItem(
            application_id=application.id,
            number=application.number,
            title=application.title,
            organization_name=legal_name if isinstance(legal_name, str) else None,
            stage_name=names.get(code, code),
            stage_started_at=stages[-1].started_at,
            due_at=due_at,
            group=self._group(due_at),
            reasons=[reason for reason, _ in found],
            instead_of=self.replaced.get(application.assigned_analyst_id)
            if application.assigned_analyst_id
            else None,
        )


def personal_tasks(session: Session, user: UserRead, locale: Locale) -> TaskList:
    if user.role != UserRole.ANALYST:
        raise AppError("auth.forbidden", 403)
    replaced = replaced_by(session, user.id)
    people = [user.id, *replaced]
    applications = session.scalars(
        select(Application).where(
            or_(
                and_(
                    Application.assigned_analyst_id.in_(people),
                    Application.status.in_(OPEN_STATUSES),
                ),
                and_(
                    Application.assigned_analyst_id.is_(None),
                    Application.status == ApplicationStatus.IN_REVIEW,
                ),
            ),
        )
    ).all()
    if not applications:
        return TaskList(items=[], total=0, urgent=0)
    facts = _Facts(session, people, [application.id for application in applications])
    collector = _Collector(active_profile(session).config, facts, clock.utc_now(), replaced)
    items = [
        item
        for application in applications
        if (item := collector.item(application, locale)) is not None
    ]
    items.sort(key=lambda item: (item.due_at, item.number or ""))
    return TaskList(
        items=items[:LIMIT],
        total=len(items),
        urgent=sum(item.group in URGENT for item in items),
    )

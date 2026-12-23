from datetime import datetime
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import clock
from app.core.errors import AppError
from app.core.workdays import add_working_days, working_days_between
from app.modules.applications.models import (
    Application,
    ApplicationStatus,
    ReviewStage,
    StageOutcome,
)
from app.modules.rules.public import FundProfileConfig, active_profile
from app.modules.rules.schemas import ReviewStageConfig

MIN_RETURN_NOTE_LENGTH = 10


def _invalid(reason: str) -> AppError:
    return AppError("application.stage_invalid", 409, params={"reason": reason})


def route_of(application: Application) -> list[ReviewStageConfig]:
    return [ReviewStageConfig.model_validate(stage) for stage in application.review_route or []]


def stages_of(session: Session, application_id: UUID) -> list[ReviewStage]:
    return list(
        session.scalars(
            select(ReviewStage)
            .where(ReviewStage.application_id == application_id)
            .order_by(ReviewStage.position)
        )
    )


def current_stage(session: Session, application_id: UUID) -> ReviewStage | None:
    return session.scalars(
        select(ReviewStage)
        .where(ReviewStage.application_id == application_id, ReviewStage.finished_at.is_(None))
        .order_by(ReviewStage.position.desc())
    ).first()


def _config(session: Session) -> FundProfileConfig:
    return active_profile(session).config


def _open(
    session: Session,
    application: Application,
    stage: ReviewStageConfig,
    actor_id: UUID | None,
    now: datetime,
) -> ReviewStage:
    config = _config(session)
    existing = stages_of(session, application.id)
    item = ReviewStage(
        application_id=application.id,
        position=len(existing) + 1,
        stage_code=stage.code,
        started_at=now,
        due_at=add_working_days(now, stage.working_days, config.holidays, config.utc_offset_hours),
        paused_working_days=0,
        started_by_id=actor_id,
    )
    session.add(item)
    session.flush()
    return item


def _close(
    stage: ReviewStage,
    outcome: StageOutcome,
    actor_id: UUID | None,
    now: datetime,
    note: str | None,
) -> None:
    stage.finished_at = now
    stage.outcome = outcome
    stage.finished_by_id = actor_id
    stage.note = note
    stage.paused_at = None


def _index_of(route: list[ReviewStageConfig], code: str) -> int:
    for index, stage in enumerate(route):
        if stage.code == code:
            return index
    raise _invalid("unknown_stage")


def _pause(stage: ReviewStage, now: datetime) -> None:
    if stage.paused_at is None:
        stage.paused_at = now


def _resume(session: Session, stage: ReviewStage, now: datetime) -> None:
    if stage.paused_at is None:
        return
    config = _config(session)
    days = working_days_between(stage.paused_at, now, config.holidays, config.utc_offset_hours)
    if days > 0:
        stage.due_at = add_working_days(
            stage.due_at, days, config.holidays, config.utc_offset_hours
        )
        stage.paused_working_days += days
    stage.paused_at = None


def on_transition(
    session: Session,
    application: Application,
    code: str,
    actor_id: UUID | None,
    note: str | None = None,
) -> None:
    now = clock.utc_now()
    if code == "T01":
        application.review_route = [
            stage.model_dump(mode="json") for stage in _config(session).review_route
        ]
        return
    route = route_of(application)
    if not route:
        return
    stage = current_stage(session, application.id)
    if code == "T03" and stage is None:
        _open(session, application, route[0], actor_id, now)
    elif code == "T04" and stage is not None:
        _pause(stage, now)
    elif code == "T05" and stage is not None:
        _resume(session, stage, now)
    elif code == "T06":
        if stage is not None:
            _close(stage, StageOutcome.PASSED, actor_id, now, None)
        committee = next(item for item in route if item.status == "committee")
        _open(session, application, committee, actor_id, now)
    elif code == "T10":
        if stage is not None:
            _close(stage, StageOutcome.RETURNED, actor_id, now, note)
        review = [item for item in route if item.status == "in_review"]
        _open(session, application, review[-1], actor_id, now)
    elif code in {"T07", "T08", "T09"} and stage is not None:
        _close(stage, StageOutcome.CLOSED, actor_id, now, None)


def _review_stage(session: Session, application: Application) -> tuple[ReviewStage, int]:
    if application.status != ApplicationStatus.IN_REVIEW:
        raise _invalid("not_in_review")
    stage = current_stage(session, application.id)
    if stage is None:
        raise _invalid("no_open_stage")
    route = route_of(application)
    index = _index_of(route, stage.stage_code)
    if route[index].status != "in_review":
        raise _invalid("not_a_review_stage")
    return stage, index


def review_stages_passed(session: Session, application: Application) -> bool:
    route = route_of(application)
    if not route:
        return True
    stage = current_stage(session, application.id)
    if stage is None:
        return False
    review_codes = [item.code for item in route if item.status == "in_review"]
    return bool(review_codes) and stage.stage_code == review_codes[-1]


def advance_stage(
    session: Session, application: Application, actor_id: UUID, note: str | None = None
) -> ReviewStage:
    stage, index = _review_stage(session, application)
    route = route_of(application)
    following = route[index + 1]
    if following.status != "in_review":
        raise _invalid("last_review_stage")
    now = clock.utc_now()
    _close(stage, StageOutcome.PASSED, actor_id, now, note)
    opened = _open(session, application, following, actor_id, now)
    application.version += 1
    return opened


def return_stage(
    session: Session, application: Application, actor_id: UUID, note: str
) -> ReviewStage:
    if len(note.strip()) < MIN_RETURN_NOTE_LENGTH:
        raise _invalid("note_too_short")
    stage, index = _review_stage(session, application)
    if index == 0:
        raise _invalid("first_stage")
    now = clock.utc_now()
    _close(stage, StageOutcome.RETURNED, actor_id, now, note.strip())
    opened = _open(session, application, route_of(application)[index - 1], actor_id, now)
    application.version += 1
    return opened

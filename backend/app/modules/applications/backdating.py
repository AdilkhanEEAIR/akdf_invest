from datetime import timedelta
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import clock
from app.core.workdays import add_working_days
from app.modules.applications.models import (
    Application,
    ApplicationStatusHistory,
    Meeting,
    MeetingItem,
    MeetingStatus,
    ReviewStage,
    VotingRound,
)
from app.modules.rules.public import active_profile

WEIGHTS = {"screening": 5, "concept": 14, "appraisal": 15, "committee": 5}


def spread_stages(session: Session, application_id: UUID) -> None:
    application = session.get_one(Application, application_id)
    stages = list(
        session.scalars(
            select(ReviewStage)
            .where(ReviewStage.application_id == application_id)
            .order_by(ReviewStage.position)
        )
    )
    finished = [stage for stage in stages if stage.finished_at is not None]
    if not finished or application.submitted_at is None:
        return
    config = active_profile(session).config
    norms = {stage.code: stage.working_days for stage in config.review_route}
    whole = clock.utc_now() - application.submitted_at
    total = sum(WEIGHTS.get(stage.stage_code, norms.get(stage.stage_code, 1)) for stage in finished)
    passed = 0
    for stage in finished:
        stage.started_at = application.submitted_at + whole * passed / total
        passed += WEIGHTS.get(stage.stage_code, norms.get(stage.stage_code, 1))
        stage.finished_at = application.submitted_at + whole * passed / total
        stage.due_at = add_working_days(
            stage.started_at,
            norms.get(stage.stage_code, 1),
            config.holidays,
            config.utc_offset_hours,
        )
    _follow(session, application, stages)
    session.commit()


def _follow(session: Session, application: Application, stages: list[ReviewStage]) -> None:
    submitted_at = application.submitted_at
    committee = next((stage for stage in stages if stage.stage_code == "committee"), None)
    history = session.scalars(
        select(ApplicationStatusHistory).where(
            ApplicationStatusHistory.application_id == application.id
        )
    )
    for entry in history:
        if submitted_at is not None and entry.transition_code in {"T01", "T02", "T03"}:
            entry.created_at = submitted_at + timedelta(minutes=entry.position)
        elif committee is not None and entry.transition_code == "T06":
            entry.created_at = committee.started_at
    rounds = session.scalars(
        select(VotingRound).where(VotingRound.application_id == application.id)
    )
    for item in rounds:
        if committee is not None:
            item.opened_at = committee.started_at


def record_held_meeting(
    session: Session, analyst_id: UUID, application_ids: list[UUID], place: str
) -> None:
    meeting = Meeting(
        number=(session.scalar(select(func.max(Meeting.number))) or 0) + 1,
        held_at=clock.utc_now().replace(minute=0, second=0, microsecond=0) - timedelta(hours=1),
        place=place,
        status=MeetingStatus.HELD,
        created_by_id=analyst_id,
    )
    session.add(meeting)
    session.flush()
    for position, application_id in enumerate(application_ids, start=1):
        application = session.get_one(Application, application_id)
        session.add(
            MeetingItem(
                meeting_id=meeting.id,
                application_id=application_id,
                position=position,
                speaker_id=application.assigned_analyst_id,
                round_position=session.scalar(
                    select(func.max(VotingRound.position)).where(
                        VotingRound.application_id == application_id
                    )
                ),
            )
        )
    session.commit()

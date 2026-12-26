from collections.abc import Iterable
from datetime import datetime
from uuid import UUID

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, field_validator
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.core import clock
from app.core.errors import AppError, ErrorDetail
from app.core.workdays import local_date
from app.modules.applications.models import (
    Application,
    ApplicationStatus,
    Meeting,
    MeetingItem,
    MeetingStatus,
    Vote,
    VotingRound,
)
from app.modules.applications.service import audit_actor
from app.modules.applications.voting import RoundResult, VoteChoice
from app.modules.audit.public import AuditEvent, record
from app.modules.rules.public import active_profile
from app.modules.users.public import (
    NotificationType,
    UserRead,
    UserRole,
    full_names,
    notify,
    staff_ids,
)

READERS = frozenset({UserRole.ANALYST, UserRole.BOARD, UserRole.ADMIN})
MAX_ITEMS = 20


class AgendaItem(BaseModel):
    model_config = ConfigDict(extra="forbid")

    application_id: UUID
    speaker_id: UUID | None = None


class MeetingWrite(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    held_at: AwareDatetime
    place: str = Field(min_length=1, max_length=200)
    items: list[AgendaItem] = Field(min_length=1, max_length=MAX_ITEMS)

    @field_validator("items")
    @classmethod
    def _once(cls, items: list[AgendaItem]) -> list[AgendaItem]:
        if len({item.application_id for item in items}) != len(items):
            msg = "an application is listed twice"
            raise ValueError(msg)
        return items


class VoteCount(BaseModel):
    in_favour: int
    against: int
    abstained: int
    recused: int
    silent: int


class MeetingItemRead(BaseModel):
    application_id: UUID
    number: str | None
    title: str | None
    organization_name: str | None
    requested_amount: int | None
    status: ApplicationStatus
    speaker_id: UUID | None
    speaker_name: str | None
    round_position: int | None
    result: RoundResult | None
    votes: VoteCount | None


class MeetingRead(BaseModel):
    id: UUID
    number: int
    held_at: datetime
    place: str
    status: MeetingStatus
    can_hold: bool
    items: list[MeetingItemRead]


class MeetingList(BaseModel):
    items: list[MeetingRead]


class Candidate(BaseModel):
    id: UUID
    number: str | None
    title: str | None
    organization_name: str | None
    requested_amount: int | None
    analyst_id: UUID | None


class Speaker(BaseModel):
    id: UUID
    full_name: str


class Candidates(BaseModel):
    applications: list[Candidate]
    speakers: list[Speaker]


def _require(user: UserRead, roles: Iterable[UserRole]) -> None:
    if user.role not in roles:
        raise AppError("auth.forbidden", 403)


def _invalid(field: str, code: str) -> AppError:
    return AppError(
        "validation.failed", 422, details=[ErrorDetail(field=field, code=code, message=code)]
    )


def company_name(application: Application) -> str | None:
    value = (application.company_snapshot or {}).get("legal_name")
    return value if isinstance(value, str) else None


def _day_reached(session: Session, meeting: Meeting) -> bool:
    offset = active_profile(session).config.utc_offset_hours
    return local_date(meeting.held_at, offset) <= local_date(clock.utc_now(), offset)


def _items(session: Session, meeting_id: UUID) -> list[MeetingItem]:
    return list(
        session.scalars(
            select(MeetingItem)
            .where(MeetingItem.meeting_id == meeting_id)
            .order_by(MeetingItem.position)
        )
    )


def _count(session: Session, held: VotingRound) -> VoteCount:
    choices = list(session.scalars(select(Vote.choice).where(Vote.round_id == held.id)))
    return VoteCount(
        in_favour=choices.count(VoteChoice.FOR),
        against=choices.count(VoteChoice.AGAINST),
        abstained=choices.count(VoteChoice.ABSTAIN),
        recused=choices.count(VoteChoice.RECUSED),
        silent=len(held.members) - len(choices),
    )


def _round(session: Session, item: MeetingItem) -> VotingRound | None:
    if item.round_position is None:
        return None
    return session.scalars(
        select(VotingRound).where(
            VotingRound.application_id == item.application_id,
            VotingRound.position == item.round_position,
        )
    ).first()


def _item_reads(session: Session, items: list[MeetingItem]) -> list[MeetingItemRead]:
    found = {
        row.id: row
        for row in session.scalars(
            select(Application).where(Application.id.in_({item.application_id for item in items}))
        )
    }
    speakers = full_names(session, {item.speaker_id for item in items if item.speaker_id})
    result = []
    for item in items:
        application = found[item.application_id]
        held = _round(session, item)
        closed = held if held is not None and held.result else None
        result.append(
            MeetingItemRead(
                application_id=application.id,
                number=application.number,
                title=application.title,
                organization_name=company_name(application),
                requested_amount=application.requested_amount,
                status=ApplicationStatus(application.status),
                speaker_id=item.speaker_id,
                speaker_name=speakers.get(item.speaker_id) if item.speaker_id else None,
                round_position=item.round_position,
                result=RoundResult(closed.result) if closed and closed.result else None,
                votes=_count(session, closed) if closed else None,
            )
        )
    return result


def _read(session: Session, meeting: Meeting) -> MeetingRead:
    return MeetingRead(
        id=meeting.id,
        number=meeting.number,
        held_at=meeting.held_at,
        place=meeting.place,
        status=MeetingStatus(meeting.status),
        can_hold=meeting.status == MeetingStatus.PLANNED and _day_reached(session, meeting),
        items=_item_reads(session, _items(session, meeting.id)),
    )


def _get(session: Session, meeting_id: UUID) -> Meeting:
    meeting = session.get(Meeting, meeting_id)
    if meeting is None:
        raise AppError("resource.not_found", 404)
    return meeting


def list_meetings(session: Session, user: UserRead) -> list[MeetingRead]:
    _require(user, READERS)
    meetings = list(session.scalars(select(Meeting).order_by(Meeting.held_at)))
    planned = [item for item in meetings if item.status == MeetingStatus.PLANNED]
    past = [item for item in reversed(meetings) if item.status != MeetingStatus.PLANNED]
    return [_read(session, item) for item in planned + past]


def get_meeting(session: Session, user: UserRead, meeting_id: UUID) -> MeetingRead:
    _require(user, READERS)
    return _read(session, _get(session, meeting_id))


def _busy(session: Session, meeting_id: UUID | None) -> set[UUID]:
    query = (
        select(MeetingItem.application_id)
        .join(Meeting, Meeting.id == MeetingItem.meeting_id)
        .where(Meeting.status == MeetingStatus.PLANNED)
    )
    if meeting_id is not None:
        query = query.where(Meeting.id != meeting_id)
    return set(session.scalars(query))


def candidates(session: Session, user: UserRead, meeting_id: UUID | None) -> Candidates:
    _require(user, {UserRole.ANALYST})
    busy = _busy(session, meeting_id)
    rows = [
        row
        for row in session.scalars(
            select(Application)
            .where(Application.status == ApplicationStatus.COMMITTEE)
            .order_by(Application.decision_due_at)
        )
        if row.id not in busy
    ]
    speakers = full_names(session, staff_ids(session, UserRole.ANALYST))
    return Candidates(
        applications=[
            Candidate(
                id=row.id,
                number=row.number,
                title=row.title,
                organization_name=company_name(row),
                requested_amount=row.requested_amount,
                analyst_id=row.assigned_analyst_id,
            )
            for row in rows
        ],
        speakers=sorted(
            (Speaker(id=key, full_name=name) for key, name in speakers.items()),
            key=lambda speaker: speaker.full_name,
        ),
    )


def _put_items(session: Session, meeting: Meeting, items: list[AgendaItem]) -> None:
    before = {item.application_id for item in _items(session, meeting.id)}
    busy = _busy(session, meeting.id)
    analysts = set(staff_ids(session, UserRole.ANALYST))
    session.execute(delete(MeetingItem).where(MeetingItem.meeting_id == meeting.id))
    for position, item in enumerate(items, start=1):
        application = session.get(Application, item.application_id)
        field = f"items.{position - 1}"
        if application is None or (
            application.status != ApplicationStatus.COMMITTEE and application.id not in before
        ):
            raise _invalid(f"{field}.application_id", "not_on_committee")
        if application.id in busy:
            raise AppError("meeting.application_busy", 409)
        if item.speaker_id is not None and item.speaker_id not in analysts:
            raise _invalid(f"{field}.speaker_id", "not_found")
        session.add(
            MeetingItem(
                meeting_id=meeting.id,
                application_id=application.id,
                position=position,
                speaker_id=item.speaker_id or application.assigned_analyst_id,
            )
        )
    session.flush()


def _log(session: Session, user: UserRead, action: str, meeting: Meeting) -> None:
    record(
        session,
        audit_actor(user),
        AuditEvent(action, "meeting", meeting.id, {"number": meeting.number}),
    )


def _tell_board(session: Session, meeting: Meeting, kind: NotificationType) -> None:
    params = {
        "number": str(meeting.number),
        "held_at": meeting.held_at.isoformat(),
        "meeting_id": str(meeting.id),
    }
    notify(session, staff_ids(session, UserRole.BOARD), kind, None, params)


def _not_past(session: Session, moment: datetime) -> None:
    offset = active_profile(session).config.utc_offset_hours
    if local_date(moment, offset) < local_date(clock.utc_now(), offset):
        raise _invalid("held_at", "in_past")


def plan_meeting(session: Session, user: UserRead, data: MeetingWrite) -> MeetingRead:
    _require(user, {UserRole.ANALYST})
    _not_past(session, data.held_at)
    last = session.scalar(select(func.max(Meeting.number))) or 0
    meeting = Meeting(
        number=last + 1,
        held_at=data.held_at,
        place=data.place,
        status=MeetingStatus.PLANNED,
        created_by_id=user.id,
    )
    session.add(meeting)
    session.flush()
    _put_items(session, meeting, data.items)
    _tell_board(session, meeting, NotificationType.MEETING_PLANNED)
    _log(session, user, "meeting.planned", meeting)
    session.commit()
    return _read(session, meeting)


def _planned(session: Session, user: UserRead, meeting_id: UUID) -> Meeting:
    _require(user, {UserRole.ANALYST})
    meeting = _get(session, meeting_id)
    if meeting.status != MeetingStatus.PLANNED:
        raise AppError("meeting.not_planned", 409)
    return meeting


def change_meeting(
    session: Session, user: UserRead, meeting_id: UUID, data: MeetingWrite
) -> MeetingRead:
    meeting = _planned(session, user, meeting_id)
    if data.held_at != meeting.held_at:
        _not_past(session, data.held_at)
    meeting.held_at = data.held_at
    meeting.place = data.place
    _put_items(session, meeting, data.items)
    _log(session, user, "meeting.changed", meeting)
    session.commit()
    return _read(session, meeting)


def hold_meeting(session: Session, user: UserRead, meeting_id: UUID) -> MeetingRead:
    meeting = _planned(session, user, meeting_id)
    if not _day_reached(session, meeting):
        raise AppError("meeting.too_early", 409)
    for item in _items(session, meeting.id):
        item.round_position = session.scalar(
            select(func.max(VotingRound.position)).where(
                VotingRound.application_id == item.application_id
            )
        )
    meeting.status = MeetingStatus.HELD
    _log(session, user, "meeting.held", meeting)
    session.commit()
    return _read(session, meeting)


def cancel_meeting(session: Session, user: UserRead, meeting_id: UUID) -> MeetingRead:
    meeting = _planned(session, user, meeting_id)
    meeting.status = MeetingStatus.CANCELLED
    _tell_board(session, meeting, NotificationType.MEETING_CANCELLED)
    _log(session, user, "meeting.cancelled", meeting)
    session.commit()
    return _read(session, meeting)

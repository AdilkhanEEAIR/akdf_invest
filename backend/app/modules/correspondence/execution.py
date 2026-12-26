from collections import Counter, defaultdict
from datetime import date
from uuid import UUID

from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.core.workdays import local_date
from app.modules.assignments.public import Assignment, AssignmentStatus, is_late
from app.modules.correspondence.models import Letter, LetterDirection, LetterStatus
from app.modules.correspondence.reading import READERS, today
from app.modules.correspondence.register import invalid
from app.modules.correspondence.resolutions import has_late_work, work_of
from app.modules.rules.public import active_profile
from app.modules.users.public import UserRead, full_names


class PersonExecution(BaseModel):
    name: str
    total: int
    on_time: int
    late: int
    overdue: int


class ExecutionReport(BaseModel):
    date_from: date
    date_to: date
    received: int
    unresolved: int
    in_work: int
    filed: int
    done_on_time: int
    done_late: int
    overdue: int
    sent: int
    people: list[PersonExecution]


def _in_time(row: Assignment, offset: int) -> bool:
    return row.done_at is not None and local_date(row.done_at, offset) <= row.due_on


def _outcome(row: Assignment, day: date, offset: int) -> str:
    if row.status == AssignmentStatus.ACCEPTED:
        return "on_time" if _in_time(row, offset) else "late"
    return "overdue" if is_late(row, day) else "going"


def _people(session: Session, work: list[Assignment], day: date) -> list[PersonExecution]:
    offset = active_profile(session).config.utc_offset_hours
    found = defaultdict[UUID, Counter[str]](Counter)
    for row in work:
        if row.status != AssignmentStatus.CANCELLED:
            found[row.assignee_id][_outcome(row, day, offset)] += 1
    names = full_names(session, {row.assignee_id for row in work})
    people = [
        PersonExecution(
            name=name,
            total=found[person].total(),
            on_time=found[person]["on_time"],
            late=found[person]["late"],
            overdue=found[person]["overdue"],
        )
        for person, name in names.items()
        if person in found
    ]
    return sorted(people, key=lambda person: (-person.overdue, person.name))


def execution_report(
    session: Session, user: UserRead, date_from: date | None, date_to: date | None
) -> ExecutionReport:
    if user.role not in READERS:
        raise AppError("auth.forbidden", 403)
    day = today(session)
    last = date_to or day
    first = date_from or last.replace(month=1, day=1)
    if first > last:
        raise invalid("date_to", "before_start")
    letters = session.scalars(
        select(Letter).where(
            Letter.direction == LetterDirection.INCOMING,
            Letter.registered_on.between(first, last),
        )
    ).all()
    work = work_of(session, [letter.id for letter in letters])
    offset = active_profile(session).config.utc_offset_hours
    states = Counter(letter.status for letter in letters)
    on_time = sum(
        1
        for letter in letters
        if letter.status == LetterStatus.DONE
        and all(
            _in_time(row, offset)
            for row in work[letter.id]
            if row.status == AssignmentStatus.ACCEPTED
        )
    )
    sent = select(func.count(Letter.id)).where(
        Letter.status == LetterStatus.SENT, Letter.registered_on.between(first, last)
    )
    overdue = select(func.count(Letter.id)).where(has_late_work(day))
    return ExecutionReport(
        date_from=first,
        date_to=last,
        received=len(letters),
        unresolved=states[LetterStatus.REGISTERED],
        in_work=states[LetterStatus.IN_WORK],
        filed=states[LetterStatus.FILED],
        done_on_time=on_time,
        done_late=states[LetterStatus.DONE] - on_time,
        overdue=session.scalar(overdue) or 0,
        sent=session.scalar(sent) or 0,
        people=_people(session, [row for rows in work.values() for row in rows], day),
    )

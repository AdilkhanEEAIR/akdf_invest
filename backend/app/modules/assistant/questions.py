import secrets
from collections.abc import Iterable
from datetime import datetime, timedelta
from typing import Any, cast
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import CursorResult, delete, func, select, update
from sqlalchemy.orm import Session

from app.core import clock
from app.core.errors import AppError
from app.core.jobs.public import Job, JobRegistry
from app.core.pagination import Page, PageParams
from app.core.security import hash_opaque_token
from app.modules.assistant.models import QuestionStatus, SupportQuestion
from app.modules.audit.public import AuditActor, AuditEvent, record
from app.modules.organizations.public import get_organization
from app.modules.users.public import (
    NotificationType,
    UserLocale,
    UserRead,
    full_names,
    get_user,
    notify,
)

CODE_BYTES = 32
KEEP_FOR = timedelta(days=90)
MY_QUESTIONS_LIMIT = 100
CLEANUP = "support.cleanup"


class QuestionWrite(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    question: str = Field(min_length=10, max_length=1000)
    locale: UserLocale


class AnswerWrite(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    answer: str = Field(min_length=3, max_length=2000)


class QuestionCode(BaseModel):
    model_config = ConfigDict(extra="forbid")

    code: str = Field(min_length=1, max_length=100)


class AskedQuestion(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    question: str
    status: QuestionStatus
    answer: str | None
    created_at: datetime
    handled_at: datetime | None


class OwnQuestion(AskedQuestion):
    id: UUID


class OwnQuestions(BaseModel):
    items: list[OwnQuestion]


class StaffQuestion(OwnQuestion):
    locale: UserLocale
    asked_by: str | None
    organization: str | None
    handled_by: str | None


class StaffQuestions(Page[StaffQuestion]):
    new_total: int


def ask_as_guest(session: Session, data: QuestionWrite) -> QuestionCode:
    code = secrets.token_urlsafe(CODE_BYTES)
    session.add(
        SupportQuestion(
            question=data.question, locale=data.locale, code_hash=hash_opaque_token(code)
        )
    )
    session.commit()
    return QuestionCode(code=code)


def read_by_code(session: Session, code: str) -> AskedQuestion:
    question = session.scalars(
        select(SupportQuestion).where(SupportQuestion.code_hash == hash_opaque_token(code))
    ).one_or_none()
    if question is None:
        raise AppError("resource.not_found", 404)
    return AskedQuestion.model_validate(question)


def ask_as_user(session: Session, user: UserRead, data: QuestionWrite) -> OwnQuestion:
    question = SupportQuestion(question=data.question, locale=data.locale, user_id=user.id)
    session.add(question)
    session.commit()
    return OwnQuestion.model_validate(question)


def own_questions(session: Session, user: UserRead) -> OwnQuestions:
    rows = session.scalars(
        select(SupportQuestion)
        .where(SupportQuestion.user_id == user.id)
        .order_by(SupportQuestion.created_at.desc())
        .limit(MY_QUESTIONS_LIMIT)
    )
    return OwnQuestions(items=[OwnQuestion.model_validate(row) for row in rows])


def _organizations(session: Session, user_ids: Iterable[UUID]) -> dict[UUID, str]:
    names = {}
    for user_id in set(user_ids):
        user = get_user(session, user_id)
        organization = (
            get_organization(session, user.organization_id)
            if user and user.organization_id
            else None
        )
        if organization is not None:
            names[user_id] = organization.legal_name
    return names


def _staff_view(session: Session, rows: list[SupportQuestion]) -> list[StaffQuestion]:
    asked = [row.user_id for row in rows if row.user_id]
    names = full_names(session, asked + [row.handled_by_id for row in rows if row.handled_by_id])
    organizations = _organizations(session, asked)
    return [
        StaffQuestion(
            **OwnQuestion.model_validate(row).model_dump(),
            locale=UserLocale(row.locale),
            asked_by=names.get(row.user_id) if row.user_id else None,
            organization=organizations.get(row.user_id) if row.user_id else None,
            handled_by=names.get(row.handled_by_id) if row.handled_by_id else None,
        )
        for row in rows
    ]


def list_questions(session: Session, params: PageParams, *, handled: bool) -> StaffQuestions:
    is_new = SupportQuestion.status == QuestionStatus.NEW
    order = SupportQuestion.handled_at.desc() if handled else SupportQuestion.created_at
    rows = session.scalars(
        select(SupportQuestion)
        .where(~is_new if handled else is_new)
        .order_by(order, SupportQuestion.id)
        .offset(params.offset)
        .limit(params.page_size)
    ).all()
    count = select(func.count()).select_from(SupportQuestion)
    new_total = session.scalar(count.where(is_new)) or 0
    total = (session.scalar(count.where(~is_new)) or 0) if handled else new_total
    return StaffQuestions(
        items=_staff_view(session, list(rows)),
        page=params.page,
        page_size=params.page_size,
        total=total,
        new_total=new_total,
    )


def _finish(
    session: Session, user: UserRead, question_id: UUID, answer: str | None
) -> StaffQuestion:
    status = QuestionStatus.CLOSED if answer is None else QuestionStatus.ANSWERED
    changed = cast(
        "CursorResult[Any]",
        session.execute(
            update(SupportQuestion)
            .where(SupportQuestion.id == question_id, SupportQuestion.status == QuestionStatus.NEW)
            .values(status=status, answer=answer, handled_by_id=user.id, handled_at=clock.utc_now())
        ),
    )
    question = session.get(SupportQuestion, question_id)
    if question is None:
        raise AppError("resource.not_found", 404)
    if changed.rowcount == 0:
        raise AppError("resource.conflict", 409)
    if status == QuestionStatus.ANSWERED:
        notify(session, [question.user_id], NotificationType.QUESTION_ANSWERED, None)
    record(
        session,
        AuditActor(role=user.role, user_id=user.id),
        AuditEvent(f"question.{status}", "support_question", question_id),
    )
    session.commit()
    return _staff_view(session, [question])[0]


def answer_question(
    session: Session, user: UserRead, question_id: UUID, data: AnswerWrite
) -> StaffQuestion:
    return _finish(session, user, question_id, data.answer)


def close_question(session: Session, user: UserRead, question_id: UUID) -> StaffQuestion:
    return _finish(session, user, question_id, None)


def delete_old_questions(session: Session, now: datetime) -> dict[str, Any]:
    last_event = func.coalesce(SupportQuestion.handled_at, SupportQuestion.created_at)
    deleted = cast(
        "CursorResult[Any]",
        session.execute(delete(SupportQuestion).where(last_event < now - KEEP_FOR)),
    )
    session.commit()
    return {"deleted": deleted.rowcount}


def register_jobs(registry: JobRegistry) -> None:
    def cleanup(session: Session, _job: Job) -> dict[str, Any]:
        return delete_old_questions(session, clock.utc_now())

    registry.register(CLEANUP, cleanup)

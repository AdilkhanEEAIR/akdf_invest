from collections.abc import Sequence
from datetime import datetime, timedelta
from typing import Any, cast
from uuid import UUID

from pydantic import BaseModel, ConfigDict
from sqlalchemy import ColumnElement, CursorResult, delete, func, or_, select, update
from sqlalchemy.orm import Session

from app.core import clock
from app.core.errors import AppError
from app.core.i18n.translator import Locale
from app.core.jobs.public import Job, JobRegistry
from app.core.pagination import Page, PageParams
from app.core.privacy import hide_personal
from app.modules.assistant.models import AssistantDialog, Outcome, Rating

KEEP_FOR = timedelta(days=30)
CLEANUP = "dialog.cleanup"


class RatingWrite(BaseModel):
    model_config = ConfigDict(extra="forbid")

    rating: Rating


class OpenQuestion(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    question: str
    locale: Locale
    outcome: Outcome
    rating: Rating | None
    created_at: datetime


def log_dialog(
    session: Session,
    question: str,
    locale: Locale,
    outcome: Outcome,
    article_ids: Sequence[UUID] = (),
) -> UUID:
    dialog = AssistantDialog(
        question=hide_personal(question),
        locale=locale,
        outcome=outcome,
        article_ids=[str(article_id) for article_id in article_ids],
    )
    session.add(dialog)
    session.commit()
    return dialog.id


def rate_dialog(session: Session, dialog_id: UUID, rating: Rating) -> None:
    changed = session.scalar(
        update(AssistantDialog)
        .where(AssistantDialog.id == dialog_id)
        .values(rating=rating)
        .returning(AssistantDialog.id)
    )
    if changed is None:
        raise AppError("resource.not_found", 404)
    session.commit()


def _is_open() -> ColumnElement[bool]:
    unhelpful = or_(
        AssistantDialog.outcome == Outcome.NO_ANSWER, AssistantDialog.rating == Rating.DOWN
    )
    return AssistantDialog.handled_at.is_(None) & unhelpful


def open_questions(session: Session, params: PageParams) -> Page[OpenQuestion]:
    rows = session.scalars(
        select(AssistantDialog)
        .where(_is_open())
        .order_by(AssistantDialog.created_at.desc(), AssistantDialog.id)
        .offset(params.offset)
        .limit(params.page_size)
    )
    total = session.scalar(select(func.count()).select_from(AssistantDialog).where(_is_open()))
    return Page(
        items=[OpenQuestion.model_validate(row) for row in rows],
        page=params.page,
        page_size=params.page_size,
        total=total or 0,
    )


def mark_handled(session: Session, dialog_id: UUID) -> None:
    dialog = session.get(AssistantDialog, dialog_id)
    if dialog is None:
        raise AppError("resource.not_found", 404)
    dialog.handled_at = dialog.handled_at or clock.utc_now()
    session.commit()


def delete_old_dialogs(session: Session, now: datetime) -> dict[str, Any]:
    deleted = cast(
        "CursorResult[Any]",
        session.execute(delete(AssistantDialog).where(AssistantDialog.created_at < now - KEEP_FOR)),
    )
    session.commit()
    return {"deleted": deleted.rowcount}


def register_dialog_jobs(registry: JobRegistry) -> None:
    def cleanup(session: Session, _job: Job) -> dict[str, Any]:
        return delete_old_dialogs(session, clock.utc_now())

    registry.register(CLEANUP, cleanup)

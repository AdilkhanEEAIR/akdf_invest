from calendar import monthrange
from dataclasses import dataclass
from datetime import date, datetime
from typing import Annotated
from urllib.parse import urlsplit
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StringConstraints
from sqlalchemy import delete, select, update
from sqlalchemy.orm import Session

from app.core import clock
from app.core.errors import AppError, ErrorDetail
from app.core.i18n.translator import Locale
from app.core.workdays import local_date
from app.modules.assistant.models import ArticleStatus, KnowledgeArticle
from app.modules.assistant.search import find
from app.modules.audit.public import AuditActor, AuditEvent, record
from app.modules.rules.public import active_profile
from app.modules.users.public import UserRead, full_names

LANGUAGES: tuple[Locale, ...] = ("ru", "ky", "en")
REVIEW_MONTHS = 6
MAX_FOUND = 3

Question = Annotated[str, StringConstraints(max_length=300)]
Answer = Annotated[str, StringConstraints(max_length=2000)]


class ArticleText(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    question: Question = ""
    answer: Answer = ""


class ArticleTexts(BaseModel):
    model_config = ConfigDict(extra="forbid")

    ru: ArticleText = ArticleText()
    ky: ArticleText = ArticleText()
    en: ArticleText = ArticleText()


class ArticleWrite(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    texts: ArticleTexts
    source_title: str = Field(default="", max_length=200)
    source_url: str = Field(default="", max_length=500)
    checked_on: date | None = None
    review_due_on: date | None = None
    status: ArticleStatus = ArticleStatus.DRAFT


class ArticleChange(ArticleWrite):
    version: int


class ArticleRead(BaseModel):
    id: UUID
    texts: ArticleTexts
    source_title: str
    source_url: str
    checked_on: date | None
    review_due_on: date | None
    status: ArticleStatus
    is_overdue: bool
    version: int
    updated_at: datetime
    updated_by: str | None


class Articles(BaseModel):
    items: list[ArticleRead]


class ArticleSource(BaseModel):
    title: str
    url: str
    checked_on: date


@dataclass(frozen=True, slots=True)
class FoundArticle:
    id: UUID
    question: str
    answer: str
    source: ArticleSource


def _today(session: Session) -> date:
    return local_date(clock.utc_now(), active_profile(session).config.utc_offset_hours)


def _half_a_year_after(day: date) -> date:
    years, month = divmod(day.month - 1 + REVIEW_MONTHS, 12)
    year, month = day.year + years, month + 1
    return date(year, month, min(day.day, monthrange(year, month)[1]))


def _is_link(url: str) -> bool:
    if any(char.isspace() for char in url):
        return False
    try:
        parts = urlsplit(url)
    except ValueError:
        return False
    return parts.scheme == "https" and bool(parts.hostname) and "@" not in parts.netloc


def _problems(data: ArticleWrite, review_due_on: date | None, today: date) -> dict[str, str]:
    problems = {}
    if data.status == ArticleStatus.PUBLISHED:
        for language in LANGUAGES:
            text: ArticleText = getattr(data.texts, language)
            if not text.question:
                problems[f"texts.{language}.question"] = "required"
            if not text.answer:
                problems[f"texts.{language}.answer"] = "required"
        for name in ("source_title", "source_url", "checked_on"):
            if not getattr(data, name):
                problems[name] = "required"
    if data.source_url and not _is_link(data.source_url):
        problems["source_url"] = "invalid"
    if data.checked_on and data.checked_on > today:
        problems["checked_on"] = "in_future"
    if data.checked_on and review_due_on and review_due_on <= data.checked_on:
        problems["review_due_on"] = "before_check"
    return problems


def _values(session: Session, user: UserRead, data: ArticleWrite) -> dict[str, object]:
    review_due_on = data.review_due_on
    if review_due_on is None and data.checked_on is not None:
        review_due_on = _half_a_year_after(data.checked_on)
    problems = _problems(data, review_due_on, _today(session))
    if problems:
        details = [
            ErrorDetail(field=key, code=code, message=code) for key, code in problems.items()
        ]
        raise AppError("validation.failed", 422, details=details)
    return {
        "texts": data.texts.model_dump(),
        "source_title": data.source_title,
        "source_url": data.source_url,
        "checked_on": data.checked_on,
        "review_due_on": review_due_on,
        "status": data.status,
        "updated_by_id": user.id,
    }


def _views(session: Session, rows: list[KnowledgeArticle]) -> list[ArticleRead]:
    today = _today(session)
    names = full_names(session, [row.updated_by_id for row in rows])
    return [
        ArticleRead(
            id=row.id,
            texts=ArticleTexts.model_validate(row.texts),
            source_title=row.source_title,
            source_url=row.source_url,
            checked_on=row.checked_on,
            review_due_on=row.review_due_on,
            status=ArticleStatus(row.status),
            is_overdue=row.status == ArticleStatus.PUBLISHED
            and row.review_due_on is not None
            and row.review_due_on <= today,
            version=row.version,
            updated_at=row.updated_at,
            updated_by=names.get(row.updated_by_id),
        )
        for row in rows
    ]


def _record(session: Session, user: UserRead, action: str, article_id: UUID) -> None:
    record(
        session,
        AuditActor(role=user.role, user_id=user.id),
        AuditEvent(f"knowledge.{action}", "knowledge_article", article_id),
    )


def list_articles(session: Session) -> Articles:
    rows = session.scalars(
        select(KnowledgeArticle).order_by(KnowledgeArticle.updated_at.desc(), KnowledgeArticle.id)
    )
    views = _views(session, list(rows))
    return Articles(
        items=sorted(
            views, key=lambda item: (not item.is_overdue, item.status == ArticleStatus.PUBLISHED)
        )
    )


def create_article(session: Session, user: UserRead, data: ArticleWrite) -> ArticleRead:
    article = KnowledgeArticle(**_values(session, user, data), version=1)
    session.add(article)
    session.flush()
    _record(session, user, "created", article.id)
    if data.status == ArticleStatus.PUBLISHED:
        _record(session, user, "published", article.id)
    session.commit()
    return _views(session, [article])[0]


def change_article(
    session: Session, user: UserRead, article_id: UUID, data: ArticleChange
) -> ArticleRead:
    article = session.get(KnowledgeArticle, article_id)
    if article is None:
        raise AppError("resource.not_found", 404)
    before = article.status
    values = _values(session, user, data)
    changed = session.scalar(
        update(KnowledgeArticle)
        .where(KnowledgeArticle.id == article_id, KnowledgeArticle.version == data.version)
        .values(**values, version=data.version + 1, updated_at=clock.utc_now())
        .returning(KnowledgeArticle.id)
    )
    if changed is None:
        raise AppError("resource.conflict", 409)
    actions = {ArticleStatus.PUBLISHED: "published", ArticleStatus.DRAFT: "unpublished"}
    _record(session, user, "updated" if before == data.status else actions[data.status], article_id)
    session.commit()
    session.refresh(article)
    return _views(session, [article])[0]


def delete_article(session: Session, user: UserRead, article_id: UUID) -> None:
    deleted = session.scalar(
        delete(KnowledgeArticle)
        .where(KnowledgeArticle.id == article_id, KnowledgeArticle.status == ArticleStatus.DRAFT)
        .returning(KnowledgeArticle.id)
    )
    if deleted is None:
        exists = session.get(KnowledgeArticle, article_id) is not None
        raise AppError(*(("resource.conflict", 409) if exists else ("resource.not_found", 404)))
    _record(session, user, "deleted", article_id)
    session.commit()


def find_articles(session: Session, question: str, language: Locale) -> list[FoundArticle]:
    rows = session.scalars(
        select(KnowledgeArticle)
        .where(KnowledgeArticle.status == ArticleStatus.PUBLISHED)
        .order_by(KnowledgeArticle.created_at, KnowledgeArticle.id)
    )
    articles = {}
    for row in rows:
        if row.checked_on is None:
            continue
        text: ArticleText = getattr(ArticleTexts.model_validate(row.texts), language)
        source = ArticleSource(
            title=row.source_title, url=row.source_url, checked_on=row.checked_on
        )
        articles[row.id] = FoundArticle(row.id, text.question, text.answer, source)
    documents = {key: (item.question, item.answer) for key, item in articles.items()}
    return [articles[key] for key in find(question, documents, MAX_FOUND)]

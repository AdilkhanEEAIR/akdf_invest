import re
from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.core.privacy import hide_personal
from app.modules.ai.draft_numbers import unsupported_numbers, written_numbers
from app.modules.ai.extraction import quote_on_page
from app.modules.ai.models import ProjectQuestion
from app.modules.ai.page_search import best_pages
from app.modules.ai.prompts import project_question as prompt
from app.modules.ai.types import AllProvidersFailedError, LLMGateway, LLMRequest, LLMTask
from app.modules.applications.public import get_accessible_application
from app.modules.documents.public import DocumentPage, current_document_ids, readable_pages
from app.modules.users.public import UserRead, full_names

HISTORY_LIMIT = 50
GAP = re.compile(r"\s*(?:\[?\.\.\.\]?|\[?…\]?)\s*")
SHORTEST_PART = 8


class QuestionInput(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    question: str = Field(min_length=3, max_length=300)


class FoundStatement(BaseModel):
    text: str = Field(min_length=1, max_length=400)
    source: str = Field(max_length=10)
    quote: str = Field(min_length=1, max_length=400)


class FoundAnswer(BaseModel):
    statements: list[FoundStatement] = Field(default_factory=list, max_length=6)


class PageRef(BaseModel):
    document_id: UUID
    document_name: str
    page: int


class Statement(PageRef):
    text: str | None
    quote: str


class StatementRead(Statement):
    is_current: bool


class ProjectQuestionRead(BaseModel):
    id: UUID
    question: str
    author_name: str
    created_at: datetime
    statements: list[StatementRead]
    viewed: list[PageRef]
    unread: list[str]
    hidden: int


class ProjectQuestionList(BaseModel):
    items: list[ProjectQuestionRead]
    has_text: bool


def _is_quoted(quote: str, text: str) -> bool:
    if quote_on_page(quote, 1, {1: text}):
        return True
    parts = [part for part in GAP.split(quote) if part]
    return len(parts) > 1 and all(
        len(part) >= SHORTEST_PART and quote_on_page(part, 1, {1: text}) for part in parts
    )


def _proved_by(found: FoundStatement, pages: dict[str, DocumentPage]) -> DocumentPage | None:
    named = pages.get(found.source.strip("[] "))
    candidates = [named, *pages.values()] if named else list(pages.values())
    return next((page for page in candidates if _is_quoted(found.quote, page.text)), None)


def checked(answer: FoundAnswer, pages: dict[str, DocumentPage]) -> tuple[list[Statement], int]:
    statements: list[Statement] = []
    hidden = 0
    for found in answer.statements:
        page, quote = _proved_by(found, pages), found.quote
        if page is None:
            hidden += 1
            continue
        invented = unsupported_numbers(found.text, written_numbers(quote))
        statement = Statement(
            text=None if invented else found.text,
            quote=quote,
            document_id=page.document_id,
            document_name=page.document_name,
            page=page.page,
        )
        if statement not in statements:
            statements.append(statement)
    return statements, hidden


def _read(row: ProjectQuestion, author: str, current: set[UUID]) -> ProjectQuestionRead:
    statements = [Statement.model_validate(item) for item in row.statements]
    return ProjectQuestionRead(
        id=row.id,
        question=row.question,
        author_name=author,
        created_at=row.created_at,
        statements=[
            StatementRead(**item.model_dump(), is_current=item.document_id in current)
            for item in statements
        ],
        viewed=[PageRef.model_validate(item) for item in row.viewed],
        unread=row.unread,
        hidden=row.hidden,
    )


def list_questions(session: Session, user: UserRead, application_id: UUID) -> ProjectQuestionList:
    get_accessible_application(session, user, application_id)
    rows = session.scalars(
        select(ProjectQuestion)
        .where(ProjectQuestion.application_id == application_id)
        .order_by(ProjectQuestion.created_at.desc(), ProjectQuestion.id)
        .limit(HISTORY_LIMIT)
    ).all()
    names = full_names(session, {row.author_id for row in rows})
    current = current_document_ids(session, application_id)
    return ProjectQuestionList(
        items=[_read(row, names.get(row.author_id, ""), current) for row in rows],
        has_text=bool(readable_pages(session, application_id).pages),
    )


def ask_question(
    session: Session, gateway: LLMGateway, user: UserRead, application_id: UUID, data: QuestionInput
) -> ProjectQuestionRead:
    get_accessible_application(session, user, application_id)
    documents = readable_pages(session, application_id)
    if not documents.pages:
        raise AppError("question.no_text", 409)
    question = hide_personal(data.question)
    chosen = best_pages(question, documents.pages)
    pages = {f"p{number}": page for number, page in enumerate(chosen, start=1)}
    request = LLMRequest(
        task=LLMTask.PROJECT_QUESTION,
        prompt_version=prompt.PROMPT_VERSION,
        system=prompt.SYSTEM,
        user=prompt.build_user(question, pages),
        max_output_tokens=prompt.MAX_OUTPUT_TOKENS,
        application_id=application_id,
    )
    session.rollback()
    try:
        answer = gateway.complete(request, FoundAnswer)
    except AllProvidersFailedError as error:
        raise AppError("ai.unavailable", 503) from error
    viewed = [
        PageRef(document_id=page.document_id, document_name=page.document_name, page=page.page)
        for page in chosen
    ]
    statements, hidden = checked(answer.data, pages)
    row = ProjectQuestion(
        application_id=application_id,
        author_id=user.id,
        question=question,
        statements=[item.model_dump(mode="json") for item in statements],
        viewed=[item.model_dump(mode="json") for item in viewed],
        unread=documents.unread,
        hidden=hidden,
        provider=answer.provider,
        model=answer.model,
    )
    session.add(row)
    session.commit()
    current = current_document_ids(session, application_id)
    return _read(row, user.full_name, current)

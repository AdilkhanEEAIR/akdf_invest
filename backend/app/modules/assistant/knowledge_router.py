from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, status

from app.core.pagination import Page, Pagination
from app.modules.assistant import dialogs, knowledge
from app.modules.assistant.dialogs import OpenQuestion
from app.modules.assistant.knowledge import ArticleChange, ArticleRead, Articles, ArticleWrite
from app.modules.assistant.router import DbSession
from app.modules.auth.public import require_roles
from app.modules.users.public import UserRead, UserRole

router = APIRouter(prefix="/admin/knowledge", tags=["knowledge"])

Admin = Annotated[UserRead, Depends(require_roles(UserRole.ADMIN))]


@router.get("/articles")
def list_articles(_user: Admin, session: DbSession) -> Articles:
    return knowledge.list_articles(session)


@router.post("/articles", status_code=status.HTTP_201_CREATED)
def create_article(data: ArticleWrite, user: Admin, session: DbSession) -> ArticleRead:
    return knowledge.create_article(session, user, data)


@router.put("/articles/{article_id}")
def change_article(
    article_id: UUID, data: ArticleChange, user: Admin, session: DbSession
) -> ArticleRead:
    return knowledge.change_article(session, user, article_id, data)


@router.delete("/articles/{article_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_article(article_id: UUID, user: Admin, session: DbSession) -> None:
    knowledge.delete_article(session, user, article_id)


@router.get("/questions")
def open_questions(_user: Admin, session: DbSession, pagination: Pagination) -> Page[OpenQuestion]:
    return dialogs.open_questions(session, pagination)


@router.post("/questions/{dialog_id}/handled", status_code=status.HTTP_204_NO_CONTENT)
def mark_handled(dialog_id: UUID, _user: Admin, session: DbSession) -> None:
    dialogs.mark_handled(session, dialog_id)

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, status

from app.core.pagination import Pagination
from app.core.rate_limit import (
    QUESTION_DAY_RULE,
    QUESTION_HOUR_RULE,
    QUESTION_READ_RULE,
    rate_limited,
)
from app.modules.assistant import questions
from app.modules.assistant.questions import (
    AnswerWrite,
    AskedQuestion,
    OwnQuestion,
    OwnQuestions,
    QuestionCode,
    QuestionWrite,
    StaffQuestion,
    StaffQuestions,
)
from app.modules.assistant.router import DbSession
from app.modules.auth.public import require_roles
from app.modules.users.public import UserRead, UserRole

router = APIRouter(tags=["questions"])

Applicant = Annotated[UserRead, Depends(require_roles(UserRole.APPLICANT))]
Analyst = Annotated[UserRead, Depends(require_roles(UserRole.ANALYST))]
QUESTION_LIMITS = [
    Depends(rate_limited(QUESTION_HOUR_RULE)),
    Depends(rate_limited(QUESTION_DAY_RULE)),
]


@router.post(
    "/assistant/questions", status_code=status.HTTP_201_CREATED, dependencies=QUESTION_LIMITS
)
def ask_as_guest(data: QuestionWrite, session: DbSession) -> QuestionCode:
    return questions.ask_as_guest(session, data)


@router.post("/assistant/questions/read", dependencies=[Depends(rate_limited(QUESTION_READ_RULE))])
def read_question(data: QuestionCode, session: DbSession) -> AskedQuestion:
    return questions.read_by_code(session, data.code)


@router.post(
    "/assistant/my-questions", status_code=status.HTTP_201_CREATED, dependencies=QUESTION_LIMITS
)
def ask_as_user(data: QuestionWrite, user: Applicant, session: DbSession) -> OwnQuestion:
    return questions.ask_as_user(session, user, data)


@router.get("/assistant/my-questions")
def own_questions(user: Applicant, session: DbSession) -> OwnQuestions:
    return questions.own_questions(session, user)


@router.get("/support/questions")
def list_questions(
    _user: Analyst, session: DbSession, pagination: Pagination, *, handled: bool = False
) -> StaffQuestions:
    return questions.list_questions(session, pagination, handled=handled)


@router.post("/support/questions/{question_id}/answer")
def answer_question(
    question_id: UUID, data: AnswerWrite, user: Analyst, session: DbSession
) -> StaffQuestion:
    return questions.answer_question(session, user, question_id, data)


@router.post("/support/questions/{question_id}/close")
def close_question(question_id: UUID, user: Analyst, session: DbSession) -> StaffQuestion:
    return questions.close_question(session, user, question_id)

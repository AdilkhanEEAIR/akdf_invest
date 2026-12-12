import re
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.core.i18n.translator import Locale
from app.modules.ai.public import AllProvidersFailedError, LLMGateway, LLMRequest, LLMTask
from app.modules.assistant import prompt
from app.modules.rules.public import active_profile_texts

KYRGYZ_LETTERS = re.compile("[ңөүҢӨҮ]")
CYRILLIC = re.compile("[а-яА-ЯёЁ]")
REFUSALS: dict[Locale, str] = {
    "ru": "Я отвечаю только на вопросы об условиях фонда и подаче заявки. "
    "Задайте вопрос об условиях или откройте страницу условий фонда.",
    "ky": "Мен фонддун шарттары жана өтүнмө берүү жөнүндөгү суроолорго гана жооп берем. "
    "Шарттар жөнүндө сураңыз же фонддун шарттары барагын ачыңыз.",
    "en": "I only answer questions about the fund's conditions and applying. "
    "Ask about the conditions or open the fund conditions page.",
}


class HistoryItem(BaseModel):
    model_config = ConfigDict(extra="forbid")

    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=1000)


class ChatRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    message: str = Field(min_length=1, max_length=500)
    history: list[HistoryItem] = Field(default_factory=list, max_length=6)


class ChatAnswer(BaseModel):
    answer: str
    citations: list[str]
    in_scope: bool


class AssistantAnswer(BaseModel):
    in_scope: bool
    answer: str = Field(default="", max_length=1500)
    citations: list[str] = Field(default_factory=list, max_length=6)


def language_of(text: str) -> Locale:
    if KYRGYZ_LETTERS.search(text):
        return "ky"
    if CYRILLIC.search(text):
        return "ru"
    return "en"


def chat(session: Session, gateway: LLMGateway, data: ChatRequest) -> ChatAnswer:
    language = language_of(data.message)
    conditions = active_profile_texts(session, language)
    request = LLMRequest(
        task=LLMTask.ASSISTANT,
        prompt_version=prompt.PROMPT_VERSION,
        system=prompt.SYSTEM,
        user=prompt.build_user(
            [(item.id, item.title, item.body) for item in conditions],
            [(item.role, item.content) for item in data.history],
            data.message,
        ),
        max_output_tokens=prompt.MAX_OUTPUT_TOKENS,
        use_cache=False,
    )
    try:
        result = gateway.complete(request, AssistantAnswer)
    except AllProvidersFailedError as error:
        raise AppError("ai.unavailable", 503) from error
    known = {item.id for item in conditions}
    citations = [key for key in dict.fromkeys(result.data.citations) if key in known]
    if not result.data.in_scope or not result.data.answer.strip():
        return ChatAnswer(answer=REFUSALS[language], citations=[], in_scope=False)
    return ChatAnswer(answer=result.data.answer.strip(), citations=citations, in_scope=True)

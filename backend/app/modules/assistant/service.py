import re
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.core.i18n.translator import Locale
from app.modules.ai.public import AllProvidersFailedError, LLMGateway, LLMRequest, LLMTask
from app.modules.assistant import prompt
from app.modules.assistant.attachment import MAX_TEXT_CHARS, clean_name, clean_text, clip
from app.modules.assistant.dialogs import log_dialog
from app.modules.assistant.knowledge import ArticleSource, find_articles
from app.modules.assistant.models import Outcome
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


class AttachedDocument(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=1, max_length=255)
    text: str = Field(min_length=1, max_length=MAX_TEXT_CHARS + 500)


class ChatRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    message: str = Field(min_length=1, max_length=500)
    history: list[HistoryItem] = Field(default_factory=list, max_length=6)
    document: AttachedDocument | None = None


class ChatAnswer(BaseModel):
    answer: str
    citations: list[str]
    in_scope: bool
    needs_person: bool = False
    sources: list[ArticleSource] = Field(default_factory=list)
    dialog_id: UUID | None = None


class AssistantAnswer(BaseModel):
    in_scope: bool
    small_talk: bool = False
    answer: str = Field(default="", max_length=1500)
    citations: list[str] = Field(default_factory=list, max_length=9)
    needs_person: bool = False


REFUSAL_LIMIT = 400


def language_of(text: str, interface: Locale) -> Locale:
    if KYRGYZ_LETTERS.search(text):
        return "ky"
    if CYRILLIC.search(text):
        return "ru"
    return interface


def chat(session: Session, gateway: LLMGateway, data: ChatRequest, interface: Locale) -> ChatAnswer:
    language = language_of(data.message, interface)
    conditions = active_profile_texts(session, language)
    articles = {
        f"a{number}": article
        for number, article in enumerate(find_articles(session, data.message, language), start=1)
    }
    user = prompt.build_user(
        [(item.id, item.title, item.body) for item in conditions],
        [(item.role, item.content) for item in data.history],
        data.message,
        [(key, item.question, item.answer) for key, item in articles.items()],
    )
    if data.document is not None:
        text, truncated = clip(clean_text(data.document.text))
        if text:
            user += prompt.document_block(clean_name(data.document.name), text, truncated=truncated)
    request = LLMRequest(
        task=LLMTask.ASSISTANT,
        prompt_version=prompt.PROMPT_VERSION,
        system=prompt.system_for(language),
        user=user,
        max_output_tokens=prompt.MAX_OUTPUT_TOKENS,
        temperature=prompt.TEMPERATURE,
        use_cache=False,
    )
    try:
        result = gateway.complete(request, AssistantAnswer)
    except AllProvidersFailedError as error:
        log_dialog(session, data.message, language, Outcome.UNAVAILABLE)
        raise AppError("ai.unavailable", 503) from error
    known = {item.id for item in conditions}
    named = list(dict.fromkeys(result.data.citations))
    citations = [key for key in named if key in known]
    used = [articles[key] for key in named if key in articles and key not in known]
    answer = result.data.answer.strip()
    if not result.data.in_scope:
        log_dialog(session, data.message, language, Outcome.OFF_TOPIC)
        fits = 0 < len(answer) <= REFUSAL_LIMIT and (language == "en" or CYRILLIC.search(answer))
        refusal = answer if fits else REFUSALS[language]
        return ChatAnswer(answer=refusal, citations=[], in_scope=False)
    if not answer:
        return ChatAnswer(answer=REFUSALS[language], citations=[], in_scope=False)
    dialog_id = None
    if not result.data.small_talk:
        outcome = Outcome.NO_ANSWER if result.data.needs_person else Outcome.ANSWERED
        article_ids = [article.id for article in used]
        dialog_id = log_dialog(session, data.message, language, outcome, article_ids)
    return ChatAnswer(
        answer=answer,
        citations=citations,
        in_scope=True,
        needs_person=result.data.needs_person,
        sources=[article.source for article in used],
        dialog_id=dialog_id,
    )

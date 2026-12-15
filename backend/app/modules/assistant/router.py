from typing import Annotated

from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from app.core.db import get_session
from app.core.i18n.translator import negotiate_locale
from app.core.rate_limit import ASSISTANT_DAY_RULE, ASSISTANT_MINUTE_RULE, rate_limited
from app.modules.ai.public import LLMGateway
from app.modules.assistant.service import ChatAnswer, ChatRequest, chat

router = APIRouter(tags=["assistant"])

DbSession = Annotated[Session, Depends(get_session)]


def get_gateway(request: Request) -> LLMGateway:
    gateway: LLMGateway = request.app.state.gateway
    return gateway


Gateway = Annotated[LLMGateway, Depends(get_gateway)]


@router.post(
    "/assistant/chat",
    dependencies=[
        Depends(rate_limited(ASSISTANT_MINUTE_RULE)),
        Depends(rate_limited(ASSISTANT_DAY_RULE)),
    ],
)
def assistant_chat(
    data: ChatRequest, request: Request, session: DbSession, gateway: Gateway
) -> ChatAnswer:
    return chat(session, gateway, data, negotiate_locale(request.headers.get("accept-language")))

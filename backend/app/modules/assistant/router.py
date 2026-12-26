from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Request, status
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool
from starlette.datastructures import UploadFile

from app.core.db import get_session
from app.core.errors import AppError
from app.core.i18n.translator import negotiate_locale
from app.core.rate_limit import (
    ASSISTANT_DAY_RULE,
    ASSISTANT_FILE_DAY_RULE,
    ASSISTANT_FILE_MINUTE_RULE,
    ASSISTANT_MINUTE_RULE,
    RATING_RULE,
    rate_limited,
)
from app.modules.ai.public import LLMGateway
from app.modules.assistant.attachment import (
    MAX_FILE_BYTES,
    MAX_REQUEST_BYTES,
    Attachment,
    read_attachment,
)
from app.modules.assistant.dialogs import RatingWrite, rate_dialog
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


@router.post(
    "/assistant/dialogs/{dialog_id}/rating",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(rate_limited(RATING_RULE))],
)
def rate_answer(dialog_id: UUID, data: RatingWrite, session: DbSession) -> None:
    rate_dialog(session, dialog_id, data.rating)


@router.post(
    "/assistant/document",
    dependencies=[
        Depends(rate_limited(ASSISTANT_FILE_MINUTE_RULE)),
        Depends(rate_limited(ASSISTANT_FILE_DAY_RULE)),
    ],
)
async def assistant_document(request: Request) -> Attachment:
    declared = request.headers.get("content-length", "")
    if not declared.isdigit() or int(declared) > MAX_REQUEST_BYTES:
        raise AppError("document.too_large", 413)
    async with request.form(max_files=1, max_fields=1) as form:
        upload = form.get("file")
        if not isinstance(upload, UploadFile):
            raise AppError("validation.failed", 422)
        filename = upload.filename
        content = await upload.read(MAX_FILE_BYTES + 1)
    return await run_in_threadpool(read_attachment, filename, content)

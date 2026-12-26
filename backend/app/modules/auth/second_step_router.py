from typing import Annotated

from fastapi import APIRouter, Depends, Request, Response, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.config import Settings, get_app_settings
from app.core.db import get_session
from app.core.rate_limit import AUTH_RULE, rate_limited
from app.modules.auth import second_step
from app.modules.auth.deps import EnrollingUser
from app.modules.auth.router import set_session_cookies
from app.modules.auth.schemas import CodeInput, SecondStepDisable, SecondStepStart
from app.modules.auth.service import AuthService

router = APIRouter(prefix="/auth/second-step", tags=["auth"])

DbSession = Annotated[Session, Depends(get_session)]
AppSettings = Annotated[Settings, Depends(get_app_settings)]
LIMITED = [Depends(rate_limited(AUTH_RULE))]


def auth_service(session: DbSession, settings: AppSettings) -> AuthService:
    return AuthService(session, settings)


Service = Annotated[AuthService, Depends(auth_service)]


class BackupCodes(BaseModel):
    codes: list[str]


@router.get("")
def read_second_step(user: EnrollingUser, session: DbSession) -> second_step.SecondStepStatus:
    return second_step.read_status(session, user)


@router.post("/start", dependencies=LIMITED)
def start(
    payload: SecondStepStart, user: EnrollingUser, session: DbSession, settings: AppSettings
) -> second_step.AppKey:
    return second_step.start_connecting(session, settings, user, payload.password)


@router.post("/confirm", dependencies=LIMITED)
def confirm(
    payload: CodeInput,
    user: EnrollingUser,
    request: Request,
    response: Response,
    service: Service,
) -> BackupCodes:
    result, codes = service.connect_second_step(
        user, payload.code, request.headers.get("user-agent")
    )
    set_session_cookies(response, result, service.settings)
    return BackupCodes(codes=codes)


@router.post("/codes", dependencies=LIMITED)
def renew_codes(
    payload: CodeInput, user: EnrollingUser, session: DbSession, settings: AppSettings
) -> BackupCodes:
    return BackupCodes(codes=second_step.renew_backup_codes(session, settings, user, payload.code))


@router.post("/disable", status_code=status.HTTP_204_NO_CONTENT, dependencies=LIMITED)
def disable(
    payload: SecondStepDisable, user: EnrollingUser, session: DbSession, settings: AppSettings
) -> Response:
    second_step.disable_second_step(session, settings, user, payload.password, payload.code)
    return Response(status_code=status.HTTP_204_NO_CONTENT)

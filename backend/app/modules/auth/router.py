from typing import Annotated

from fastapi import APIRouter, Depends, Request, Response, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from app.core.config import Settings, get_app_settings
from app.core.db import get_session
from app.core.rate_limit import AUTH_RULE, rate_limited
from app.modules.auth.deps import (
    ACCESS_COOKIE,
    REFRESH_COOKIE,
    Claims,
    EnrollingUser,
)
from app.modules.auth.invites import InviteAccept, InviteCheck, InviteRead, read_invite
from app.modules.auth.password_reset import request_reset, reset_password
from app.modules.auth.schemas import (
    AuthSession,
    LoginCode,
    PasswordForgot,
    PasswordReset,
    RegistrationRequest,
)
from app.modules.auth.second_step import ChallengeRead, must_connect
from app.modules.auth.service import AuthService
from app.modules.organizations.public import OrganizationRead, get_organization
from app.modules.users.public import UserRead

REFRESH_COOKIE_PATH = "/api/v1/auth"

router = APIRouter(prefix="/auth", tags=["auth"])

DbSession = Annotated[Session, Depends(get_session)]
AppSettings = Annotated[Settings, Depends(get_app_settings)]


class LoginRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: str = Field(max_length=254)
    password: str = Field(max_length=128)


class AuthUserResponse(BaseModel):
    user: UserRead
    organization: OrganizationRead | None = None
    second_step_required: bool = False


class LoginResponse(BaseModel):
    user: UserRead | None = None
    organization: OrganizationRead | None = None
    second_step_required: bool = False
    second_step: ChallengeRead | None = None


def set_session_cookies(response: Response, session: AuthSession, settings: Settings) -> None:
    response.set_cookie(
        ACCESS_COOKIE,
        session.access_token,
        max_age=settings.access_token_ttl_minutes * 60,
        path="/",
        secure=settings.cookie_secure,
        httponly=True,
        samesite="lax",
    )
    response.set_cookie(
        REFRESH_COOKIE,
        session.refresh_token,
        max_age=int(settings.refresh_token_ttl.total_seconds()),
        path=REFRESH_COOKIE_PATH,
        secure=settings.cookie_secure,
        httponly=True,
        samesite="lax",
    )


def _clear_session_cookies(response: Response, settings: Settings) -> None:
    for name, path in ((ACCESS_COOKIE, "/"), (REFRESH_COOKIE, REFRESH_COOKIE_PATH)):
        response.delete_cookie(
            name, path=path, secure=settings.cookie_secure, httponly=True, samesite="lax"
        )


@router.post(
    "/register",
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(rate_limited(AUTH_RULE))],
)
def register(
    payload: RegistrationRequest,
    request: Request,
    response: Response,
    session: DbSession,
    settings: AppSettings,
) -> AuthUserResponse:
    result = AuthService(session, settings).register(payload, request.headers.get("user-agent"))
    set_session_cookies(response, result, settings)
    return AuthUserResponse(user=result.user, organization=result.organization)


@router.post("/login", dependencies=[Depends(rate_limited(AUTH_RULE))])
def login(
    payload: LoginRequest,
    request: Request,
    response: Response,
    session: DbSession,
    settings: AppSettings,
) -> LoginResponse:
    result = AuthService(session, settings).login(
        payload.email, payload.password, request.headers.get("user-agent")
    )
    if isinstance(result, ChallengeRead):
        return LoginResponse(second_step=result)
    set_session_cookies(response, result, settings)
    return LoginResponse(user=result.user, second_step_required=result.second_step_required)


@router.post("/login/code", dependencies=[Depends(rate_limited(AUTH_RULE))])
def login_with_code(
    payload: LoginCode,
    request: Request,
    response: Response,
    session: DbSession,
    settings: AppSettings,
) -> AuthUserResponse:
    result = AuthService(session, settings).login_with_code(
        payload.token, payload.code, request.headers.get("user-agent")
    )
    set_session_cookies(response, result, settings)
    return AuthUserResponse(user=result.user)


@router.post("/refresh")
def refresh(
    request: Request, response: Response, session: DbSession, settings: AppSettings
) -> AuthUserResponse:
    raw_token = request.cookies.get(REFRESH_COOKIE, "")
    result = AuthService(session, settings).refresh(raw_token, request.headers.get("user-agent"))
    set_session_cookies(response, result, settings)
    return AuthUserResponse(user=result.user, second_step_required=result.second_step_required)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(request: Request, session: DbSession, settings: AppSettings) -> Response:
    raw_token = request.cookies.get(REFRESH_COOKIE)
    if raw_token:
        AuthService(session, settings).logout(raw_token)
    response = Response(status_code=status.HTTP_204_NO_CONTENT)
    _clear_session_cookies(response, settings)
    return response


@router.get("/me")
def me(user: EnrollingUser, claims: Claims, session: DbSession) -> AuthUserResponse:
    organization = get_organization(session, user.organization_id) if user.organization_id else None
    return AuthUserResponse(
        user=user,
        organization=organization,
        second_step_required=claims.enrol and must_connect(session, user),
    )


@router.post(
    "/password/forgot",
    status_code=status.HTTP_202_ACCEPTED,
    dependencies=[Depends(rate_limited(AUTH_RULE))],
)
def forgot_password(payload: PasswordForgot, session: DbSession, settings: AppSettings) -> Response:
    request_reset(session, settings, payload.email)
    return Response(status_code=status.HTTP_202_ACCEPTED)


@router.post(
    "/password/reset",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(rate_limited(AUTH_RULE))],
)
def reset_forgotten_password(payload: PasswordReset, session: DbSession) -> Response:
    reset_password(session, payload.token, payload.new_password)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/invites/check", dependencies=[Depends(rate_limited(AUTH_RULE))])
def check_invite(payload: InviteCheck, session: DbSession) -> InviteRead:
    return read_invite(session, payload.token)


@router.post(
    "/invites/accept",
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(rate_limited(AUTH_RULE))],
)
def connect_company(
    payload: InviteAccept,
    request: Request,
    response: Response,
    session: DbSession,
    settings: AppSettings,
) -> AuthUserResponse:
    result = AuthService(session, settings).connect(payload, request.headers.get("user-agent"))
    set_session_cookies(response, result, settings)
    return AuthUserResponse(user=result.user, organization=result.organization)

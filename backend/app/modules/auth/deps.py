from collections.abc import Callable
from typing import Annotated

from fastapi import Depends, Header, Request
from sqlalchemy.orm import Session

from app.core.config import Settings, get_app_settings
from app.core.db import get_session
from app.core.errors import AppError
from app.core.security import AccessTokenClaims, decode_access_token
from app.modules.auth.second_step import must_connect
from app.modules.users.public import UserRead, UserRole, get_user

ACCESS_COOKIE = "akdf_access"
REFRESH_COOKIE = "akdf_refresh"
CLIENT_HEADER_VALUE = "akdf-web"
SAFE_METHODS = frozenset({"GET", "HEAD", "OPTIONS"})


def verify_csrf(
    request: Request,
    settings: Annotated[Settings, Depends(get_app_settings)],
    x_requested_with: Annotated[str | None, Header()] = None,
) -> None:
    if request.method in SAFE_METHODS:
        return
    origin = request.headers.get("origin")
    if x_requested_with != CLIENT_HEADER_VALUE or (
        origin is not None and origin.rstrip("/") not in settings.origins()
    ):
        raise AppError("auth.csrf_failed", 403)


def get_claims(
    request: Request, settings: Annotated[Settings, Depends(get_app_settings)]
) -> AccessTokenClaims:
    token = request.cookies.get(ACCESS_COOKIE)
    claims = decode_access_token(token, settings) if token else None
    if claims is None:
        raise AppError("auth.unauthenticated", 401)
    return claims


Claims = Annotated[AccessTokenClaims, Depends(get_claims)]


def get_enrolling_user(
    claims: Claims, session: Annotated[Session, Depends(get_session)]
) -> UserRead:
    user = get_user(session, claims.sub)
    if user is None or not user.is_active:
        raise AppError("auth.unauthenticated", 401)
    return user


EnrollingUser = Annotated[UserRead, Depends(get_enrolling_user)]


def get_current_user(
    claims: Claims, user: EnrollingUser, session: Annotated[Session, Depends(get_session)]
) -> UserRead:
    if claims.enrol and must_connect(session, user):
        raise AppError("auth.second_step_required", 403)
    return user


CurrentUser = Annotated[UserRead, Depends(get_current_user)]


def require_roles(*roles: UserRole) -> Callable[[UserRead], UserRead]:
    def dependency(user: CurrentUser) -> UserRead:
        if user.role not in roles:
            raise AppError("auth.forbidden", 403)
        return user

    return dependency

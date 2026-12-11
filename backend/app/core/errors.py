from collections.abc import Mapping

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from starlette.datastructures import Headers
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.core.i18n.translator import negotiate_locale, translate
from app.core.request_context import current_request_id

_HTTP_ERROR_CODES: Mapping[int, str] = {
    404: "resource.not_found",
    405: "http.method_not_allowed",
}


class ErrorDetail(BaseModel):
    field: str
    code: str
    message: str


class AppError(Exception):
    def __init__(
        self,
        code: str,
        status_code: int,
        params: dict[str, str | int | float] | None = None,
        details: list[ErrorDetail] | None = None,
    ) -> None:
        super().__init__(code)
        self.code = code
        self.status_code = status_code
        self.params = params
        self.details = details


class ErrorBody(BaseModel):
    code: str
    message: str
    details: list[ErrorDetail] | None = None
    request_id: str | None


class ErrorResponse(BaseModel):
    error: ErrorBody


def error_response(
    *,
    code: str,
    status_code: int,
    headers: Headers,
    params: dict[str, str | int | float] | None = None,
    details: list[ErrorDetail] | None = None,
) -> JSONResponse:
    locale = negotiate_locale(headers.get("accept-language"))
    body = ErrorResponse(
        error=ErrorBody(
            code=code,
            message=translate(f"errors.{code}", locale, params),
            details=details,
            request_id=current_request_id(),
        )
    )
    return JSONResponse(
        status_code=status_code,
        content=body.model_dump(exclude_none=True),
        headers={"Content-Language": locale},
    )


def internal_error_response(headers: Headers) -> JSONResponse:
    return error_response(code="internal.error", status_code=500, headers=headers)


def _handle_app_error(request: Request, exc: Exception) -> JSONResponse:
    if not isinstance(exc, AppError):
        raise exc
    return error_response(
        code=exc.code,
        status_code=exc.status_code,
        headers=request.headers,
        params=exc.params,
        details=exc.details,
    )


def _handle_validation_error(request: Request, exc: Exception) -> JSONResponse:
    if not isinstance(exc, RequestValidationError):
        raise exc
    details = [
        ErrorDetail(
            field=".".join(str(part) for part in error["loc"][1:]),
            code=str(error["type"]),
            message=str(error["msg"]),
        )
        for error in exc.errors()
    ]
    return error_response(
        code="validation.failed",
        status_code=422,
        headers=request.headers,
        details=details,
    )


def _handle_http_error(request: Request, exc: Exception) -> JSONResponse:
    if not isinstance(exc, StarletteHTTPException):
        raise exc
    return error_response(
        code=_HTTP_ERROR_CODES.get(exc.status_code, "http.error"),
        status_code=exc.status_code,
        headers=request.headers,
    )


def register_error_handlers(app: FastAPI) -> None:
    app.add_exception_handler(AppError, _handle_app_error)
    app.add_exception_handler(RequestValidationError, _handle_validation_error)
    app.add_exception_handler(StarletteHTTPException, _handle_http_error)


def conflict_error(*fields: str) -> AppError:
    return AppError(
        "resource.conflict",
        409,
        details=[
            ErrorDetail(field=field, code="already_exists", message="already exists")
            for field in fields
        ],
    )

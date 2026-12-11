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
        headers: dict[str, str] | None = None,
    ) -> None:
        super().__init__(code)
        self.headers = headers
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


def error_response(error: AppError, headers: Headers) -> JSONResponse:
    locale = negotiate_locale(headers.get("accept-language"))
    body = ErrorResponse(
        error=ErrorBody(
            code=error.code,
            message=translate(f"errors.{error.code}", locale, error.params),
            details=error.details,
            request_id=current_request_id(),
        )
    )
    return JSONResponse(
        status_code=error.status_code,
        content=body.model_dump(exclude_none=True),
        headers={"Content-Language": locale, **(error.headers or {})},
    )


def internal_error_response(headers: Headers) -> JSONResponse:
    return error_response(AppError("internal.error", 500), headers)


def _handle_app_error(request: Request, exc: Exception) -> JSONResponse:
    if not isinstance(exc, AppError):
        raise exc
    return error_response(exc, request.headers)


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
    return error_response(AppError("validation.failed", 422, details=details), request.headers)


def _handle_http_error(request: Request, exc: Exception) -> JSONResponse:
    if not isinstance(exc, StarletteHTTPException):
        raise exc
    code = _HTTP_ERROR_CODES.get(exc.status_code, "http.error")
    return error_response(AppError(code, exc.status_code), request.headers)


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

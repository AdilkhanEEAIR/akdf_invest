import time
from collections.abc import Callable
from contextvars import ContextVar
from uuid import UUID, uuid4

import structlog
from starlette.datastructures import Headers, MutableHeaders
from starlette.responses import Response
from starlette.types import ASGIApp, Message, Receive, Scope, Send

REQUEST_ID_HEADER = "X-Request-ID"

ErrorResponseFactory = Callable[[Headers], Response]

_request_id: ContextVar[str | None] = ContextVar("request_id", default=None)
_client_ip: ContextVar[str | None] = ContextVar("client_ip", default=None)

logger = structlog.get_logger()


def current_request_id() -> str | None:
    return _request_id.get()


def current_client_ip() -> str | None:
    return _client_ip.get()


def resolve_request_id(incoming: str | None) -> str:
    if incoming is not None:
        try:
            return str(UUID(incoming))
        except ValueError:
            pass
    return str(uuid4())


class RequestContextMiddleware:
    def __init__(self, app: ASGIApp, on_unhandled_error: ErrorResponseFactory) -> None:
        self.app = app
        self.on_unhandled_error = on_unhandled_error

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        request_id = resolve_request_id(Headers(scope=scope).get(REQUEST_ID_HEADER))
        token = _request_id.set(request_id)
        client = scope.get("client")
        ip_token = _client_ip.set(str(client[0])[:45] if client else None)
        structlog.contextvars.bind_contextvars(request_id=request_id)
        started_at = time.perf_counter()
        response_started = False
        status_code = 500

        async def send_with_request_id(message: Message) -> None:
            nonlocal response_started, status_code
            if message["type"] == "http.response.start":
                response_started = True
                status_code = message["status"]
                MutableHeaders(scope=message)[REQUEST_ID_HEADER] = request_id
            await send(message)

        try:
            await self.app(scope, receive, send_with_request_id)
        except Exception:
            logger.exception("app.error", error_code="internal.error")
            if response_started:
                raise
            response = self.on_unhandled_error(Headers(scope=scope))
            await response(scope, receive, send_with_request_id)
        finally:
            logger.info(
                "http.request",
                method=scope["method"],
                path=scope["path"],
                status=status_code,
                duration_ms=round((time.perf_counter() - started_at) * 1000, 1),
            )
            structlog.contextvars.clear_contextvars()
            _request_id.reset(token)
            _client_ip.reset(ip_token)

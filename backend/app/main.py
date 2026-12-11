from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.core import health
from app.core.config import Settings, get_settings
from app.core.db import Database
from app.core.errors import internal_error_response, register_error_handlers
from app.core.logging import configure_logging
from app.core.request_context import RequestContextMiddleware

API_PREFIX = "/api/v1"


def create_app(settings: Settings | None = None) -> FastAPI:
    resolved_settings = settings or get_settings()
    configure_logging(resolved_settings)
    database = Database.from_url(resolved_settings.database_url)

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        yield
        database.engine.dispose()

    app = FastAPI(title="AKDF Invest API", version="0.1.0", lifespan=lifespan)
    app.state.database = database
    app.add_middleware(RequestContextMiddleware, on_unhandled_error=internal_error_response)
    register_error_handlers(app)
    app.include_router(health.router, prefix=API_PREFIX)
    return app

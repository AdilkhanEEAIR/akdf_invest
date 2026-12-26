from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import timedelta

from fastapi import APIRouter, Depends, FastAPI

from app.core import health
from app.core.config import Settings, get_settings
from app.core.db import Database
from app.core.errors import internal_error_response, register_error_handlers
from app.core.jobs.public import JobRegistry, Worker, build_jobs_router
from app.core.logging import configure_logging
from app.core.rate_limit import RateLimiter
from app.core.request_context import RequestContextMiddleware
from app.core.storage import FileStorage
from app.modules.admin import public as admin
from app.modules.ai import public as ai
from app.modules.applications import public as applications
from app.modules.assignments import public as assignments
from app.modules.assistant import public as assistant
from app.modules.auth import public as auth
from app.modules.calendar import public as calendar
from app.modules.contracts import public as contracts
from app.modules.documents import public as documents
from app.modules.portfolio import public as portfolio
from app.modules.reports import public as reports
from app.modules.rules import public as rules
from app.modules.scoring import public as scoring
from app.modules.users import public as users
from app.modules.users.router import router as notifications_router
from app.wiring import connect_modules

API_PREFIX = "/api/v1"


def build_registry(settings: Settings, database: Database) -> JobRegistry:
    registry = JobRegistry()
    storage = FileStorage(settings.storage_dir)
    documents.register_jobs(registry, storage)
    users.configure_mail(settings.mail_mode)
    users.register_jobs(registry, settings)
    applications.register_jobs(registry)
    ai.register_jobs(registry, ai.build_gateway(settings, database.session_factory), storage)
    scoring.register_jobs(registry, settings.models_dir)
    assistant.register_jobs(registry)
    assistant.register_dialog_jobs(registry)
    portfolio.register_jobs(registry)
    assignments.register_jobs(registry)
    reports.register_jobs(registry, reports.ReportFiles(storage, settings.templates_dir))
    return registry


def build_worker(settings: Settings, database: Database, registry: JobRegistry) -> Worker:
    return Worker(
        database.session_factory,
        registry,
        poll_interval=settings.job_poll_interval_seconds,
        lock_timeout=timedelta(seconds=settings.job_lock_timeout_seconds),
        daily_kinds=(
            applications.DEADLINE_CHECK,
            assignments.ASSIGNMENT_CHECK,
            assistant.CLEANUP,
            assistant.DIALOG_CLEANUP,
            portfolio.MONITORING_CHECK,
            portfolio.OBLIGATION_CHECK,
            reports.CLEANUP,
            reports.MONTHLY_PACK,
        ),
    )


def create_app(settings: Settings | None = None) -> FastAPI:
    resolved_settings = settings or get_settings()
    connect_modules()
    configure_logging(resolved_settings)
    database = Database.from_url(resolved_settings.database_url)

    registry = build_registry(resolved_settings, database)
    worker = build_worker(resolved_settings, database, registry)

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        if resolved_settings.worker_mode == "embedded":
            worker.start()
        yield
        worker.stop()
        database.engine.dispose()

    app = FastAPI(title="AKDF Invest API", version="0.1.0", lifespan=lifespan)
    app.state.settings = resolved_settings
    app.state.database = database
    app.state.rate_limiter = RateLimiter(enabled=resolved_settings.rate_limit_enabled)
    app.state.worker = worker
    app.state.gateway = ai.build_gateway(resolved_settings, database.session_factory)
    app.add_middleware(RequestContextMiddleware, on_unhandled_error=internal_error_response)
    register_error_handlers(app)
    api = APIRouter(prefix=API_PREFIX, dependencies=[Depends(auth.verify_csrf)])
    api.include_router(health.router)
    api.include_router(auth.router)
    api.include_router(auth.account_router)
    api.include_router(auth.second_step_router)
    api.include_router(applications.router)
    api.include_router(applications.overview_router)
    api.include_router(applications.tasks_router)
    api.include_router(applications.contacts_router)
    api.include_router(applications.related_router)
    api.include_router(applications.experts_router)
    api.include_router(applications.meetings_router)
    api.include_router(documents.router)
    api.include_router(rules.router)
    api.include_router(notifications_router)
    api.include_router(admin.router)
    api.include_router(ai.router)
    api.include_router(scoring.router)
    api.include_router(reports.router)
    api.include_router(reports.packs_router)
    api.include_router(portfolio.router)
    api.include_router(portfolio.project_router)
    api.include_router(contracts.router)
    api.include_router(calendar.router)
    api.include_router(assignments.router)
    api.include_router(assistant.router)
    api.include_router(assistant.questions_router)
    api.include_router(assistant.knowledge_router)
    api.include_router(build_jobs_router(auth.get_current_user))
    app.include_router(api)
    return app

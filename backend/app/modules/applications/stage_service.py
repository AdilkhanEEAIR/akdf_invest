from datetime import datetime
from uuid import UUID

from sqlalchemy.orm import Session

from app.core import clock
from app.core.errors import AppError
from app.core.i18n.translator import Locale
from app.modules.applications.behalf import behalf
from app.modules.applications.info_service import assign_if_free
from app.modules.applications.models import Application, ReviewStage
from app.modules.applications.schemas import (
    ApplicationRead,
    CurrentStage,
    RouteStage,
    StageAction,
    StageRecord,
    StagesRead,
)
from app.modules.applications.service import audit_actor, get_accessible_application
from app.modules.applications.stages import (
    advance_stage,
    current_stage,
    return_stage,
    route_of,
    stages_of,
)
from app.modules.audit.public import AuditEvent, record
from app.modules.rules.public import ReviewStageConfig
from app.modules.users.public import UserRead, UserRole

OWNERSHIP_FIELDS = frozenset({"founders", "managers", "accounts"})
STAFF_ROLES = frozenset({UserRole.ANALYST, UserRole.BOARD, UserRole.ADMIN})


def is_staff(user: UserRead) -> bool:
    return user.role in STAFF_ROLES


def _name(stage: ReviewStageConfig, locale: Locale) -> str:
    return str(getattr(stage.names, locale))


def _overdue(stage: ReviewStage, now: datetime) -> bool:
    return stage.finished_at is None and stage.paused_at is None and now > stage.due_at


def current_view(
    session: Session, application: Application, locale: Locale, *, staff: bool
) -> CurrentStage | None:
    route = route_of(application)
    stage = current_stage(session, application.id)
    if not route or stage is None:
        return None
    codes = [item.code for item in route]
    if stage.stage_code not in codes:
        return None
    index = codes.index(stage.stage_code)
    steps = [_name(item, locale) for item in route]
    view = CurrentStage(name=steps[index], position=index + 1, total=len(route), steps=steps)
    if staff:
        view.code = stage.stage_code
        view.started_at = stage.started_at
        view.due_at = stage.due_at
        view.is_paused = stage.paused_at is not None
        view.is_overdue = _overdue(stage, clock.utc_now())
    return view


def application_read(
    session: Session, application: Application, user: UserRead, locale: Locale
) -> ApplicationRead:
    read = ApplicationRead.model_validate(application)
    read.current_stage = current_view(session, application, locale, staff=is_staff(user))
    if user.role == UserRole.EXPERT and read.company_snapshot:
        read.company_snapshot = {
            name: value
            for name, value in read.company_snapshot.items()
            if name not in OWNERSHIP_FIELDS
        }
    return read


def stages_read(
    session: Session, user: UserRead, application_id: UUID, locale: Locale
) -> StagesRead:
    if not is_staff(user):
        raise AppError("auth.forbidden", 403)
    application = get_accessible_application(session, user, application_id)
    route = route_of(application)
    names = {stage.code: _name(stage, locale) for stage in route}
    now = clock.utc_now()
    return StagesRead(
        route=[
            RouteStage(
                code=stage.code,
                name=names[stage.code],
                status=stage.status,
                working_days=stage.working_days,
            )
            for stage in route
        ],
        items=[
            StageRecord(
                position=item.position,
                code=item.stage_code,
                name=names.get(item.stage_code, item.stage_code),
                started_at=item.started_at,
                due_at=item.due_at,
                finished_at=item.finished_at,
                paused_at=item.paused_at,
                paused_working_days=item.paused_working_days,
                outcome=item.outcome,
                note=item.note,
                is_overdue=_overdue(item, now),
            )
            for item in stages_of(session, application.id)
        ],
        current=current_view(session, application, locale, staff=True),
    )


def _analyst_application(
    session: Session, user: UserRead, application_id: UUID, version: int
) -> Application:
    if user.role != UserRole.ANALYST:
        raise AppError("auth.forbidden", 403)
    application = get_accessible_application(session, user, application_id)
    if version != application.version:
        raise AppError("application.version_conflict", 409)
    return application


def _record(
    session: Session, user: UserRead, application: Application, action: str, move: tuple[str, str]
) -> None:
    record(
        session,
        audit_actor(user),
        AuditEvent(
            action,
            "application",
            application.id,
            {"from": move[0], "to": move[1], **behalf(session, user.id, application.id)},
        ),
    )


def advance(
    session: Session, user: UserRead, application_id: UUID, data: StageAction
) -> Application:
    application = _analyst_application(session, user, application_id, data.version)
    stage = current_stage(session, application.id)
    before = stage.stage_code if stage else ""
    opened = advance_stage(session, application, user.id, data.note or None)
    assign_if_free(application, user)
    _record(session, user, application, "stage.advanced", (before, opened.stage_code))
    session.commit()
    return application


def move_to_stage(session: Session, user: UserRead, application_id: UUID, code: str) -> Application:
    application = get_accessible_application(session, user, application_id)
    codes = [stage.code for stage in route_of(application)]
    if code not in codes:
        raise AppError("application.stage_invalid", 409, params={"reason": "unknown_stage"})
    while (stage := current_stage(session, application.id)) is not None and codes.index(
        stage.stage_code
    ) < codes.index(code):
        application = advance(
            session, user, application.id, StageAction(version=application.version)
        )
    return application


def go_back(
    session: Session, user: UserRead, application_id: UUID, data: StageAction
) -> Application:
    application = _analyst_application(session, user, application_id, data.version)
    stage = current_stage(session, application.id)
    before = stage.stage_code if stage else ""
    opened = return_stage(session, application, user.id, data.note or "")
    assign_if_free(application, user)
    _record(session, user, application, "stage.returned", (before, opened.stage_code))
    session.commit()
    return application

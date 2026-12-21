from collections.abc import Sequence
from datetime import UTC, date, datetime, time, timedelta, timezone
from typing import Any
from uuid import uuid4

import sqlalchemy as sa
from alembic import op

revision: str = "0027"
down_revision: str | None = "0026"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

SATURDAY = 5
IN_WORK = ("in_review", "info_requested", "committee")

applications = sa.table(
    "applications",
    sa.column("id", sa.Uuid()),
    sa.column("status", sa.String()),
    sa.column("submitted_at", sa.DateTime(timezone=True)),
    sa.column("review_route", sa.JSON()),
)
history = sa.table(
    "application_status_history",
    sa.column("application_id", sa.Uuid()),
    sa.column("transition_code", sa.String()),
    sa.column("created_at", sa.DateTime(timezone=True)),
)
profiles = sa.table(
    "fund_profiles",
    sa.column("is_active", sa.Boolean()),
    sa.column("config", sa.JSON()),
)
stages = sa.table(
    "review_stages",
    sa.column("id", sa.Uuid()),
    sa.column("application_id", sa.Uuid()),
    sa.column("position", sa.Integer()),
    sa.column("stage_code", sa.String()),
    sa.column("started_at", sa.DateTime(timezone=True)),
    sa.column("due_at", sa.DateTime(timezone=True)),
    sa.column("paused_at", sa.DateTime(timezone=True)),
    sa.column("paused_working_days", sa.Integer()),
    sa.column("created_at", sa.DateTime(timezone=True)),
    sa.column("updated_at", sa.DateTime(timezone=True)),
)


def aware(moment: datetime) -> datetime:
    return moment if moment.tzinfo is not None else moment.replace(tzinfo=UTC)


def add_working_days(start: datetime, days: int, holidays: set[date], offset: int) -> datetime:
    zone = timezone(timedelta(hours=offset))
    day = aware(start).astimezone(zone).date()
    counted = 0
    while counted < days:
        day += timedelta(days=1)
        if day.weekday() < SATURDAY and day not in holidays:
            counted += 1
    return datetime.combine(day, time(23, 59, 59), tzinfo=zone).astimezone(UTC)


def last_transition(connection: sa.Connection, application_id: Any, code: str) -> datetime | None:
    moment = connection.execute(
        sa.select(history.c.created_at)
        .where(history.c.application_id == application_id, history.c.transition_code == code)
        .order_by(history.c.created_at.desc())
        .limit(1)
    ).scalar()
    return aware(moment) if moment is not None else None


def create_tables() -> None:
    op.create_table(
        "review_stages",
        sa.Column("application_id", sa.Uuid(), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("stage_code", sa.String(length=30), nullable=False),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("due_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("finished_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("paused_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("paused_working_days", sa.Integer(), nullable=False),
        sa.Column("outcome", sa.String(length=10), nullable=True),
        sa.Column("note", sa.Text(), nullable=True),
        sa.Column("started_by_id", sa.Uuid(), nullable=True),
        sa.Column("finished_by_id", sa.Uuid(), nullable=True),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "outcome IN ('passed', 'returned', 'closed')", name=op.f("ck_review_stages_outcome")
        ),
        sa.ForeignKeyConstraint(
            ["application_id"],
            ["applications.id"],
            name=op.f("fk_review_stages_application_id_applications"),
        ),
        sa.ForeignKeyConstraint(
            ["finished_by_id"], ["users.id"], name=op.f("fk_review_stages_finished_by_id_users")
        ),
        sa.ForeignKeyConstraint(
            ["started_by_id"], ["users.id"], name=op.f("fk_review_stages_started_by_id_users")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_review_stages")),
        sa.UniqueConstraint(
            "application_id", "position", name=op.f("uq_review_stages_application_id")
        ),
    )
    with op.batch_alter_table("review_stages", schema=None) as batch_op:
        batch_op.create_index(
            batch_op.f("ix_review_stages_application_id"), ["application_id"], unique=False
        )
    op.add_column("applications", sa.Column("review_route", sa.JSON(), nullable=True))


def fill_stages() -> None:
    connection = op.get_bind()
    config = connection.execute(
        sa.select(profiles.c.config).where(profiles.c.is_active.is_(True)).limit(1)
    ).scalar()
    if config is None:
        return
    route = config.get("review_route") or []
    if not route:
        return
    holidays = {date.fromisoformat(day) for day in config.get("holidays", [])}
    offset = int(config.get("utc_offset_hours", 6))
    connection.execute(
        sa.update(applications)
        .where(applications.c.submitted_at.is_not(None))
        .values(review_route=route)
    )
    last_review = next(stage for stage in reversed(route) if stage["status"] == "in_review")
    committee = next(stage for stage in route if stage["status"] == "committee")
    now = datetime.now(UTC)
    rows = connection.execute(
        sa.select(applications.c.id, applications.c.status, applications.c.submitted_at).where(
            applications.c.status.in_(IN_WORK)
        )
    ).all()
    for application_id, status, submitted_at in rows:
        if status == "committee":
            stage = committee
            started = last_transition(connection, application_id, "T06")
        else:
            stage = last_review
            started = last_transition(connection, application_id, "T03")
        started = started or (aware(submitted_at) if submitted_at else now)
        paused = (
            last_transition(connection, application_id, "T04")
            if status == "info_requested"
            else None
        )
        connection.execute(
            sa.insert(stages).values(
                id=uuid4(),
                application_id=application_id,
                position=1,
                stage_code=stage["code"],
                started_at=started,
                due_at=add_working_days(started, int(stage["working_days"]), holidays, offset),
                paused_at=paused,
                paused_working_days=0,
                created_at=now,
                updated_at=now,
            )
        )


def upgrade() -> None:
    create_tables()
    fill_stages()


def downgrade() -> None:
    with op.batch_alter_table("review_stages", schema=None) as batch_op:
        batch_op.drop_index(batch_op.f("ix_review_stages_application_id"))
    op.drop_table("review_stages")
    op.execute(sa.text("ALTER TABLE applications DROP COLUMN review_route"))

from typing import Literal

from alembic import context
from alembic.autogenerate.api import AutogenContext
from sqlalchemy import Connection

from app.core.config import get_settings
from app.core.db import UtcDateTime, create_db_engine
from app.models import metadata

config = context.config
database_url = config.get_main_option("sqlalchemy.url") or get_settings().database_url
target_metadata = metadata


def render_item(type_: str, obj: object, _: AutogenContext) -> str | Literal[False]:
    if type_ == "type" and isinstance(obj, UtcDateTime):
        return "sa.DateTime(timezone=True)"
    return False


def run_migrations_offline() -> None:
    context.configure(
        url=database_url,
        target_metadata=target_metadata,
        literal_binds=True,
        render_as_batch=True,
        render_item=render_item,
        dialect_opts={"paramstyle": "named"},
    )
    with context.begin_transaction():
        context.run_migrations()


def set_foreign_keys(connection: Connection, *, enabled: bool) -> None:
    if connection.dialect.name != "sqlite":
        return
    if enabled and connection.exec_driver_sql("PRAGMA foreign_key_check").first() is not None:
        msg = "the migration left broken references"
        raise RuntimeError(msg)
    connection.exec_driver_sql(f"PRAGMA foreign_keys={'ON' if enabled else 'OFF'}")
    connection.commit()


def run_migrations_online() -> None:
    engine = create_db_engine(database_url)
    with engine.connect() as connection:
        set_foreign_keys(connection, enabled=False)
        context.configure(
            connection=connection,
            target_metadata=target_metadata,
            render_as_batch=True,
            compare_type=True,
            render_item=render_item,
        )
        with context.begin_transaction():
            context.run_migrations()
        set_foreign_keys(connection, enabled=True)
    engine.dispose()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()

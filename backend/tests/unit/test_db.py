from collections.abc import Iterator
from datetime import UTC, datetime, timedelta, timezone
from pathlib import Path
from typing import Any, ClassVar

import pytest
from sqlalchemy import Engine, MetaData, String, select, text
from sqlalchemy.exc import StatementError
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column

from app.core.db import NAMING_CONVENTION, Base, create_db_engine


class ProbeBase(DeclarativeBase):
    metadata = MetaData(naming_convention=NAMING_CONVENTION)
    type_annotation_map: ClassVar[dict[Any, Any]] = Base.type_annotation_map


class Probe(ProbeBase):
    __tablename__ = "probe"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(10), unique=True)
    happened_at: Mapped[datetime]


@pytest.fixture
def engine(tmp_path: Path) -> Iterator[Engine]:
    engine = create_db_engine(f"sqlite:///{tmp_path / 'nested' / 'db.sqlite'}")
    ProbeBase.metadata.create_all(engine)
    yield engine
    engine.dispose()


def test_sqlite_connection_uses_required_pragmas(engine: Engine) -> None:
    with engine.connect() as connection:
        assert connection.execute(text("PRAGMA journal_mode")).scalar() == "wal"
        assert connection.execute(text("PRAGMA foreign_keys")).scalar() == 1
        assert connection.execute(text("PRAGMA busy_timeout")).scalar() == 5000


def test_many_requests_get_their_own_connections(engine: Engine) -> None:
    connections = [engine.connect() for _ in range(50)]
    try:
        assert {connection.execute(text("SELECT 1")).scalar() for connection in connections} == {1}
    finally:
        for connection in connections:
            connection.close()


def test_utc_datetime_is_stored_in_utc_and_read_back_aware(engine: Engine) -> None:
    bishkek = timezone(timedelta(hours=6))
    moment = datetime(2026, 12, 11, 18, 30, tzinfo=bishkek)

    with Session(engine) as session:
        session.add(Probe(id=1, name="a", happened_at=moment))
        session.commit()

    with Session(engine) as session:
        stored = session.scalars(select(Probe.happened_at)).one()

    assert stored == moment
    assert stored.tzinfo == UTC
    assert stored.hour == 12


def test_utc_datetime_rejects_naive_values(engine: Engine) -> None:
    with Session(engine) as session:
        naive = datetime.fromisoformat("2026-12-11T12:00:00")
        session.add(Probe(id=1, name="a", happened_at=naive))
        with pytest.raises(StatementError, match="timezone-aware"):
            session.commit()


def test_constraint_names_follow_the_convention() -> None:
    constraint_names = {
        constraint.name for constraint in ProbeBase.metadata.tables["probe"].constraints
    }

    assert constraint_names == {"pk_probe", "uq_probe_name"}

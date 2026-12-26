from collections.abc import Iterator
from datetime import date, datetime, timedelta
from uuid import UUID

from sqlalchemy import ColumnElement, Date, DateTime, Table, false, select, update
from sqlalchemy.orm import Session

from app.core.db import Base

NOT_STORY = frozenset({"jobs", "llm_calls"})


def _story_tables(application_id: UUID) -> Iterator[tuple[Table, ColumnElement[bool]]]:
    tables = Base.metadata.tables
    rounds = tables["voting_rounds"]
    yield tables["applications"], tables["applications"].c.id == application_id
    own_rounds = select(rounds.c.id).where(rounds.c.application_id == application_id)
    yield tables["votes"], tables["votes"].c.round_id.in_(own_rounds)
    for table in Base.metadata.sorted_tables:
        if "application_id" in table.c and table.name not in NOT_STORY:
            yield table, table.c.application_id == application_id


def move_back(session: Session, application_id: UUID, delta: timedelta) -> None:
    session.flush()
    for table, belongs in _story_tables(application_id):
        moments = [column for column in table.c if isinstance(column.type, Date | DateTime)]
        if not moments or "id" not in table.c:
            continue
        for row in session.execute(select(table.c.id, *moments).where(belongs)).all():
            values = {
                column.name: value - delta
                for column, value in zip(moments, row[1:], strict=True)
                if value is not None
            }
            session.execute(update(table).where(table.c.id == row[0]).values(values))
    session.commit()
    session.expire_all()


def read_notifications(session: Session, application_id: UUID) -> None:
    table = Base.metadata.tables["notifications"]
    session.execute(
        update(table)
        .where(table.c.application_id == application_id, table.c.is_read == false())
        .values(is_read=True)
    )
    session.commit()


def stamp(session: Session, table_name: str, row_id: UUID, **moments: date) -> None:
    table = Base.metadata.tables[table_name]
    session.execute(update(table).where(table.c.id == row_id).values(moments))
    session.commit()
    session.expire_all()


def stamp_contract(session: Session, contract_id: UUID, moment: datetime) -> None:
    approvals = Base.metadata.tables["contract_approvals"]
    session.execute(
        update(approvals).where(approvals.c.contract_id == contract_id).values(decided_at=moment)
    )
    stamp(session, "contracts", contract_id, created_at=moment)

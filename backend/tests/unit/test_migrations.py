from pathlib import Path

from alembic import command
from alembic.script import ScriptDirectory
from sqlalchemy import column, create_engine, insert, inspect, table, text

from tests.db import alembic_config
from tests.factories import BISHKEK_REGION_ID


def test_upgrade_matches_models_and_downgrade_runs_cleanly(tmp_path: Path) -> None:
    database_url = f"sqlite:///{tmp_path / 'migrations.db'}"
    config = alembic_config(database_url)
    head = ScriptDirectory.from_config(config).get_current_head()

    command.upgrade(config, "head")
    command.check(config)
    engine = create_engine(database_url)
    with engine.connect() as connection:
        version = connection.execute(text("SELECT version_num FROM alembic_version")).scalar()
    assert version == head
    assert {"users", "organizations"} <= set(inspect(engine).get_table_names())

    command.downgrade(config, "base")
    assert set(inspect(engine).get_table_names()) == {"alembic_version"}
    engine.dispose()


def test_companies_without_a_region_get_bishkek(tmp_path: Path) -> None:
    database_url = f"sqlite:///{tmp_path / 'region.db'}"
    config = alembic_config(database_url)
    command.upgrade(config, "0006")
    engine = create_engine(database_url)
    old_company = {
        "id": "0123456789abcdef0123456789abcdef",
        "legal_name": "Old LLC",
        "legal_form": "llc",
        "inn": "01234567890123",
        "registration_date": "2019-03-14",
        "country_code": "KG",
        "address": "Bishkek, 1",
        "director_full_name": "Old Director",
        "contact_phone": "+996555000111",
        "contact_email": "old@example.test",
        "employees_count": 3,
        "created_at": "2026-01-01 00:00:00",
        "updated_at": "2026-01-01 00:00:00",
    }
    organizations = table("organizations", *(column(name) for name in old_company))
    with engine.begin() as connection:
        connection.execute(insert(organizations).values(old_company))

    command.upgrade(config, "head")

    with engine.connect() as connection:
        region = connection.execute(text("SELECT region_id FROM organizations")).scalar()
    assert region == BISHKEK_REGION_ID.hex
    assert not next(
        column
        for column in inspect(engine).get_columns("organizations")
        if column["name"] == "region_id"
    )["nullable"]
    engine.dispose()

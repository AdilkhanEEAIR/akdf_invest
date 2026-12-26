import json
from pathlib import Path
from typing import Any

from alembic import command
from alembic.script import ScriptDirectory
from sqlalchemy import column, create_engine, insert, inspect, table, text

from app.modules.rules.schemas import FundProfileConfig, default_review_route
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


def test_investment_limits_keep_what_the_administrator_changed(tmp_path: Path) -> None:
    database_url = f"sqlite:///{tmp_path / 'limits.db'}"
    config = alembic_config(database_url)
    command.upgrade(config, "0022")
    engine = create_engine(database_url)
    own_rule = {
        "code": "R-007",
        "kind": "number_max",
        "severity": "warning",
        "inputs": ["investment_term_months"],
        "parameter": "long_term_months",
        "enabled": True,
    }

    def read() -> tuple[int, dict[str, Any]]:
        with engine.connect() as connection:
            version, raw = connection.execute(
                text("SELECT version, config FROM fund_profiles WHERE code = 'default'")
            ).one()
        return version, json.loads(raw)

    version, before = read()
    before["parameters"] |= {"max_investment_amount": 5_000_000, "long_term_months": 70}
    before["rules"].append(own_rule)
    with engine.begin() as connection:
        connection.execute(
            text("UPDATE fund_profiles SET config = :config"), {"config": json.dumps(before)}
        )

    command.upgrade(config, "0023")
    upgraded_version, after = read()
    command.downgrade(config, "0022")
    restored_version, restored = read()
    engine.dispose()

    assert upgraded_version == version + 1
    assert [rule["code"] for rule in after["rules"]][-3:] == ["R-007", "R-008", "R-009"]
    assert next(rule for rule in after["rules"] if rule["code"] == "R-007") == own_rule
    assert after["parameters"]["max_investment_amount"] == 5_000_000
    assert after["parameters"]["min_own_contribution_percent"] == 51
    assert "min_investment_amount" not in after["parameters"]
    assert restored_version == version
    assert restored["rules"] == before["rules"]


def test_published_sectors_keep_names_changed_by_the_administrator(tmp_path: Path) -> None:
    database_url = f"sqlite:///{tmp_path / 'sectors.db'}"
    config = alembic_config(database_url)
    command.upgrade(config, "0023")
    engine = create_engine(database_url)
    with engine.begin() as connection:
        connection.execute(text("UPDATE sectors SET name_ru = 'Ткани' WHERE code = 'textile'"))

    def names() -> dict[str, str]:
        with engine.connect() as connection:
            rows = connection.execute(text("SELECT code, name_ru FROM sectors")).all()
        return {row.code: row.name_ru for row in rows}

    before = names()
    command.upgrade(config, "0024")
    after = names()
    command.downgrade(config, "0023")
    restored = names()
    engine.dispose()

    assert len(after) == 20
    assert after["textile"] == "Ткани"
    assert after["construction"] == "Жилищное строительство"
    assert restored == before


def test_conditions_text_keeps_items_changed_by_the_administrator(tmp_path: Path) -> None:
    database_url = f"sqlite:///{tmp_path / 'texts.db'}"
    config = alembic_config(database_url)
    command.upgrade(config, "0024")
    engine = create_engine(database_url)

    def read() -> tuple[int, dict[str, Any]]:
        with engine.connect() as connection:
            version, raw = connection.execute(
                text("SELECT version, rules_text FROM fund_profiles WHERE code = 'default'")
            ).one()
        return version, json.loads(raw)

    version, before = read()
    before["en"] = [
        {**item, "body": "Our own list."} if item["id"] == "sectors" else item
        for item in before["en"]
    ]
    with engine.begin() as connection:
        connection.execute(
            text("UPDATE fund_profiles SET rules_text = :texts"), {"texts": json.dumps(before)}
        )

    command.upgrade(config, "0025")
    upgraded_version, after = read()
    command.downgrade(config, "0024")
    restored_version, restored = read()
    engine.dispose()

    ru_ids = [item["id"] for item in after["ru"]]
    assert upgraded_version == version + 1
    assert ru_ids[:4] == ["financing", "share", "amount", "contribution"]
    assert "200\u00a0000" in next(item["body"] for item in after["ru"] if item["id"] == "amount")
    assert "транспорт" in next(item["body"] for item in after["ru"] if item["id"] == "sectors")
    assert next(item["body"] for item in after["en"] if item["id"] == "sectors") == "Our own list."
    assert restored_version == version
    assert restored == before


def test_review_route_is_added_without_touching_saved_values(tmp_path: Path) -> None:
    database_url = f"sqlite:///{tmp_path / 'route.db'}"
    config = alembic_config(database_url)
    command.upgrade(config, "0025")
    engine = create_engine(database_url)

    def read() -> tuple[int, dict[str, Any]]:
        with engine.connect() as connection:
            version, raw = connection.execute(
                text("SELECT version, config FROM fund_profiles WHERE code = 'default'")
            ).one()
        return version, json.loads(raw)

    version, before = read()
    before["holidays"] = ["2027-03-08"]
    with engine.begin() as connection:
        connection.execute(
            text("UPDATE fund_profiles SET config = :config"), {"config": json.dumps(before)}
        )

    command.upgrade(config, "0026")
    upgraded_version, after = read()
    command.downgrade(config, "0025")
    restored_version, restored = read()
    engine.dispose()

    assert upgraded_version == version + 1
    assert [stage["code"] for stage in after["review_route"]] == [
        "screening",
        "concept",
        "appraisal",
        "committee",
    ]
    assert after["holidays"] == ["2027-03-08"]
    assert after["utc_offset_hours"] == 6
    assert restored_version == version
    assert restored == before


def test_default_route_file_matches_the_schema_default() -> None:
    data = json.loads(
        (Path(__file__).resolve().parents[2] / "alembic/data/0026_review_route.json").read_text(
            encoding="utf-8"
        )
    )

    assert data["review_route"] == [stage.model_dump() for stage in default_review_route()]
    assert FundProfileConfig.model_fields["utc_offset_hours"].default == data["utc_offset_hours"]
    assert data["holidays"] == []


def test_the_expert_role_keeps_users_and_everything_that_points_to_them(tmp_path: Path) -> None:
    database_url = f"sqlite:///{tmp_path / 'experts.db'}"
    config = alembic_config(database_url)
    command.upgrade(config, "0040")
    engine = create_engine(database_url)
    user_id = "0123456789abcdef0123456789abcdef"
    moment = "2026-01-01 00:00:00"
    with engine.begin() as connection:
        connection.execute(
            text(
                "INSERT INTO users (id, email, password_hash, full_name, role, locale, is_active,"
                " created_at, updated_at) VALUES (:id, 'a@example.test', 'x', 'Анна', 'analyst',"
                " 'ru', 1, :now, :now)"
            ),
            {"id": user_id, "now": moment},
        )
        connection.execute(
            text(
                "INSERT INTO notifications (id, user_id, type, params, is_read, created_at)"
                " VALUES (:id, :id, 'application.submitted', '{}', 0, :now)"
            ),
            {"id": user_id, "now": moment},
        )

    command.upgrade(config, "0041")

    with engine.connect() as connection:
        assert connection.execute(text("SELECT role, expertise FROM users")).one() == (
            "analyst",
            None,
        )
        assert connection.execute(text("SELECT user_id FROM notifications")).scalar() == user_id
        assert connection.execute(text("PRAGMA foreign_key_check")).first() is None
    engine.dispose()

import hashlib
import json
import sqlite3
import zipfile
from contextlib import closing
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest

from app.core.backup import KEEP, BackupError, Source, make_backup, restore_backup

NOW = datetime(2026, 12, 26, 10, 0, tzinfo=UTC)


def add_row(path: Path, name: str) -> None:
    with closing(sqlite3.connect(path)) as database:
        database.execute("CREATE TABLE IF NOT EXISTS companies (name TEXT)")
        database.execute("INSERT INTO companies VALUES (?)", (name,))
        database.commit()


def rows(path: Path) -> list[str]:
    with closing(sqlite3.connect(path)) as database:
        return [row[0] for row in database.execute("SELECT name FROM companies ORDER BY name")]


@pytest.fixture
def source(tmp_path: Path) -> Source:
    database = tmp_path / "live" / "akdf.db"
    storage, models = tmp_path / "live" / "files", tmp_path / "live" / "models"
    (storage / "a1").mkdir(parents=True)
    models.mkdir()
    (storage / "a1" / "План.pdf").write_bytes(b"%PDF plan")
    (models / "risk.bin").write_bytes(b"model")
    add_row(database, "Ала-Тоо")
    with closing(sqlite3.connect(database)) as connection:
        connection.execute("PRAGMA journal_mode=WAL")
        connection.execute("CREATE TABLE alembic_version (version_num TEXT)")
        connection.execute("INSERT INTO alembic_version VALUES ('0058_test')")
        connection.commit()
    return Source(f"sqlite:///{database.as_posix()}", storage, models)


def live_database(source: Source) -> Path:
    return Path(source.database_url.removeprefix("sqlite:///"))


def rewrite(archive: Path, change: dict[str, bytes], *, trust: bool = False) -> None:
    with zipfile.ZipFile(archive) as packed:
        content = {name: packed.read(name) for name in packed.namelist()}
    content.update(change)
    if trust:
        manifest = json.loads(content["manifest.json"])
        manifest["files"] = [
            {"path": name, "size": len(data), "sha256": hashlib.sha256(data).hexdigest()}
            for name, data in content.items()
            if name != "manifest.json"
        ]
        content["manifest.json"] = json.dumps(manifest).encode()
    with zipfile.ZipFile(archive, "w") as packed:
        for name, data in content.items():
            packed.writestr(name, data)
    archive.with_name(f"{archive.name}.sha256").unlink()


def test_a_backup_returns_everything(source: Source, tmp_path: Path) -> None:
    with closing(sqlite3.connect(live_database(source))) as writer:
        writer.execute("INSERT INTO companies VALUES ('Не сохранена')")
        report = make_backup(source, tmp_path / "copies", NOW)
        writer.rollback()
    add_row(live_database(source), "После копии")

    restored = restore_backup(report.archive, tmp_path / "back")

    assert report.archive.name == "akdf-20261226-100000.zip"
    assert report.files == 3
    assert restored.sum_checked
    assert restored.migration == "0058_test"
    assert rows(tmp_path / "back" / "database.db") == ["Ала-Тоо"]
    assert (restored.storage / "a1" / "План.pdf").read_bytes() == b"%PDF plan"
    assert (restored.models / "risk.bin").read_bytes() == b"model"
    assert restored.database_url.endswith("/back/database.db")


def test_only_the_last_backups_are_kept(source: Source, tmp_path: Path) -> None:
    copies = tmp_path / "copies"
    copies.mkdir()
    (copies / "akdf-notes.zip").write_text("mine", encoding="utf-8")

    for day in range(KEEP + 2):
        make_backup(source, copies, NOW + timedelta(days=day))

    names = sorted(path.name for path in copies.iterdir())
    assert len(names) == KEEP * 2 + 1
    assert "akdf-notes.zip" in names
    assert "akdf-20261226-100000.zip" not in names
    assert "akdf-20261226-100000.zip.sha256" not in names


def test_a_changed_archive_is_refused(source: Source, tmp_path: Path) -> None:
    archive = make_backup(source, tmp_path / "copies", NOW).archive
    content = bytearray(archive.read_bytes())
    content[len(content) // 2] ^= 0xFF
    archive.write_bytes(content)

    with pytest.raises(BackupError, match="checksum"):
        restore_backup(archive, tmp_path / "back")
    assert not (tmp_path / "back").exists()


def test_a_changed_file_is_found_without_the_archive_sum(source: Source, tmp_path: Path) -> None:
    archive = make_backup(source, tmp_path / "copies", NOW).archive
    rewrite(archive, {"storage/a1/План.pdf": b"%PDF fake"})
    back = tmp_path / "back"
    back.mkdir()

    with pytest.raises(BackupError, match="damaged"):
        restore_backup(archive, back)
    assert list(back.iterdir()) == []


@pytest.mark.parametrize(
    "name", ["../evil.txt", "storage/../../evil.txt", "/evil.txt", "C:/evil.txt", "evil.txt"]
)
def test_paths_outside_the_folder_are_refused(source: Source, tmp_path: Path, name: str) -> None:
    archive = make_backup(source, tmp_path / "copies", NOW).archive
    rewrite(archive, {name: b"evil"}, trust=True)

    with pytest.raises(BackupError, match="paths"):
        restore_backup(archive, tmp_path / "back")
    assert not (tmp_path / "evil.txt").exists()


def test_a_broken_database_is_refused(source: Source, tmp_path: Path) -> None:
    archive = make_backup(source, tmp_path / "copies", NOW).archive
    rewrite(archive, {"database.db": b"not a database" * 100}, trust=True)

    with pytest.raises(BackupError, match="database"):
        restore_backup(archive, tmp_path / "back")


def test_a_folder_with_files_is_never_overwritten(source: Source, tmp_path: Path) -> None:
    archive = make_backup(source, tmp_path / "copies", NOW).archive

    with pytest.raises(BackupError, match="empty"):
        restore_backup(archive, source.storage)
    assert (source.storage / "a1" / "План.pdf").exists()


def test_a_foreign_file_is_refused(tmp_path: Path) -> None:
    text = tmp_path / "text.zip"
    text.write_text("hello", encoding="utf-8")
    foreign = tmp_path / "foreign.zip"
    with zipfile.ZipFile(foreign, "w") as packed:
        packed.writestr("readme.txt", "hello")

    for path in (text, foreign, tmp_path / "missing.zip"):
        with pytest.raises(BackupError):
            restore_backup(path, tmp_path / "back")


def test_backups_stay_outside_the_storage(source: Source) -> None:
    with pytest.raises(BackupError, match="outside"):
        make_backup(source, source.storage / "copies", NOW)


@pytest.mark.parametrize(
    ("url", "text"),
    [
        ("postgresql+psycopg://user@host/akdf", "pg_dump"),
        ("sqlite:///:memory:", "memory"),
        ("sqlite:///./missing/akdf.db", "No database"),
    ],
)
def test_other_databases_are_refused(tmp_path: Path, url: str, text: str) -> None:
    with pytest.raises(BackupError, match=text):
        make_backup(Source(url, tmp_path / "s", tmp_path / "m"), tmp_path / "copies", NOW)

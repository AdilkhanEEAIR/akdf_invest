import hashlib
import json
import re
import shutil
import sqlite3
import tempfile
import zipfile
from collections.abc import Iterator
from contextlib import closing
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path, PurePosixPath
from typing import IO

from pydantic import BaseModel, ValidationError
from sqlalchemy.engine import make_url

DATABASE = "database.db"
STORAGE = "storage"
MODELS = "models"
MANIFEST = "manifest.json"
KEEP = 14
CHUNK = 1024 * 1024
MAX_MANIFEST_BYTES = 64 * CHUNK
ARCHIVE_NAME = re.compile(r"akdf-\d{8}-\d{6}\.zip")


class BackupError(Exception):
    pass


class FileRecord(BaseModel):
    path: str
    size: int
    sha256: str


class Manifest(BaseModel):
    created_at: datetime
    migration: str | None
    files: list[FileRecord]


@dataclass(frozen=True, slots=True)
class Source:
    database_url: str
    storage: Path
    models: Path


@dataclass(frozen=True, slots=True)
class BackupReport:
    archive: Path
    files: int
    removed: int


@dataclass(frozen=True, slots=True)
class RestoreReport:
    database_url: str
    storage: Path
    models: Path
    migration: str | None
    sum_checked: bool


def database_path(url: str) -> Path:
    parsed = make_url(url)
    if parsed.get_backend_name() != "sqlite":
        raise BackupError("This command copies SQLite only. For PostgreSQL use pg_dump")
    if not parsed.database or parsed.database == ":memory:":
        raise BackupError("The database lives in memory, there is nothing to copy")
    return Path(parsed.database)


def make_backup(source: Source, folder: Path, now: datetime) -> BackupReport:
    database = database_path(source.database_url)
    if not database.is_file():
        raise BackupError(f"No database at {database}")
    target = folder.resolve()
    for kept in (source.storage, source.models):
        if target.is_relative_to(kept.resolve()):
            raise BackupError(f"Keep backups outside {kept}")
    target.mkdir(parents=True, exist_ok=True)
    archive = target / f"akdf-{now:%Y%m%d-%H%M%S}.zip"
    if archive.exists():
        raise BackupError(f"{archive} already exists")
    draft = archive.with_suffix(".part")
    try:
        with tempfile.TemporaryDirectory(dir=target, prefix=".akdf-") as workspace:
            copy = Path(workspace) / DATABASE
            migration = _copy_database(database, copy)
            files = _pack(draft, copy, source, (now, migration))
        _sum_file(archive).write_text(f"{_sha256(draft)}  {archive.name}\n", encoding="utf-8")
        draft.replace(archive)
    finally:
        draft.unlink(missing_ok=True)
        if not archive.exists():
            _sum_file(archive).unlink(missing_ok=True)
    return BackupReport(archive, files, _remove_old(target))


def restore_backup(archive: Path, folder: Path) -> RestoreReport:
    if not archive.is_file():
        raise BackupError(f"No file {archive}")
    target = folder.resolve()
    if target.exists() and (not target.is_dir() or any(target.iterdir())):
        raise BackupError(f"{folder} is not an empty folder")
    sum_checked = _check_sum(archive)
    existed = target.exists()
    try:
        manifest = _unpack(archive, target)
        _check_database(target / DATABASE)
        (target / STORAGE).mkdir(exist_ok=True)
        (target / MODELS).mkdir(exist_ok=True)
    except BackupError:
        _clear(target, keep_folder=existed)
        raise
    except (OSError, RuntimeError, zipfile.BadZipFile) as error:
        _clear(target, keep_folder=existed)
        raise BackupError(f"The backup cannot be read: {error}") from error
    return RestoreReport(
        database_url=f"sqlite:///{(target / DATABASE).as_posix()}",
        storage=target / STORAGE,
        models=target / MODELS,
        migration=manifest.migration,
        sum_checked=sum_checked,
    )


def _copy_database(source: Path, target: Path) -> str | None:
    with closing(sqlite3.connect(source)) as live, closing(sqlite3.connect(target)) as copy:
        live.backup(copy)
        copy.execute("PRAGMA journal_mode=DELETE")
        known = copy.execute(
            "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'alembic_version'"
        ).fetchone()
        row = copy.execute("SELECT version_num FROM alembic_version").fetchone() if known else None
    return str(row[0]) if row else None


def _pack(draft: Path, database: Path, source: Source, made: tuple[datetime, str | None]) -> int:
    records: list[FileRecord] = []
    with zipfile.ZipFile(draft, "w", zipfile.ZIP_DEFLATED) as archive:
        for path, name in _content(database, source):
            try:
                content = path.open("rb")
            except FileNotFoundError:
                continue
            with content, archive.open(name, "w", force_zip64=True) as packed:
                records.append(_copy_stream(content, packed, name))
        created_at, migration = made
        manifest = Manifest(created_at=created_at, migration=migration, files=records)
        archive.writestr(MANIFEST, manifest.model_dump_json(indent=2))
    return len(records)


def _content(database: Path, source: Source) -> Iterator[tuple[Path, str]]:
    yield database, DATABASE
    for folder, name in ((source.storage, STORAGE), (source.models, MODELS)):
        if not folder.is_dir():
            continue
        for path in sorted(folder.rglob("*")):
            if path.is_file() and not path.is_symlink():
                yield path, f"{name}/{path.relative_to(folder).as_posix()}"


def _copy_stream(source: IO[bytes], target: IO[bytes], name: str) -> FileRecord:
    digest = hashlib.sha256()
    size = 0
    while chunk := source.read(CHUNK):
        digest.update(chunk)
        size += len(chunk)
        target.write(chunk)
    return FileRecord(path=name, size=size, sha256=digest.hexdigest())


def _sha256(path: Path) -> str:
    with path.open("rb") as content:
        return hashlib.file_digest(content, "sha256").hexdigest()


def _sum_file(archive: Path) -> Path:
    return archive.with_name(f"{archive.name}.sha256")


def _remove_old(folder: Path) -> int:
    archives = sorted(path for path in folder.iterdir() if ARCHIVE_NAME.fullmatch(path.name))
    old = archives[:-KEEP]
    for path in old:
        path.unlink()
        _sum_file(path).unlink(missing_ok=True)
    return len(old)


def _check_sum(archive: Path) -> bool:
    expected = _sum_file(archive)
    if not expected.is_file():
        return False
    if expected.read_text(encoding="utf-8").split()[:1] != [_sha256(archive)]:
        raise BackupError("The backup is damaged: its checksum does not match")
    return True


def _read_manifest(archive: zipfile.ZipFile) -> Manifest:
    try:
        info = archive.getinfo(MANIFEST)
        if info.file_size > MAX_MANIFEST_BYTES:
            raise BackupError("The backup is damaged: the list of files is too large")
        return Manifest.model_validate(json.loads(archive.read(info)))
    except (KeyError, ValueError, ValidationError) as error:
        raise BackupError("This is not a backup of the system: no list of files") from error


def _is_safe(name: str) -> bool:
    parts = PurePosixPath(name).parts
    if "\\" in name or ":" in name or "\0" in name or name != "/".join(parts):
        return False
    if any(part in {"..", ".", "/"} for part in parts):
        return False
    return name == DATABASE or (len(parts) > 1 and parts[0] in {STORAGE, MODELS})


def _unpack(path: Path, target: Path) -> Manifest:
    with zipfile.ZipFile(path) as archive:
        manifest = _read_manifest(archive)
        names = [info.filename for info in archive.infolist() if info.filename != MANIFEST]
        listed = [record.path for record in manifest.files]
        if sorted(names) != sorted(listed) or len(set(listed)) != len(listed):
            raise BackupError("The backup is damaged: files do not match the list")
        if DATABASE not in listed or not all(map(_is_safe, listed)):
            raise BackupError("The backup is damaged: wrong file paths")
        for record in manifest.files:
            _unpack_file(archive, record, target)
    return manifest


def _unpack_file(archive: zipfile.ZipFile, record: FileRecord, target: Path) -> None:
    if archive.getinfo(record.path).file_size != record.size:
        raise BackupError(f"The backup is damaged: {record.path}")
    destination = target.joinpath(*PurePosixPath(record.path).parts)
    destination.parent.mkdir(parents=True, exist_ok=True)
    with archive.open(record.path) as packed, destination.open("xb") as unpacked:
        written = _copy_stream(packed, unpacked, record.path)
    if written != record:
        raise BackupError(f"The backup is damaged: {record.path}")


def _check_database(path: Path) -> None:
    try:
        with closing(sqlite3.connect(path)) as database:
            result = database.execute("PRAGMA integrity_check").fetchone()
    except sqlite3.DatabaseError as error:
        raise BackupError("The database in the backup is damaged") from error
    if result != ("ok",):
        raise BackupError("The database in the backup is damaged")


def _clear(folder: Path, *, keep_folder: bool) -> None:
    if not folder.exists():
        return
    if not keep_folder:
        shutil.rmtree(folder)
        return
    for path in folder.iterdir():
        if path.is_dir():
            shutil.rmtree(path)
        else:
            path.unlink()

from dataclasses import dataclass
from pathlib import Path
from uuid import UUID

from pydantic import BaseModel, ConfigDict
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.core.storage import FileStorage
from app.modules.documents.public import check_proof, clean_filename
from app.modules.portfolio.access import visible_project
from app.modules.portfolio.models import PortfolioProject, ProjectFile
from app.modules.users.public import UserRead


@dataclass(frozen=True)
class Upload:
    filename: str | None
    content: bytes


@dataclass(frozen=True)
class ProjectContext:
    user: UserRead
    session: Session
    storage: FileStorage


class FileRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    filename: str
    mime_type: str
    size_bytes: int


@dataclass(frozen=True)
class StoredFile:
    path: Path
    filename: str
    mime_type: str


def save_file(context: ProjectContext, project: PortfolioProject, upload: Upload) -> ProjectFile:
    name = clean_filename(upload.filename)
    file = ProjectFile(
        project_id=project.id,
        filename=name,
        mime_type=check_proof(name, upload.content),
        size_bytes=len(upload.content),
        storage_key=context.storage.save(upload.content),
        uploaded_by_id=context.user.id,
    )
    context.session.add(file)
    context.session.flush()
    return file


def read_file(session: Session, file_id: UUID | None) -> FileRead | None:
    file = session.get(ProjectFile, file_id) if file_id else None
    return FileRead.model_validate(file) if file else None


def stored_file(context: ProjectContext, file_id: UUID) -> StoredFile:
    file = context.session.get(ProjectFile, file_id)
    if file is None:
        raise AppError("resource.not_found", 404)
    visible_project(context.session, context.user, file.project_id)
    return StoredFile(context.storage.path_for(file.storage_key), file.filename, file.mime_type)

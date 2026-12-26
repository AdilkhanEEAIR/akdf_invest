from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Response, status

from app.core.config import Settings, get_app_settings
from app.core.storage import FileStorage
from app.modules.auth.public import CurrentUser
from app.modules.reports.packs import (
    PackFormat,
    PackList,
    PackRead,
    PackWrite,
    list_packs,
    make_pack,
    pack_file,
)
from app.modules.reports.router import DbSession

router = APIRouter(prefix="/overview/packs", tags=["overview"])


def _storage(settings: Annotated[Settings, Depends(get_app_settings)]) -> FileStorage:
    return FileStorage(settings.storage_dir)


Storage = Annotated[FileStorage, Depends(_storage)]


@router.get("")
def packs(user: CurrentUser, session: DbSession) -> PackList:
    return list_packs(session, user)


@router.post("", status_code=status.HTTP_201_CREATED)
def create_pack(
    body: PackWrite, user: CurrentUser, session: DbSession, storage: Storage
) -> PackRead:
    return make_pack(session, user, storage, body)


@router.get("/{pack_id}/{kind}")
def download_pack(
    pack_id: UUID, kind: PackFormat, user: CurrentUser, session: DbSession, storage: Storage
) -> Response:
    file = pack_file(session, user, storage, (pack_id, kind))
    return Response(
        file.content,
        media_type=file.media_type,
        headers={
            "Content-Disposition": f'attachment; filename="{file.filename}"',
            "X-Content-Type-Options": "nosniff",
        },
    )

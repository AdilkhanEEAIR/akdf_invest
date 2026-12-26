from datetime import date
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.core.config import Settings, get_app_settings
from app.core.db import get_session
from app.core.storage import FileStorage
from app.modules.auth.public import CurrentUser
from app.modules.contracts import lifecycle, reading
from app.modules.contracts.reading import ContractList, ContractRead
from app.modules.documents.public import read_limited

router = APIRouter(tags=["contracts"])

DbSession = Annotated[Session, Depends(get_session)]


def _storage(settings: Annotated[Settings, Depends(get_app_settings)]) -> FileStorage:
    return FileStorage(settings.storage_dir)


Storage = Annotated[FileStorage, Depends(_storage)]


async def _scan(
    file: Annotated[UploadFile, File()], signed_on: Annotated[date, Form()]
) -> lifecycle.SignedScan:
    return lifecycle.SignedScan(signed_on, file.filename, await read_limited(file))


def _send(found: lifecycle.ContractFile) -> FileResponse:
    return FileResponse(
        found.path,
        media_type=found.mime_type,
        filename=found.filename,
        headers={"X-Content-Type-Options": "nosniff"},
    )


@router.get("/portfolio/projects/{project_id}/contracts")
def list_contracts(project_id: UUID, user: CurrentUser, session: DbSession) -> ContractList:
    return reading.list_contracts(session, user, project_id)


@router.post("/contracts/{contract_id}/cancel")
def cancel_contract(contract_id: UUID, user: CurrentUser, session: DbSession) -> ContractRead:
    return lifecycle.cancel_contract(session, user, contract_id)


@router.post("/contracts/{contract_id}/sign")
def sign_contract(
    contract_id: UUID,
    scan: Annotated[lifecycle.SignedScan, Depends(_scan)],
    user: CurrentUser,
    session: DbSession,
    storage: Storage,
) -> ContractRead:
    return lifecycle.sign_contract(session, user, contract_id, storage, scan)


@router.get("/contracts/{contract_id}/file")
def contract_file(
    contract_id: UUID, user: CurrentUser, session: DbSession, storage: Storage
) -> FileResponse:
    return _send(lifecycle.contract_file(session, user, contract_id, storage))


@router.get("/contracts/{contract_id}/scan")
def contract_scan(
    contract_id: UUID, user: CurrentUser, session: DbSession, storage: Storage
) -> FileResponse:
    return _send(lifecycle.contract_scan(session, user, contract_id, storage))

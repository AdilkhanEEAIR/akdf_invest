from dataclasses import dataclass, field
from datetime import datetime
from uuid import UUID

from sqlalchemy.orm import Session

from app.core.i18n.translator import Locale
from app.modules.documents.checklist import item_versions, items_with_requirements
from app.modules.documents.models import ItemStatus, RequiredFor


@dataclass(frozen=True)
class AcceptedFile:
    code: str
    name: str
    filename: str
    version: int
    uploaded_at: datetime
    sha256: str
    storage_key: str


@dataclass
class AcceptedFiles:
    files: list[AcceptedFile] = field(default_factory=list)
    left_out: list[str] = field(default_factory=list)


def accepted_files(session: Session, application_id: UUID, locale: Locale) -> AcceptedFiles:
    found = AcceptedFiles()
    for item, requirement in items_with_requirements(session, application_id):
        name = str(getattr(requirement, f"name_{locale}"))
        versions = item_versions(session, item.id)
        if item.status != ItemStatus.ACCEPTED or not versions:
            if versions or requirement.required_for != RequiredFor.OPTIONAL:
                found.left_out.append(name)
            continue
        latest = versions[0]
        found.files.append(
            AcceptedFile(
                code=requirement.code,
                name=name,
                filename=latest.original_filename,
                version=latest.version_no,
                uploaded_at=latest.created_at,
                sha256=latest.sha256,
                storage_key=latest.storage_key,
            )
        )
    return found

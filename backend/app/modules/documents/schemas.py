from datetime import datetime
from typing import Annotated
from uuid import UUID

from pydantic import AfterValidator, BaseModel, ConfigDict

from app.modules.documents.models import DocumentKind, ScanStatus, TextStatus
from app.modules.documents.scanning import effective


class DocumentRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    application_id: UUID
    kind: DocumentKind
    original_filename: str
    mime_type: str
    size_bytes: int
    text_status: TextStatus
    text_error: str | None
    page_count: int | None
    created_at: datetime
    item_id: UUID | None = None
    version_no: int = 1
    scan_status: Annotated[ScanStatus, AfterValidator(effective)] = ScanStatus.OFF

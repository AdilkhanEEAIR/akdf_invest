import io
import re
import zipfile
from dataclasses import dataclass

from fastapi import UploadFile

from app.core.errors import AppError
from app.modules.documents.models import DocumentKind

MB = 1024 * 1024
MAX_UPLOAD_BYTES = 20 * MB
MAX_XLSX_UNPACKED_BYTES = 50 * MB
PDF = "application/pdf"
XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


@dataclass(frozen=True)
class KindRule:
    extensions: frozenset[str]
    max_bytes: int


RULES: dict[DocumentKind, KindRule] = {
    DocumentKind.BUSINESS_PLAN: KindRule(frozenset({".pdf"}), 20 * MB),
    DocumentKind.FINANCIAL_MODEL: KindRule(frozenset({".pdf", ".xlsx"}), 10 * MB),
    DocumentKind.REGISTRATION_CERTIFICATE: KindRule(frozenset({".pdf"}), 10 * MB),
    DocumentKind.CHARTER: KindRule(frozenset({".pdf"}), 10 * MB),
    DocumentKind.OTHER: KindRule(frozenset({".pdf", ".xlsx"}), 10 * MB),
}

CHUNK_BYTES = MB
PROOF_SIGNATURES = {
    ".pdf": (b"%PDF-", PDF),
    ".jpg": (b"\xff\xd8\xff", "image/jpeg"),
    ".jpeg": (b"\xff\xd8\xff", "image/jpeg"),
    ".png": (b"\x89PNG\r\n\x1a\n", "image/png"),
}
CONTROL_CHARACTERS = re.compile(r"[\x00-\x1f\x7f]")


def clean_filename(name: str | None) -> str:
    base = re.split(r"[\\/]", name or "")[-1]
    cleaned = CONTROL_CHARACTERS.sub("", base).strip()
    return cleaned[-255:] or "file"


def _not_allowed() -> AppError:
    return AppError("document.type_not_allowed", 415)


def extension_of(filename: str) -> str:
    dot = filename.rfind(".")
    return filename[dot:].lower() if dot > 0 else ""


def _check_xlsx(content: bytes) -> None:
    try:
        with zipfile.ZipFile(io.BytesIO(content)) as archive:
            entries = archive.infolist()
    except zipfile.BadZipFile as error:
        raise _not_allowed() from error
    names = {entry.filename for entry in entries}
    if "[Content_Types].xml" not in names or not any(name.startswith("xl/") for name in names):
        raise _not_allowed()
    if any(name.endswith("vbaProject.bin") for name in names):
        raise _not_allowed()
    if sum(entry.file_size for entry in entries) > MAX_XLSX_UNPACKED_BYTES:
        raise AppError("document.too_large", 413)


def check_file(kind: DocumentKind, filename: str, content: bytes) -> str:
    rule = RULES[kind]
    extension = extension_of(filename)
    if extension not in rule.extensions:
        raise _not_allowed()
    if len(content) > rule.max_bytes:
        raise AppError("document.too_large", 413)
    if extension == ".pdf":
        if not content.startswith(b"%PDF-"):
            raise _not_allowed()
        return PDF
    _check_xlsx(content)
    return XLSX


def check_proof(filename: str, content: bytes, max_bytes: int = MAX_UPLOAD_BYTES) -> str:
    known = PROOF_SIGNATURES.get(extension_of(filename))
    if known is None:
        raise _not_allowed()
    signature, mime_type = known
    if len(content) > max_bytes:
        raise AppError("document.too_large", 413)
    if not content.startswith(signature):
        raise _not_allowed()
    return mime_type


async def read_limited(upload: UploadFile) -> bytes:
    chunks: list[bytes] = []
    total = 0
    while chunk := await upload.read(CHUNK_BYTES):
        total += len(chunk)
        if total > MAX_UPLOAD_BYTES:
            raise AppError("document.too_large", 413)
        chunks.append(chunk)
    return b"".join(chunks)

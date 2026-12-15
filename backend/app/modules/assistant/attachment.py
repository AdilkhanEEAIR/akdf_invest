import io
import re
import unicodedata
import zipfile
from collections.abc import Iterator

from docx import Document
from docx.opc.exceptions import OpcError
from pydantic import BaseModel
from pypdf import PdfReader
from pypdf.errors import PdfReadError
from pypdf.generic import ArrayObject, DictionaryObject, IndirectObject, NameObject, PdfObject

from app.core.errors import AppError

MB = 1024 * 1024
MAX_FILE_BYTES = 2 * MB
MAX_REQUEST_BYTES = MAX_FILE_BYTES + 64 * 1024
MAX_PDF_PAGES = 20
MAX_PDF_OBJECTS = 20_000
MAX_DOCX_ENTRIES = 300
MAX_DOCX_UNPACKED_BYTES = 10 * MB
MAX_COMPRESSION_RATIO = 100
RATIO_CHECK_FROM_BYTES = MB
MAX_TEXT_CHARS = 8000
MAX_NAME_CHARS = 120

PDF_DANGER = frozenset(
    {
        "/JavaScript",
        "/JS",
        "/Launch",
        "/EmbeddedFile",
        "/EmbeddedFiles",
        "/RichMedia",
        "/XFA",
        "/SubmitForm",
        "/ImportData",
        "/GoToE",
    }
)
PDF_DANGER_RAW = re.compile(
    rb"/(?:JavaScript|Launch|EmbeddedFiles?|RichMedia|XFA|SubmitForm|ImportData|GoToE)"
    rb"(?![A-Za-z0-9])"
)
PDF_NAME_ESCAPE = re.compile(rb"#([0-9A-Fa-f]{2})")
DOCX_DANGER_PARTS = ("vbaproject.bin", "activex/", "embeddings/")
XML_DANGER = (b"<!DOCTYPE", b"<!ENTITY")
INVISIBLE = re.compile("[\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff]")
CONTROL = re.compile("[\x00-\x08\x0b-\x1f\x7f]")
MARKUP = re.compile(r"</?\s*(?:conditions|document)\b[^>]*>", re.IGNORECASE)
SPACES = re.compile(r"[ \t]+")
BLANK_LINES = re.compile(r"\n{3,}")
NAME_UNSAFE = re.compile(r'[<>"\\/]')


class Attachment(BaseModel):
    name: str
    text: str
    chars: int
    truncated: bool


def _unsafe() -> AppError:
    return AppError("assistant.file_unsafe", 422)


def _unreadable() -> AppError:
    return AppError("assistant.file_unreadable", 422)


def _not_allowed() -> AppError:
    return AppError("document.type_not_allowed", 415)


def clean_name(name: str | None) -> str:
    base = re.split(r"[\\/]", name or "")[-1]
    cleaned = NAME_UNSAFE.sub("", INVISIBLE.sub("", CONTROL.sub("", base))).strip()
    return cleaned[-MAX_NAME_CHARS:] or "file"


def clean_text(text: str) -> str:
    text = unicodedata.normalize("NFKC", text).replace("\r\n", "\n").replace("\r", "\n")
    text = MARKUP.sub("", CONTROL.sub("", INVISIBLE.sub("", text)))
    lines = (SPACES.sub(" ", line).strip() for line in text.split("\n"))
    return BLANK_LINES.sub("\n\n", "\n".join(lines)).strip()


def clip(text: str) -> tuple[str, bool]:
    if len(text) <= MAX_TEXT_CHARS:
        return text, False
    cut = text[:MAX_TEXT_CHARS]
    space = cut.rfind(" ")
    return (cut[:space] if space > MAX_TEXT_CHARS * 0.9 else cut).rstrip(), True


def _children(node: PdfObject) -> Iterator[PdfObject]:
    if isinstance(node, DictionaryObject):
        for key, value in node.items():
            if key in PDF_DANGER:
                raise _unsafe()
            yield value
    elif isinstance(node, ArrayObject):
        yield from node


def _scan_pdf(reader: PdfReader) -> None:
    stack: list[PdfObject] = [reader.trailer]
    seen: set[tuple[int, int]] = set()
    visited = 0
    while stack:
        node = stack.pop()
        if isinstance(node, IndirectObject):
            key = (node.idnum, node.generation)
            if key in seen:
                continue
            seen.add(key)
            resolved = node.get_object()
            if resolved is None:
                continue
            node = resolved
        visited += 1
        if visited > MAX_PDF_OBJECTS:
            raise _unsafe()
        if isinstance(node, NameObject) and node in PDF_DANGER:
            raise _unsafe()
        stack.extend(_children(node))


def _pdf_text(content: bytes) -> str:
    if not content.startswith(b"%PDF-"):
        raise _not_allowed()
    if PDF_DANGER_RAW.search(PDF_NAME_ESCAPE.sub(lambda m: bytes([int(m[1], 16)]), content)):
        raise _unsafe()
    try:
        reader = PdfReader(io.BytesIO(content))
        if reader.is_encrypted:
            raise _unsafe()
        if len(reader.pages) > MAX_PDF_PAGES:
            raise AppError("assistant.file_too_many_pages", 422)
        _scan_pdf(reader)
        return "\n\n".join(page.extract_text() or "" for page in reader.pages)
    except (PdfReadError, ValueError, KeyError, TypeError, RecursionError) as error:
        raise _unreadable() from error


def _check_docx(content: bytes) -> None:
    try:
        with zipfile.ZipFile(io.BytesIO(content)) as archive:
            entries = archive.infolist()
            if len(entries) > MAX_DOCX_ENTRIES:
                raise _unsafe()
            names = {entry.filename for entry in entries}
            if "[Content_Types].xml" not in names or "word/document.xml" not in names:
                raise _not_allowed()
            total = 0
            for entry in entries:
                lower = entry.filename.lower()
                if any(part in lower for part in DOCX_DANGER_PARTS):
                    raise _unsafe()
                ratio = entry.file_size / max(entry.compress_size, 1)
                if entry.file_size > RATIO_CHECK_FROM_BYTES and ratio > MAX_COMPRESSION_RATIO:
                    raise _unsafe()
                total += entry.file_size
                if total > MAX_DOCX_UNPACKED_BYTES:
                    raise _unsafe()
            for entry in entries:
                if entry.filename.lower().endswith((".xml", ".rels")):
                    data = archive.read(entry)
                    if any(marker in data for marker in XML_DANGER):
                        raise _unsafe()
                    if entry.filename == "[Content_Types].xml" and b"macroEnabled" in data:
                        raise _unsafe()
    except zipfile.BadZipFile as error:
        raise _not_allowed() from error


def _docx_text(content: bytes) -> str:
    if not content.startswith(b"PK\x03\x04"):
        raise _not_allowed()
    _check_docx(content)
    try:
        document = Document(io.BytesIO(content))
    except (ValueError, KeyError, zipfile.BadZipFile, OpcError, SyntaxError) as error:
        raise _unreadable() from error
    lines = [paragraph.text for paragraph in document.paragraphs]
    for table in document.tables:
        for row in table.rows:
            cells = dict.fromkeys(cell.text.strip() for cell in row.cells if cell.text.strip())
            lines.append(" | ".join(cells))
    return "\n".join(lines)


def read_attachment(filename: str | None, content: bytes) -> Attachment:
    name = clean_name(filename)
    if len(content) > MAX_FILE_BYTES:
        raise AppError("document.too_large", 413)
    extension = name[name.rfind(".") :].lower() if "." in name else ""
    if extension == ".pdf":
        raw = _pdf_text(content)
    elif extension == ".docx":
        raw = _docx_text(content)
    else:
        raise _not_allowed()
    text = clean_text(raw)
    if not text:
        raise AppError("assistant.file_no_text", 422)
    clipped, truncated = clip(text)
    return Attachment(name=name, text=clipped, chars=len(text), truncated=truncated)

import io
import zipfile

from fastapi.testclient import TestClient
from httpx2 import Response

from tests.api.auth_helpers import CLIENT

PDF_BYTES = b"%PDF-1.4\n1 0 obj << >> endobj\ntrailer << >>\n%%EOF\n"


def xlsx_bytes(*, macro: bool = False) -> bytes:
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w") as archive:
        archive.writestr("[Content_Types].xml", "<Types/>")
        archive.writestr("xl/workbook.xml", "<workbook/>")
        if macro:
            archive.writestr("xl/vbaProject.bin", b"macro")
    return buffer.getvalue()


def upload(
    client: TestClient,
    application_id: str,
    kind: str = "business_plan",
    filename: str = "plan.pdf",
    content: bytes = PDF_BYTES,
) -> Response:
    return client.post(
        f"/api/v1/applications/{application_id}/documents",
        data={"kind": kind},
        files={"file": (filename, content, "application/octet-stream")},
        headers=CLIENT,
    )

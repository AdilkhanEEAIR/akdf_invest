import io
import zipfile
from uuid import uuid4

from fastapi.testclient import TestClient
from httpx2 import Response

from tests.api.auth_helpers import CLIENT
from tests.workbook_factory import healthy_model

PDF_BYTES = b"%PDF-1.4\n1 0 obj << >> endobj\ntrailer << >>\n%%EOF\n"


def xlsx_bytes(*, macro: bool = False) -> bytes:
    return broken_xlsx(macro=True) if macro else healthy_model()


def broken_xlsx(*, macro: bool = False) -> bytes:
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w") as archive:
        archive.writestr("[Content_Types].xml", "<Types/>")
        archive.writestr("xl/workbook.xml", "<workbook/>")
        if macro:
            archive.writestr("xl/vbaProject.bin", b"macro")
    return buffer.getvalue()


def item_id_of(client: TestClient, application_id: str, code: str) -> str:
    response = client.get(f"/api/v1/applications/{application_id}/document-items")
    if response.status_code != 200:
        return str(uuid4())
    found = {item["requirement"]["code"]: item["id"] for item in response.json()["items"]}
    return str(found[code])


def accept_all(analyst: TestClient, application_id: str) -> None:
    response = analyst.get(f"/api/v1/applications/{application_id}/document-items")
    for item in response.json()["items"]:
        if item["versions"] and item["status"] != "accepted":
            analyst.post(
                f"/api/v1/document-items/{item['id']}/accept",
                json={"document_id": item["versions"][0]["id"]},
                headers=CLIENT,
            )


def upload(
    client: TestClient,
    application_id: str,
    kind: str = "business_plan",
    filename: str = "plan.pdf",
    content: bytes = PDF_BYTES,
) -> Response:
    return client.post(
        f"/api/v1/applications/{application_id}/documents",
        data={"item_id": item_id_of(client, application_id, kind)},
        files={"file": (filename, content, "application/octet-stream")},
        headers=CLIENT,
    )

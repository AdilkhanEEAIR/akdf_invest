from datetime import timedelta
from typing import Any

from fastapi.testclient import TestClient

from app.core import clock
from tests.api.auth_helpers import CLIENT
from tests.api.document_helpers import PDF_BYTES
from tests.api.test_obligations_api import project
from tests.photo_factory import PHONE, PLACE, jpeg, png

__all__ = ["project"]

BASE = "/api/v1/portfolio"


def visit(client: TestClient, project: str, photos: list[bytes], **fields: str) -> Any:
    data = {
        "visited_on": clock.utc_now().date().isoformat(),
        "participants": "Аналитик фонда, директор компании",
        "findings": "Фундамент готов, оборудование на складе.",
        **fields,
    }
    files = [("photos", (f"IMG_{i}.jpg", photo, "image/jpeg")) for i, photo in enumerate(photos)]
    url = f"{BASE}/projects/{project}/visits"
    return client.post(url, data=data, files=files or None, headers=CLIENT)


def test_a_visit_keeps_photos_without_their_place(
    applicant: TestClient, analyst: TestClient, board: TestClient, project: str
) -> None:
    created = visit(analyst, project, [jpeg(), png()])

    assert created.status_code == 201, created.text
    photos = created.json()["photos"]
    assert [photo["filename"] for photo in photos] == ["photo-1.jpg", "photo-2.png"]
    for photo in photos:
        stored = board.get(f"{BASE}/files/{photo['id']}")
        assert stored.status_code == 200
        assert PLACE not in stored.content
        assert PHONE not in stored.content
        assert applicant.get(f"{BASE}/files/{photo['id']}").status_code == 404
    seen = board.get(f"{BASE}/projects/{project}/visits").json()["items"]
    assert [item["id"] for item in seen] == [created.json()["id"]]
    assert applicant.get(f"{BASE}/projects/{project}/visits").status_code == 403


def test_a_visit_checks_its_date_and_files(
    applicant: TestClient, analyst: TestClient, project: str
) -> None:
    later = (clock.utc_now().date() + timedelta(days=2)).isoformat()

    assert visit(analyst, project, [], visited_on=later).status_code == 422
    assert visit(analyst, project, [], findings=" ").status_code == 422
    assert visit(analyst, project, [PDF_BYTES]).status_code == 415
    assert visit(analyst, project, [png()] * 11).status_code == 422
    heavy = png() + bytes(5 * 1024 * 1024)
    assert visit(analyst, project, [heavy]).status_code == 413
    assert visit(applicant, project, []).status_code == 403
    assert visit(analyst, project, []).json()["photos"] == []

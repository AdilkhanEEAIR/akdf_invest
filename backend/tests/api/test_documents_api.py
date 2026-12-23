from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from tests.api.application_helpers import create, fields
from tests.api.auth_helpers import CLIENT, register
from tests.api.conftest import StaffLogin
from tests.api.document_helpers import PDF_BYTES, upload, xlsx_bytes


def test_pdf_is_uploaded_listed_and_downloaded(applicant: TestClient) -> None:
    application_id = create(applicant)

    response = upload(applicant, application_id, filename="../../секреты/План.pdf")

    body = response.json()
    assert response.status_code == 201
    assert body["original_filename"] == "План.pdf"
    assert body["text_status"] == "pending"
    assert body["mime_type"] == "application/pdf"
    listed = applicant.get(f"/api/v1/applications/{application_id}/documents").json()["items"]
    assert [item["id"] for item in listed] == [body["id"]]
    download = applicant.get(f"/api/v1/documents/{body['id']}/download")
    assert download.content == PDF_BYTES
    assert download.headers["x-content-type-options"] == "nosniff"
    assert download.headers["content-disposition"].startswith("attachment")


def test_files_are_checked(applicant: TestClient) -> None:
    application_id = create(applicant)

    renamed = upload(applicant, application_id, content=b"MZ not a pdf")
    excel_plan = upload(applicant, application_id, filename="plan.xlsx", content=xlsx_bytes())
    macro = upload(
        applicant,
        application_id,
        kind="financial_model",
        filename="model.xlsx",
        content=xlsx_bytes(macro=True),
    )
    too_big = upload(
        applicant, application_id, kind="charter", content=b"%PDF-" + b"0" * (10 * 1024 * 1024)
    )
    model = upload(
        applicant,
        application_id,
        kind="financial_model",
        filename="model.xlsx",
        content=xlsx_bytes(),
    )

    assert renamed.status_code == 415
    assert renamed.json()["error"]["code"] == "document.type_not_allowed"
    assert excel_plan.status_code == 415
    assert macro.status_code == 415
    assert too_big.status_code == 413
    assert model.status_code == 201
    assert model.json()["text_status"] == "not_applicable"


def test_uploads_into_one_item_become_versions_up_to_five(applicant: TestClient) -> None:
    application_id = create(applicant)

    versions = [upload(applicant, application_id) for _ in range(6)]

    assert [response.status_code for response in versions] == [201, 201, 201, 201, 201, 409]
    assert [response.json().get("version_no") for response in versions[:5]] == [1, 2, 3, 4, 5]
    assert versions[5].json()["error"]["code"] == "document.limit_reached"


def test_deleted_file_is_gone_and_submitted_files_are_locked(
    applicant: TestClient, analyst: TestClient, db_session: Session
) -> None:
    application_id = create(applicant)
    kept = upload(applicant, application_id).json()["id"]
    upload(
        applicant, application_id, kind="financial_model", filename="m.xlsx", content=xlsx_bytes()
    )
    dropped = upload(applicant, application_id, kind="charter").json()["id"]

    assert applicant.delete(f"/api/v1/documents/{dropped}", headers=CLIENT).status_code == 204
    assert applicant.get(f"/api/v1/documents/{dropped}/download").status_code == 404
    applicant.patch(
        f"/api/v1/applications/{application_id}", json=fields(db_session), headers=CLIENT
    )
    applicant.post(
        f"/api/v1/applications/{application_id}/submit",
        json={"consent_accepted": True},
        headers=CLIENT,
    )
    locked = applicant.delete(f"/api/v1/documents/{kept}", headers=CLIENT)
    late = upload(applicant, application_id, kind="charter")

    assert locked.status_code == 409
    assert late.json()["error"]["code"] == "application.not_editable"
    assert analyst.get(f"/api/v1/documents/{kept}/download").status_code == 200
    assert analyst.post(f"/api/v1/documents/{kept}", headers=CLIENT).status_code == 405


def test_other_companies_cannot_see_the_files(
    app: FastAPI, applicant: TestClient, staff_login: StaffLogin
) -> None:
    application_id = create(applicant)
    document_id = upload(applicant, application_id).json()["id"]
    analyst = staff_login("analyst", "analyst@example.test")

    with TestClient(app) as stranger:
        register(stranger, email="other@example.test", inn="99999999999999")
        assert stranger.get(f"/api/v1/documents/{document_id}/download").status_code == 404
        assert (
            stranger.delete(f"/api/v1/documents/{document_id}", headers=CLIENT).status_code == 404
        )
        listing = stranger.get(f"/api/v1/applications/{application_id}/documents")
        assert listing.status_code == 404
    assert analyst.get(f"/api/v1/documents/{document_id}/download").status_code == 404
    assert (
        analyst.post(f"/api/v1/applications/{application_id}/documents", headers=CLIENT).status_code
        == 422
    )

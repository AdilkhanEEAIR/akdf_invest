import io
from datetime import UTC, datetime
from uuid import UUID

from docx import Document
from fastapi import FastAPI
from fastapi.testclient import TestClient
from openpyxl import load_workbook
from pptx import Presentation
from pptx.shapes.graphfrm import GraphicFrame
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modules.applications.models import Application
from app.modules.audit.models import AuditLog
from tests.api.application_helpers import create, submitted
from tests.api.auth_helpers import CLIENT
from tests.api.test_review_api import conclude, url
from tests.api.test_text_extraction import run_jobs


def generate(app: FastAPI, analyst: TestClient, application_id: str, kind: str) -> dict[str, str]:
    response = analyst.post(
        url(application_id, "/reports"), json={"kind": kind, "locale": "ru"}, headers=CLIENT
    )
    assert response.status_code == 202
    body: dict[str, str] = response.json()
    run_jobs(app)
    return body


def all_text(content: bytes) -> list[str]:
    workbook = load_workbook(io.BytesIO(content))
    return [
        str(cell.value)
        for sheet in workbook.worksheets
        for row in sheet.iter_rows()
        for cell in row
        if cell.value is not None
    ]


def test_an_excel_export_is_generated_and_downloaded(
    app: FastAPI,
    applicant: TestClient,
    analyst: TestClient,
    db_session: Session,
) -> None:
    application_id = submitted(applicant, db_session)

    started = generate(app, analyst, application_id, "excel_export")
    listed = analyst.get(url(application_id, "/reports")).json()["items"]
    download = analyst.get(f"/api/v1/reports/{started['report_id']}/download")

    assert listed[0]["status"] == "ready"
    assert listed[0]["filename"].endswith("-excel_export.xlsx")
    assert download.status_code == 200
    workbook = load_workbook(io.BytesIO(download.content))
    assert workbook.sheetnames == ["Application", "Rules", "Comparison", "Risk"]
    application = workbook["Application"]
    values = {row[0].value: row[1].value for row in application.iter_rows(min_row=3)}
    assert values["Запрашиваемая сумма, USD"] == 400_000
    assert values["Стоимость проекта, USD"] == 1_000_000
    assert values["Доля фонда, %"] == 40.0
    assert values["Дата регистрации"] == "14.03.2019"
    assert application["A1"].value.startswith("Прототип. Синтетические данные.")
    rules = workbook["Rules"]
    assert rules["B1"].value == "подходит под условия"
    assert [rules.cell(row=row, column=1).value for row in range(4, 10)] == [
        "R-001",
        "R-002",
        "R-003",
        "R-004",
        "R-005",
        "R-006",
    ]
    assert workbook["Comparison"]["A2"].value == "нет данных"
    assert workbook["Risk"]["B1"].value == "нет данных"
    assert not [text for text in all_text(download.content) if "{{" in text]


def test_an_excel_export_keeps_text_and_local_dates(
    app: FastAPI, applicant: TestClient, analyst: TestClient, db_session: Session
) -> None:
    application_id = submitted(applicant, db_session)
    application = db_session.get(Application, UUID(application_id))
    assert application is not None
    application.title = "=1+1"
    application.submitted_at = datetime(2026, 12, 10, 20, 30, tzinfo=UTC)
    db_session.commit()

    started = generate(app, analyst, application_id, "excel_export")
    download = analyst.get(f"/api/v1/reports/{started['report_id']}/download")

    sheet = load_workbook(io.BytesIO(download.content))["Application"]
    cells = {row[0].value: row[1] for row in sheet.iter_rows(min_row=3)}
    assert cells["Проект"].value == "=1+1"
    assert cells["Проект"].data_type == "s"
    assert cells["Дата подачи"].value == "11.12.2026"


def test_reports_need_rights_and_a_ready_file(
    app: FastAPI,
    applicant: TestClient,
    analyst: TestClient,
    db_session: Session,
) -> None:
    application_id = submitted(applicant, db_session)
    draft = create(applicant)

    by_applicant = applicant.post(
        url(application_id, "/reports"), json={"kind": "excel_export"}, headers=CLIENT
    )
    on_draft = analyst.post(url(draft, "/reports"), json={"kind": "excel_export"}, headers=CLIENT)
    pending = analyst.post(
        url(application_id, "/reports"), json={"kind": "excel_export"}, headers=CLIENT
    ).json()
    early = analyst.get(f"/api/v1/reports/{pending['report_id']}/download")
    run_jobs(app)
    analyst.get(f"/api/v1/reports/{pending['report_id']}/download")

    assert by_applicant.status_code == 403
    assert on_draft.status_code == 404
    assert (early.status_code, early.json()["error"]["code"]) == (409, "report.not_ready")
    assert applicant.get(url(application_id, "/reports")).status_code == 403
    actions = {
        row.action
        for row in db_session.scalars(
            select(AuditLog).where(AuditLog.entity_id == pending["report_id"])
        )
    }
    assert actions == {"report.generated", "report.downloaded"}
    assert UUID(pending["job_id"])


def word_text(content: bytes) -> list[str]:
    document = Document(io.BytesIO(content))
    texts = [paragraph.text for paragraph in document.paragraphs]
    for table in document.tables:
        texts.extend(cell.text for row in table.rows for cell in row.cells)
    texts.extend(
        paragraph.text for section in document.sections for paragraph in section.footer.paragraphs
    )
    return texts


def test_a_memorandum_fills_every_marker(
    app: FastAPI, applicant: TestClient, analyst: TestClient, db_session: Session
) -> None:
    application_id = submitted(applicant, db_session)
    assert conclude(analyst, application_id).status_code == 200

    started = generate(app, analyst, application_id, "memorandum")
    download = analyst.get(f"/api/v1/reports/{started['report_id']}/download")

    assert download.headers["content-type"].startswith(
        "application/vnd.openxmlformats-officedocument.wordprocessingml"
    )
    texts = word_text(download.content)
    joined = "\n".join(texts)
    assert "{{" not in joined
    assert joined.count("Прототип. Синтетические данные.") >= 2
    assert "Инвестиционный меморандум" in texts
    assert "400\u00a0000" in joined
    assert "R-006" in joined
    assert "14.03.2019" in texts
    assert "2019-03-14" not in joined
    assert "одобрить" in texts
    assert texts.count("нет данных") >= 3


def slide_texts(content: bytes) -> list[list[str]]:
    presentation = Presentation(io.BytesIO(content))
    slides = []
    for slide in presentation.slides:
        texts: list[str] = []
        for shape in slide.shapes:
            if isinstance(shape, GraphicFrame) and shape.has_table:
                texts.extend(cell.text for row in shape.table.rows for cell in row.cells)
            elif shape.has_text_frame:
                texts.append(shape.text_frame.text)
        slides.append(texts)
    return slides


def test_a_presentation_has_seven_filled_slides(
    app: FastAPI, applicant: TestClient, analyst: TestClient, db_session: Session
) -> None:
    application_id = submitted(applicant, db_session)

    started = generate(app, analyst, application_id, "presentation")
    download = analyst.get(f"/api/v1/reports/{started['report_id']}/download")

    slides = slide_texts(download.content)
    joined = "\n".join(text for slide in slides for text in slide)
    assert len(slides) == 7
    assert "{{" not in joined
    assert slides[0][0] == "Заявка на инвестиции"
    assert slides[0][2].startswith("APP-000001 · ")
    assert all(any(text.startswith("Прототип.") for text in slide) for slide in slides)
    assert "R-003" in slides[4]
    assert "Проверка по правилам" in slides[4]

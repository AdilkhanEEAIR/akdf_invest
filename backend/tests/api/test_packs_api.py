import io
from datetime import UTC, datetime, timedelta
from typing import Any

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from openpyxl import load_workbook
from pptx import Presentation
from pptx.shapes.graphfrm import GraphicFrame
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.jobs.public import Job
from app.modules.reports.models import ManagementPack
from app.modules.reports.packs import MONTHLY_PACK
from tests.api.auth_helpers import CLIENT
from tests.api.conftest import StaffLogin

URL = "/api/v1/overview/packs"


@pytest.fixture
def board(staff_login: StaffLogin) -> TestClient:
    return staff_login("board", "board1@example.test")


def make(client: TestClient, month: str, locale: str = "ru") -> Any:
    return client.post(URL, json={"month": month, "locale": locale}, headers=CLIENT)


def test_a_pack_is_made_once_and_keeps_both_files(board: TestClient, db_session: Session) -> None:
    latest = board.get(URL).json()["latest_month"]

    made = make(board, latest)
    again = make(board, latest)
    english = make(board, latest, "en")

    assert made.status_code == again.status_code == 201
    assert made.json()["id"] == again.json()["id"] != english.json()["id"]
    assert [item["locale"] for item in board.get(URL).json()["items"]] == ["en", "ru"]
    assert db_session.scalar(select(func.count()).select_from(ManagementPack)) == 2

    book = board.get(f"{URL}/{made.json()['id']}/xlsx")
    slides = board.get(f"{URL}/{english.json()['id']}/pptx")
    assert book.headers["content-disposition"] == f'attachment; filename="akdf-{latest}-ru.xlsx"'
    sheets = load_workbook(io.BytesIO(book.content))
    assert sheets.sheetnames[0] == "Итоги"
    assert sheets["Итоги"]["A5"].value == "Подано заявок"
    presentation = Presentation(io.BytesIO(slides.content))
    assert len(presentation.slides) == 7
    first_table = next(
        shape for shape in presentation.slides[1].shapes if isinstance(shape, GraphicFrame)
    )
    assert first_table.table.cell(1, 0).text_frame.text == "Applications submitted"


def test_a_running_month_has_no_pack_yet(board: TestClient) -> None:
    current = (datetime.now(UTC) + timedelta(days=1)).strftime("%Y-%m")

    refused = make(board, current)

    assert refused.status_code == 422
    assert refused.json()["error"]["details"][0]["code"] == "not_finished"
    assert make(board, "2026-13").status_code == 422


def test_the_daily_job_makes_the_missing_pack(
    app: FastAPI, board: TestClient, db_session: Session
) -> None:
    handler = app.state.worker.registry.handler_for(MONTHLY_PACK)

    first = handler(db_session, Job())
    second = handler(db_session, Job())

    assert first == second
    items = board.get(URL).json()
    assert [(item["month"], item["locale"]) for item in items["items"]] == [
        (items["latest_month"], "ru")
    ]


def test_only_managers_see_the_packs(applicant: TestClient, staff_login: StaffLogin) -> None:
    analyst = staff_login("analyst", "analyst@example.test")

    assert analyst.get(URL).status_code == 403
    assert make(applicant, "2026-01").status_code == 403

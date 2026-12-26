import io
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID

import pytest
from fastapi.testclient import TestClient
from openpyxl import load_workbook
from sqlalchemy import Engine, event, select
from sqlalchemy.orm import Session

from app.core import clock
from app.core.workdays import add_working_days
from app.modules.applications.models import (
    Application,
    Decision,
    ReviewStage,
    Vote,
    VotingRound,
)
from app.modules.audit.models import AuditLog
from app.modules.rules.models import Region, Sector
from app.modules.users.models import User
from tests.api.application_helpers import submitted
from tests.api.conftest import StaffLogin

START = datetime(2026, 3, 2, 4, tzinfo=UTC)
PERIOD = {"date_from": "2026-03-01", "date_to": "2026-03-31"}


@pytest.fixture
def board(staff_login: StaffLogin) -> TestClient:
    return staff_login("board", "board1@example.test")


@pytest.fixture
def analyst(staff_login: StaffLogin) -> TestClient:
    return staff_login("analyst", "analyst@example.test")


class Workshop:
    def __init__(self, session: Session, pattern: Application) -> None:
        self.session = session
        self.pattern = pattern
        self.analyst = session.scalars(select(User).where(User.role == "analyst")).one()
        self.voter = session.scalars(select(User).where(User.role == "board")).first()

    def application(self, status: str, **values: Any) -> Application:
        source = self.pattern
        item = Application(
            fund_profile_id=source.fund_profile_id,
            organization_id=source.organization_id,
            created_by_id=source.created_by_id,
            review_route=source.review_route,
            status=status,
            **{
                "title": "Проект",
                "submitted_at": START,
                "requested_amount": 300_000,
                "sector_id": source.sector_id,
                "project_region_id": source.project_region_id,
                **values,
            },
        )
        self.session.add(item)
        self.session.flush()
        return item

    def stage(self, application: Application, code: str, days: int | None, **values: Any) -> None:
        position = len(
            self.session.scalars(
                select(ReviewStage).where(ReviewStage.application_id == application.id)
            ).all()
        )
        finished = None if days is None else add_working_days(START, days, [], 6)
        self.session.add(
            ReviewStage(
                application_id=application.id,
                position=position + 1,
                stage_code=code,
                **{
                    "started_at": START,
                    "due_at": clock.utc_now() + timedelta(days=5),
                    "finished_at": finished,
                    "outcome": "passed" if finished else None,
                    **values,
                },
            )
        )
        self.session.flush()

    def rejection(self, application: Application, reason: str) -> None:
        assert self.voter is not None
        item = VotingRound(
            application_id=application.id,
            position=1,
            version=1,
            opened_at=START,
            closed_at=START,
            result="rejected",
            quorum=1,
            members=[],
            proposal={},
        )
        self.session.add(item)
        self.session.flush()
        self.session.add_all(
            [
                Vote(
                    round_id=item.id,
                    voter_id=self.voter.id,
                    choice="against",
                    reason_code=reason,
                ),
                Decision(
                    application_id=application.id, voting_round_id=item.id, outcome="rejected"
                ),
            ]
        )


@pytest.fixture
def workshop(
    applicant: TestClient, analyst: TestClient, board: TestClient, db_session: Session
) -> Workshop:
    assert analyst is not board
    pattern = db_session.get(Application, UUID(submitted(applicant, db_session)))
    assert pattern is not None
    return Workshop(db_session, pattern)


@pytest.fixture
def filled(workshop: Workshop) -> Workshop:
    late = clock.utc_now() - timedelta(days=1)
    other_sector = workshop.session.scalars(select(Sector).where(Sector.code == "other")).one()
    region = workshop.session.scalars(
        select(Region).where(Region.id != workshop.pattern.project_region_id)
    ).first()
    assert region is not None
    analyst_id = workshop.analyst.id

    returned = workshop.application("in_review", assigned_analyst_id=analyst_id)
    workshop.stage(returned, "screening", 2)
    workshop.stage(returned, "concept", 4, outcome="returned")
    workshop.stage(returned, "screening", 4)
    workshop.stage(returned, "concept", None, due_at=late)

    paused = workshop.application("info_requested", assigned_analyst_id=analyst_id)
    workshop.stage(paused, "screening", 9, paused_working_days=3)
    workshop.stage(paused, "concept", None, due_at=late, paused_at=late)

    approved = workshop.application(
        "approved", decided_at=START, sector_id=other_sector.id, requested_amount=900_000
    )
    rejected = workshop.application(
        "rejected", decided_at=START, project_region_id=region.id, requested_amount=500_000
    )
    for item in (approved, rejected):
        workshop.stage(item, "committee", 5, outcome="closed")
    workshop.rejection(rejected, "weak_market")

    workshop.application("in_review", submitted_at=START - timedelta(days=60))
    workshop.session.commit()
    return workshop


def read(client: TestClient, **params: str) -> Any:
    response = client.get(
        "/api/v1/overview", params=params or PERIOD, headers={"Accept-Language": "ru"}
    )
    assert response.status_code == 200, response.text
    return response.json()


def listed(client: TestClient, **params: Any) -> int:
    response = client.get("/api/v1/applications", params=params)
    assert response.status_code == 200, response.text
    total: int = response.json()["total"]
    return total


def counts(rows: list[dict[str, Any]], key: str = "code", value: str = "count") -> dict[Any, Any]:
    return {row[key]: row[value] for row in rows}


@pytest.mark.usefixtures("filled")
def test_the_numbers_of_a_prepared_period(board: TestClient) -> None:
    body = read(board)

    assert (body["submitted"], body["approved_of_submitted"]) == (4, 1)
    assert body["requested_amount"] == 2_000_000
    assert body["decisions"] == {"approved": 1, "rejected": 1}
    assert counts(body["rejection_reasons"], value="votes") == {"weak_market": 1}
    assert sorted(counts(body["regions"], "id").values()) == [1, 3]
    assert sorted(counts(body["sectors"], "id").values()) == [1, 3]
    assert body["sectors"][0]["title"]


@pytest.mark.usefixtures("filled")
def test_a_returned_application_is_counted_once_in_the_funnel(board: TestClient) -> None:
    funnel = read(board)["funnel"]

    assert [row["code"] for row in funnel] == ["screening", "concept", "appraisal", "committee"]
    assert counts(funnel) == {"screening": 2, "concept": 2, "appraisal": 0, "committee": 2}


@pytest.mark.usefixtures("filled")
def test_pauses_and_returns_do_not_lengthen_a_stage(board: TestClient) -> None:
    durations = {row["code"]: row for row in read(board)["durations"]}

    assert (durations["screening"]["average_days"], durations["screening"]["finished"]) == (4.0, 3)
    assert durations["screening"]["norm_days"] == 5
    assert durations["concept"]["average_days"] is None
    assert durations["committee"]["average_days"] == 5.0


def test_overdue_stages_skip_the_paused_ones(filled: Workshop, board: TestClient) -> None:
    body = read(board)

    assert counts(body["overdue"]) == {"concept": 1}
    load = {row["name"]: (row["in_work"], row["overdue"]) for row in body["workload"]}
    assert load[filled.analyst.full_name] == (2, 1)
    assert load[None] == (2, 0)


def test_every_number_opens_the_same_number_of_applications(
    filled: Workshop, board: TestClient, staff_login: StaffLogin
) -> None:
    admin = staff_login("admin", "admin@example.test")
    body = read(board)
    submitted_in = {"submitted_from": PERIOD["date_from"], "submitted_to": PERIOD["date_to"]}
    decided_in = {"decided_from": PERIOD["date_from"], "decided_to": PERIOD["date_to"]}

    assert listed(admin, **submitted_in) == body["submitted"]
    for row in body["funnel"]:
        assert listed(admin, stage=row["code"], **submitted_in) == row["count"]
    assert listed(admin, stage="concept", stage_overdue=True) == 1
    assert listed(admin, status="approved", **decided_in) == 1
    assert listed(admin, rejection_reason="weak_market", **decided_in) == 1
    assert listed(admin, rejection_reason="unproven_returns", **decided_in) == 0
    assert listed(admin, in_work=True, assigned_analyst_id=str(filled.analyst.id)) == 2
    assert listed(admin, in_work=True, unassigned=True) == 2
    assert listed(board, **submitted_in) == 2


@pytest.mark.usefixtures("filled")
def test_an_empty_period_has_zeros(board: TestClient) -> None:
    body = read(board, date_from="2020-01-01", date_to="2020-02-01")

    assert (body["submitted"], body["requested_amount"]) == (0, 0)
    assert body["regions"] == body["sectors"] == body["rejection_reasons"] == []
    assert {row["count"] for row in body["funnel"]} == {0}


def test_the_default_period_is_twelve_months(workshop: Workshop, board: TestClient) -> None:
    body = board.get("/api/v1/overview").json()

    assert workshop.pattern.submitted_at is not None
    assert body["submitted"] == 1
    first, last = (datetime.fromisoformat(body[name]) for name in ("date_from", "date_to"))
    assert (last - first).days == 364


def test_the_period_uses_the_fund_time_zone(workshop: Workshop, board: TestClient) -> None:
    workshop.application("in_review", submitted_at=datetime(2026, 5, 31, 19, tzinfo=UTC))
    workshop.session.commit()

    assert read(board, date_from="2026-06-01", date_to="2026-06-30")["submitted"] == 1
    assert read(board, date_from="2026-05-01", date_to="2026-05-31")["submitted"] == 0


def test_the_number_of_queries_does_not_grow(filled: Workshop, board: TestClient) -> None:
    statements: list[str] = []

    def count(*args: Any) -> None:
        statements.append(str(args[2]))

    event.listen(Engine, "before_cursor_execute", count)
    try:
        read(board)
        few = len(statements)
        for _ in range(12):
            extra = filled.application("in_review")
            filled.stage(extra, "screening", 3)
        filled.session.commit()
        statements.clear()
        read(board)
    finally:
        event.remove(Engine, "before_cursor_execute", count)

    assert few > 0
    assert len(statements) == few


def test_only_board_and_admin_read_the_overview(
    applicant: TestClient, analyst: TestClient, staff_login: StaffLogin
) -> None:
    admin = staff_login("admin", "admin@example.test")

    assert admin.get("/api/v1/overview").status_code == 200
    assert analyst.get("/api/v1/overview").status_code == 403
    assert applicant.get("/api/v1/overview").status_code == 403
    assert applicant.get("/api/v1/applications?stage_overdue=true").status_code == 403
    reversed_period = {"date_from": "2026-05-01", "date_to": "2026-04-01"}
    assert admin.get("/api/v1/overview", params=reversed_period).status_code == 422


def test_the_file_has_the_same_numbers_as_the_screen(filled: Workshop, board: TestClient) -> None:
    filled.analyst.full_name = "=1+1"
    filled.session.commit()
    body = read(board)

    response = board.get("/api/v1/overview/export", params={**PERIOD, "locale": "ru"})

    assert response.status_code == 200
    assert response.headers["content-disposition"] == (
        'attachment; filename="overview-2026-03-01-2026-03-31.xlsx"'
    )
    book = load_workbook(io.BytesIO(response.content))
    rows = {
        sheet.title: [list(row) for row in sheet.iter_rows(min_row=5, values_only=True)]
        for sheet in book.worksheets
    }
    assert "01.03.2026 – 31.03.2026" in str(book["Итоги"]["A2"].value)
    assert [row[1] for row in rows["Итоги"]] == [4, 2_000_000, 1, 1, 1, 1]
    assert rows["Путь заявок"] == [[row["title"], row["count"]] for row in body["funnel"]]
    assert rows["Сроки этапов"] == [
        [row["title"], row["average_days"], row["norm_days"], row["finished"]]
        for row in body["durations"]
    ]
    assert rows["Причины отказов"] == [
        [row["title"], row["votes"]] for row in body["rejection_reasons"]
    ]
    for title, key in (("Регионы", "regions"), ("Отрасли", "sectors")):
        assert rows[title] == [
            [row["title"], row["count"], row["requested_amount"]] for row in body[key]
        ]
    assert rows["Просрочки"] == [[row["title"], row["count"]] for row in body["overdue"]]
    assert ["=1+1", 2, 1] in rows["Нагрузка"]
    assert {cell.data_type for row in book["Нагрузка"].iter_rows() for cell in row} <= {"s", "n"}


def test_the_export_is_audited_and_closed_to_others(
    applicant: TestClient, analyst: TestClient, board: TestClient, db_session: Session
) -> None:
    export = "/api/v1/overview/export"

    assert board.get(export, params={**PERIOD, "locale": "ky"}).status_code == 200
    assert analyst.get(export).status_code == 403
    assert applicant.get(export).status_code == 403
    entries = db_session.scalars(
        select(AuditLog).where(AuditLog.action == "overview.exported")
    ).all()
    assert [entry.details for entry in entries] == [{**PERIOD, "locale": "ky"}]


def reports_of(client: TestClient, **params: str) -> Any:
    response = client.get(
        "/api/v1/overview/reports", params=params or PERIOD, headers={"Accept-Language": "ru"}
    )
    assert response.status_code == 200, response.text
    return response.json()


def test_a_stage_is_on_time_when_it_meets_its_shifted_due_date(
    workshop: Workshop, board: TestClient
) -> None:
    due = add_working_days(START, 5, [], 6)
    analyst_id = workshop.analyst.id
    first = workshop.application("in_review", assigned_analyst_id=analyst_id, title="Сад")
    workshop.stage(first, "screening", 5, due_at=due)
    workshop.stage(first, "concept", 6, due_at=due, outcome="returned")
    second = workshop.application("in_review", assigned_analyst_id=analyst_id, title="Цех")
    workshop.stage(
        second, "screening", 9, due_at=add_working_days(due, 4, [], 6), paused_working_days=4
    )
    workshop.stage(second, "committee", 9, due_at=due)
    workshop.stage(second, "appraisal", 60, due_at=due)
    workshop.session.commit()

    body = reports_of(board)

    assert {row["code"]: (row["finished"], row["on_time"]) for row in body["stages"]} == {
        "screening": (2, 2),
        "concept": (1, 0),
        "committee": (1, 0),
    }
    assert [
        (r["name"], r["applications"], r["finished"], r["on_time"]) for r in body["analysts"]
    ] == [(workshop.analyst.full_name, 2, 3, 2)]
    assert [(row["title"], row["days"]) for row in body["pauses"]] == [("Цех", 4)]


def test_regions_count_submitted_and_approved_projects(filled: Workshop, board: TestClient) -> None:
    approved = filled.session.scalars(
        select(Application).where(Application.status == "approved")
    ).one()
    approved.new_jobs_count = 14
    filled.rejection(approved, "weak_market")
    filled.session.scalars(
        select(Decision).where(Decision.application_id == approved.id)
    ).one().outcome = "approved"
    filled.session.scalars(
        select(Decision).where(Decision.application_id == approved.id)
    ).one().approved_amount = 850_000
    filled.session.commit()

    regions = reports_of(board)["regions"]

    assert [(r["submitted"], r["approved"], r["approved_amount"], r["jobs"]) for r in regions] == [
        (3, 1, 850_000, 14),
        (1, 0, 0, 0),
    ]
    assert regions[0]["title"]


def test_only_managers_read_the_reports(
    applicant: TestClient, analyst: TestClient, board: TestClient
) -> None:
    assert reports_of(board, date_from="2020-01-01", date_to="2020-01-31")["stages"] == []
    assert analyst.get("/api/v1/overview/reports").status_code == 403
    assert applicant.get("/api/v1/overview/reports").status_code == 403

import pytest
from openpyxl import Workbook as NewWorkbook

from app.modules.documents import workbook as checks
from app.modules.documents.workbook import (
    Finding,
    FindingCode,
    UnreadableWorkbookError,
    inspect_workbook,
)
from tests.workbook_factory import (
    EXTERNAL_LINK,
    healthy_model,
    with_part,
    with_saved_values,
    workbook_bytes,
)


def rows(*lines: list[object]) -> bytes:
    def fill(workbook: NewWorkbook) -> None:
        sheet = workbook.active
        assert sheet is not None
        sheet.title = "Model"
        for line in lines:
            sheet.append(line)

    return workbook_bytes(fill)


def test_a_clean_model_has_no_findings() -> None:
    assert inspect_workbook(healthy_model()) == []


def test_links_to_other_books_are_reported_with_their_cells() -> None:
    content = with_saved_values(rows(["Price", "=[1]Prices!B2*2"]), {"B1": "10"})

    linked = with_part(content, "xl/externalLinks/externalLink1.xml", EXTERNAL_LINK)

    assert inspect_workbook(linked) == [
        Finding(FindingCode.EXTERNAL_LINKS, 1, places=("Model!B1",))
    ]


def test_hidden_sheets_are_named() -> None:
    def fill(workbook: NewWorkbook) -> None:
        workbook.create_sheet("Notes").sheet_state = "hidden"
        workbook.create_sheet("Draft").sheet_state = "veryHidden"

    assert inspect_workbook(workbook_bytes(fill)) == [
        Finding(FindingCode.HIDDEN_SHEETS, 2, places=("Notes", "Draft"))
    ]


def test_formula_errors_are_listed_by_address() -> None:
    content = with_saved_values(
        rows(["Margin", "=1/0", "=#REF!+1", "=1+1"]), {"B1": "#DIV/0!", "C1": "#REF!", "D1": "2"}
    )

    assert inspect_workbook(content) == [
        Finding(FindingCode.FORMULA_ERRORS, 2, places=("Model!B1", "Model!C1"))
    ]


def test_a_model_typed_in_by_hand_is_mostly_constants() -> None:
    line: list[object] = ["Revenue", *range(1, 11)]

    assert inspect_workbook(rows(line, ["Costs", *range(1, 11)])) == [
        Finding(FindingCode.MOSTLY_CONSTANTS, 0, 20)
    ]


def test_one_formula_in_ten_numbers_is_enough() -> None:
    content = with_saved_values(rows([*range(1, 10), "=SUM(A1:I1)"]), {"J1": "45"})

    assert inspect_workbook(content) == []


def test_formulas_without_saved_values_ask_to_resave_the_file() -> None:
    assert inspect_workbook(rows([1, "=A1*2", "=B1*2"])) == [
        Finding(FindingCode.NO_CACHED_VALUES, 2)
    ]


def test_too_many_cells_stop_the_check(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(checks, "MAX_CELLS", 3)

    assert inspect_workbook(rows([1, 2], [3, 4])) == [Finding(FindingCode.TOO_LARGE, 4, 3)]


def test_cells_scattered_far_apart_stop_the_check(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(checks, "MAX_VISITED", 100)

    def fill(workbook: NewWorkbook) -> None:
        sheet = workbook.active
        assert sheet is not None
        sheet["XFD1"] = 1

    [finding] = inspect_workbook(workbook_bytes(fill))

    assert (finding.code, finding.total) == (FindingCode.TOO_LARGE, 100)


def test_too_many_sheets_stop_the_check() -> None:
    def fill(workbook: NewWorkbook) -> None:
        for number in range(50):
            workbook.create_sheet(f"Sheet {number}")

    assert inspect_workbook(workbook_bytes(fill)) == [Finding(FindingCode.TOO_LARGE, 51, 50)]


def test_a_broken_file_is_unreadable() -> None:
    with pytest.raises(UnreadableWorkbookError):
        inspect_workbook(b"PK not a workbook")

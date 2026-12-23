import io
import re
import zipfile

import pytest
from openpyxl import load_workbook

from app.demo.financial import broken_model, healthy_model, weak_model
from app.demo.xlsx import Formula, Sheet, build_xlsx
from app.modules.documents.workbook import FindingCode, inspect_workbook

ARITHMETIC = re.compile(r"[B-J]\d(?:-[B-J]\d)+")


@pytest.mark.parametrize("content", [healthy_model(1_000_000, 900_000, 150_000), weak_model()])
def test_saved_values_agree_with_the_formulas(content: bytes) -> None:
    formulas = load_workbook(io.BytesIO(content))["Project"]
    values = load_workbook(io.BytesIO(content), data_only=True)["Project"]
    checked = 0
    for row in formulas.iter_rows():
        for cell in row:
            text = str(cell.value).removeprefix("=")
            if cell.data_type != "f" or not ARITHMETIC.fullmatch(text):
                continue
            first, *rest = [float(str(values[name].value)) for name in text.split("-")]
            assert values[cell.coordinate].value == pytest.approx(first - sum(rest), abs=0.01)
            checked += 1
    assert checked == 27


def test_good_models_have_no_file_findings() -> None:
    assert inspect_workbook(healthy_model(1_000_000, 900_000, 150_000)) == []
    assert inspect_workbook(weak_model()) == []


def test_the_broken_model_shows_every_kind_of_trouble() -> None:
    findings = {finding.code: finding.places for finding in inspect_workbook(broken_model())}

    assert findings == {
        FindingCode.EXTERNAL_LINKS: ("Model!D4",),
        FindingCode.HIDDEN_SHEETS: ("Draft",),
        FindingCode.FORMULA_ERRORS: ("Model!E7",),
        FindingCode.MOSTLY_CONSTANTS: (),
    }


def test_the_writer_escapes_names_and_formulas() -> None:
    content = build_xlsx([Sheet('A "b" & c', [["x < y", None, Formula('IF(A1<"b",1,0)', 0)]])])

    with zipfile.ZipFile(io.BytesIO(content)) as archive:
        assert "xl/externalLinks/externalLink1.xml" not in archive.namelist()
    sheet = load_workbook(io.BytesIO(content))['A "b" & c']
    assert (sheet["A1"].value, sheet["B1"].value) == ("x < y", None)
    assert sheet["C1"].value == '=IF(A1<"b",1,0)'

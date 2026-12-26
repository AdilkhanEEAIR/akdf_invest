import io
from collections.abc import Sequence

from openpyxl import Workbook
from openpyxl.cell import Cell
from openpyxl.styles import Font, PatternFill
from openpyxl.utils import get_column_letter

MIME_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
HEADER_FILL = PatternFill("solid", fgColor="F6E6E8")
BOLD = Font(bold=True)
INTEGER = "#,##0"
DECIMAL = "#,##0.0"
FIRST_WIDTH = 40
OTHER_WIDTH = 22

Value = str | int | float | None


def _put(cell: Cell, value: Value, *, bold: bool = False) -> None:
    cell.value = value
    if isinstance(value, str):
        cell.data_type = "s"
    elif isinstance(value, float):
        cell.number_format = DECIMAL
    elif isinstance(value, int):
        cell.number_format = INTEGER
    if bold:
        cell.font = BOLD


class SheetBook:
    def __init__(self, note: str) -> None:
        self.workbook = Workbook()
        self.workbook.remove(self.workbook.worksheets[0])
        self.note = note

    def sheet(self, title: str, columns: Sequence[str], rows: Sequence[Sequence[Value]]) -> None:
        sheet = self.workbook.create_sheet(title)
        _put(sheet.cell(row=1, column=1), title, bold=True)
        _put(sheet.cell(row=2, column=1), self.note)
        for index, column in enumerate(columns, start=1):
            cell = sheet.cell(row=4, column=index)
            _put(cell, column, bold=True)
            cell.fill = HEADER_FILL
            sheet.column_dimensions[get_column_letter(index)].width = (
                FIRST_WIDTH if index == 1 else OTHER_WIDTH
            )
        for row_index, row in enumerate(rows, start=5):
            for column_index, value in enumerate(row, start=1):
                _put(sheet.cell(row=row_index, column=column_index), value)
        sheet.freeze_panes = "A5"

    def content(self) -> bytes:
        output = io.BytesIO()
        self.workbook.save(output)
        return output.getvalue()

import io
from copy import copy
from pathlib import Path
from typing import Protocol

from openpyxl import load_workbook

from app.modules.reports.render import (
    Context,
    items_at,
    lookup,
    render_text,
    single_marker,
    strip_table_marker,
    table_path,
)


class Writable(Protocol):
    value: object
    data_type: str


Options = tuple[str, str, Context | None]


def _fill_cell(cell: Writable, text: str, context: Context, options: Options) -> None:
    locale, missing, item = options
    marker = single_marker(text)
    value = lookup(context, marker, item) if marker else None
    if marker and isinstance(value, int | float) and not isinstance(value, bool):
        cell.value = value
        return
    cell.value = render_text(text, context, locale, missing, item)
    cell.data_type = "s"


def render_excel(template: Path, context: Context, locale: str, missing: str) -> bytes:
    workbook = load_workbook(template)
    for sheet in workbook.worksheets:
        row_index = 1
        while row_index <= sheet.max_row:
            first = sheet.cell(row=row_index, column=1).value
            path = table_path(first) if isinstance(first, str) else None
            if path is None:
                for cell in sheet[row_index]:
                    if isinstance(cell.value, str):
                        _fill_cell(cell, cell.value, context, (locale, missing, None))
                row_index += 1
                continue
            template_cells = [
                (
                    cell.column,
                    strip_table_marker(cell.value) if cell.column == 1 else cell.value,
                    copy(cell._style),
                )
                for cell in sheet[row_index]
            ]
            items = items_at(context, path)
            if len(items) > 1:
                sheet.insert_rows(row_index + 1, len(items) - 1)
            for offset, item in enumerate(items or [{}]):
                for column, value, style in template_cells:
                    target = sheet.cell(row=row_index + offset, column=column)
                    target._style = copy(style)
                    if not items:
                        target.value = missing if column == 1 else None
                    elif isinstance(value, str):
                        _fill_cell(target, value, context, (locale, missing, item))
                    else:
                        target.value = value
            row_index += max(len(items), 1)
    output = io.BytesIO()
    workbook.save(output)
    return output.getvalue()

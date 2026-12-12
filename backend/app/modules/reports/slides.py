import io
from copy import deepcopy
from pathlib import Path

from pptx import Presentation
from pptx.shapes.graphfrm import GraphicFrame
from pptx.table import Table, _Row
from pptx.text.text import TextFrame

from app.modules.reports.render import (
    MARKER,
    Context,
    items_at,
    render_text,
    strip_table_marker,
    table_path,
)

Options = tuple[str, str]


def fill_frame(
    frame: TextFrame, context: Context, options: Options, item: Context | None = None
) -> None:
    locale, missing = options
    for paragraph in frame.paragraphs:
        for run in paragraph.runs:
            if MARKER.search(run.text):
                run.text = render_text(run.text, context, locale, missing, item)
        if "{{" in "".join(run.text for run in paragraph.runs) and paragraph.runs:
            merged = "".join(run.text for run in paragraph.runs)
            paragraph.runs[0].text = render_text(merged, context, locale, missing, item)
            for run in paragraph.runs[1:]:
                run.text = ""


def _row_text(row: _Row) -> str:
    return row.cells[0].text_frame.text if len(row.cells) else ""


def fill_table(table: Table, context: Context, options: Options) -> None:
    template_rows = [row for row in table.rows if table_path(_row_text(row))]
    template_elements = {id(row._tr) for row in template_rows}
    for row in table.rows:
        if id(row._tr) not in template_elements:
            for cell in row.cells:
                fill_frame(cell.text_frame, context, options)
    for row in template_rows:
        path = table_path(_row_text(row))
        if path is None:
            continue
        for paragraph in row.cells[0].text_frame.paragraphs:
            for run in paragraph.runs:
                run.text = strip_table_marker(run.text)
        items = items_at(context, path)
        anchor = row._tr
        for item in items:
            copy = deepcopy(row._tr)
            anchor.addnext(copy)
            anchor = copy
            clone = table.rows[list(table._tbl.tr_lst).index(copy)]
            for cell in clone.cells:
                fill_frame(cell.text_frame, context, options, item)
        if items:
            row._tr.getparent().remove(row._tr)
            continue
        for index, cell in enumerate(row.cells):
            cell.text_frame.text = options[1] if index == 0 else ""


def render_slides(template: Path, context: Context, locale: str, missing: str) -> bytes:
    presentation = Presentation(str(template))
    options = (locale, missing)
    for slide in presentation.slides:
        for shape in slide.shapes:
            if isinstance(shape, GraphicFrame) and shape.has_table:
                fill_table(shape.table, context, options)
            elif shape.has_text_frame:
                fill_frame(shape.text_frame, context, options)
    output = io.BytesIO()
    presentation.save(output)
    return output.getvalue()

import io
from copy import deepcopy
from pathlib import Path

from docx import Document
from docx.table import Table
from docx.text.paragraph import Paragraph

from app.modules.reports.render import (
    MARKER,
    Context,
    items_at,
    render_text,
    strip_table_marker,
    table_path,
)

Options = tuple[str, str]


def fill_paragraph(
    paragraph: Paragraph, context: Context, options: Options, item: Context | None = None
) -> None:
    locale, missing = options
    for run in paragraph.runs:
        if MARKER.search(run.text):
            run.text = render_text(run.text, context, locale, missing, item)
    if "{{" in paragraph.text and paragraph.runs:
        merged = render_text(paragraph.text, context, locale, missing, item)
        paragraph.runs[0].text = merged
        for run in paragraph.runs[1:]:
            run.text = ""


def _fill_cells(
    row_cells: list[Paragraph], context: Context, options: Options, item: Context | None
) -> None:
    for paragraph in row_cells:
        fill_paragraph(paragraph, context, options, item)


def fill_table(table: Table, context: Context, options: Options) -> None:
    for row in list(table.rows):
        first = row.cells[0].text
        path = table_path(first)
        if path is None:
            for cell in row.cells:
                _fill_cells(list(cell.paragraphs), context, options, None)
            continue
        for paragraph in row.cells[0].paragraphs:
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
                _fill_cells(list(cell.paragraphs), context, options, item)
        if items:
            row._tr.getparent().remove(row._tr)
            continue
        for index, cell in enumerate(row.cells):
            for paragraph in cell.paragraphs:
                for run in paragraph.runs:
                    run.text = ""
            if index == 0 and cell.paragraphs:
                cell.paragraphs[0].add_run(options[1])


def render_word(template: Path, context: Context, locale: str, missing: str) -> bytes:
    document = Document(str(template))
    options = (locale, missing)
    for table in document.tables:
        fill_table(table, context, options)
    for paragraph in document.paragraphs:
        fill_paragraph(paragraph, context, options)
    for section in document.sections:
        for paragraph in [*section.header.paragraphs, *section.footer.paragraphs]:
            fill_paragraph(paragraph, context, options)
    output = io.BytesIO()
    document.save(output)
    return output.getvalue()

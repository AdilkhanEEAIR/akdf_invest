from pathlib import Path

from docx import Document
from docx.document import Document as DocxDocument
from docx.enum.section import WD_ORIENT
from docx.shared import Cm, Pt
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.worksheet.worksheet import Worksheet
from pptx import Presentation
from pptx.presentation import Presentation as PptxPresentation
from pptx.slide import Slide
from pptx.util import Emu, Inches
from pptx.util import Pt as SlidePt

MONEY = "#,##0"
DECIMAL = "#,##0.0"
HEADER_FILL = PatternFill("solid", fgColor="DDE6F0")
BOLD = Font(bold=True)
INVENTORY_MARGIN = Cm(1.9)
INVENTORY_WIDTHS = (0.4, 2.2, 1.9, 1.7, 0.7, 0.9, 1.7)

APPLICATION_ROWS = (
    ("fields.number", "application.number", None),
    ("fields.status", "application.status", None),
    ("fields.submitted_at", "application.submitted_at", None),
    ("fields.decision_due_at", "application.decision_due_at", None),
    ("fields.legal_name", "company.legal_name", None),
    ("fields.inn", "company.inn", None),
    ("fields.registration_date", "company.registration_date", None),
    ("fields.company_region", "company.region", None),
    ("fields.employees_count", "company.employees_count", MONEY),
    ("fields.director_full_name", "company.director_full_name", None),
    ("fields.title", "project.title", None),
    ("fields.sector", "project.sector", None),
    ("fields.project_region", "project.region", None),
    ("fields.description", "project.description", None),
    ("fields.goals", "project.goals", None),
    ("fields.new_jobs_count", "project.new_jobs_count", MONEY),
    ("fields.implementation_months", "project.implementation_months", MONEY),
    ("fields.total_project_cost", "finance.total_project_cost", MONEY),
    ("fields.requested_amount", "finance.requested_amount", MONEY),
    ("fields.own_contribution", "finance.own_contribution", MONEY),
    ("fields.other_financing", "finance.other_financing", MONEY),
    ("fields.fund_share_percent", "finance.fund_share_percent", DECIMAL),
    ("fields.investment_term_months", "finance.investment_term_months", MONEY),
    ("fields.payback_months", "finance.payback_months", MONEY),
    ("fields.projected_annual_revenue", "finance.projected_annual_revenue", MONEY),
    ("fields.projected_annual_net_profit", "finance.projected_annual_net_profit", MONEY),
    ("fields.exit_strategy", "finance.exit_strategy", None),
    ("fields.fund_name", "meta.fund_name", None),
    ("fields.generated_at", "meta.generated_at", None),
    ("fields.generated_by", "meta.generated_by", None),
)


def marker(path: str) -> str:
    return "{{" + path + "}}"


def label(path: str) -> str:
    return marker(f"label.{path}")


def _header(sheet: Worksheet, row: int, labels: list[str]) -> None:
    for column, path in enumerate(labels, start=1):
        cell = sheet.cell(row=row, column=column, value=label(path))
        cell.font = BOLD
        cell.fill = HEADER_FILL


def build_excel_template(path: Path) -> None:
    workbook = Workbook()
    application = workbook.active
    application.title = "Application"
    application["A1"] = marker("meta.disclaimer")
    application["A1"].font = Font(italic=True)
    for index, (name, value, number_format) in enumerate(APPLICATION_ROWS, start=3):
        application.cell(row=index, column=1, value=label(name)).font = BOLD
        cell = application.cell(row=index, column=2, value=marker(value))
        cell.alignment = Alignment(wrap_text=True, vertical="top")
        if number_format:
            cell.number_format = number_format
    application.column_dimensions["A"].width = 34
    application.column_dimensions["B"].width = 70

    rules = workbook.create_sheet("Rules")
    rules["A1"] = label("columns.overall")
    rules["A1"].font = BOLD
    rules["B1"] = marker("rules.overall")
    _header(
        rules,
        3,
        [
            "columns.code",
            "columns.status",
            "columns.actual",
            "columns.threshold",
            "columns.explanation",
        ],
    )
    rules.append(
        ["{{#rules.rows}}{{code}}", "{{status}}", "{{actual}}", "{{threshold}}", "{{explanation}}"]
    )

    comparison = workbook.create_sheet("Comparison")
    _header(
        comparison,
        1,
        [
            "columns.field",
            "columns.form_value",
            "columns.document_value",
            "columns.status",
            "columns.deviation_percent",
            "columns.explanation",
        ],
    )
    comparison.append(
        [
            "{{#comparison.rows}}{{field}}",
            "{{form_value}}",
            "{{document_value}}",
            "{{status}}",
            "{{deviation_percent}}",
            "{{explanation}}",
        ]
    )
    for column in ("B", "C"):
        comparison[f"{column}2"].number_format = MONEY
    comparison["E2"].number_format = DECIMAL

    risk = workbook.create_sheet("Risk")
    for row, (name, value) in enumerate(
        (
            ("columns.score", "risk.score"),
            ("columns.band", "risk.band"),
            ("columns.model_version", "risk.model_version"),
        ),
        start=1,
    ):
        risk.cell(row=row, column=1, value=label(name)).font = BOLD
        risk.cell(row=row, column=2, value=marker(value))
    risk["B1"].number_format = DECIMAL
    risk["A4"] = label("sections.risk_note")
    risk["A4"].font = Font(italic=True)
    _header(risk, 6, ["columns.feature", "columns.value", "columns.contribution"])
    risk.append(["{{#risk.contributions}}{{feature}}", "{{value}}", "{{contribution}}"])
    risk["C7"].number_format = "0.000"
    for sheet in (rules, comparison, risk):
        for column in "ABCDEF":
            sheet.column_dimensions[column].width = 22
    path.parent.mkdir(parents=True, exist_ok=True)
    workbook.save(path)


MEMO_SECTIONS: tuple[tuple[str, tuple[tuple[str, str], ...]], ...] = (
    (
        "company",
        (
            ("fields.legal_name", "company.legal_name"),
            ("fields.inn", "company.inn"),
            ("fields.registration_date", "company.registration_date"),
            ("fields.company_region", "company.region"),
            ("fields.employees_count", "company.employees_count"),
            ("fields.director_full_name", "company.director_full_name"),
        ),
    ),
    (
        "project",
        (
            ("fields.title", "project.title"),
            ("fields.sector", "project.sector"),
            ("fields.project_region", "project.region"),
            ("fields.description", "project.description"),
            ("fields.goals", "project.goals"),
            ("fields.new_jobs_count", "project.new_jobs_count"),
            ("fields.implementation_months", "project.implementation_months"),
        ),
    ),
    (
        "finance",
        (
            ("fields.total_project_cost", "finance.total_project_cost"),
            ("fields.requested_amount", "finance.requested_amount"),
            ("fields.own_contribution", "finance.own_contribution"),
            ("fields.other_financing", "finance.other_financing"),
            ("fields.fund_share_percent", "finance.fund_share_percent"),
            ("fields.investment_term_months", "finance.investment_term_months"),
            ("fields.payback_months", "finance.payback_months"),
            ("fields.projected_annual_revenue", "finance.projected_annual_revenue"),
            ("fields.projected_annual_net_profit", "finance.projected_annual_net_profit"),
            ("fields.exit_strategy", "finance.exit_strategy"),
        ),
    ),
)


def add_pairs(document: DocxDocument, rows: tuple[tuple[str, str], ...]) -> None:
    table = document.add_table(rows=0, cols=2)
    table.style = "Table Grid"
    for name, value in rows:
        cells = table.add_row().cells
        cells[0].text = label(name)
        cells[1].text = marker(value)


def add_grid(document: DocxDocument, headers: list[str], row: list[str]) -> None:
    table = document.add_table(rows=2, cols=len(headers))
    table.style = "Table Grid"
    for index, header in enumerate(headers):
        cell = table.rows[0].cells[index]
        cell.text = label(header)
        cell.paragraphs[0].runs[0].bold = True
        table.rows[1].cells[index].text = row[index]


def build_memorandum_template(path: Path) -> None:
    document = Document()
    document.styles["Normal"].font.size = Pt(10)
    document.add_heading(label("sections.title"), level=0)
    document.add_paragraph(marker("application.number") + " · " + marker("project.title"))
    document.add_paragraph(marker("meta.disclaimer")).runs[0].italic = True
    add_pairs(
        document,
        (
            ("fields.status", "application.status"),
            ("fields.submitted_at", "application.submitted_at"),
            ("fields.decision_due_at", "application.decision_due_at"),
            ("fields.fund_name", "meta.fund_name"),
            ("fields.generated_at", "meta.generated_at"),
            ("fields.generated_by", "meta.generated_by"),
        ),
    )
    for section, rows in MEMO_SECTIONS:
        document.add_heading(label(f"sections.{section}"), level=1)
        add_pairs(document, rows)
    document.add_heading(label("sections.rules"), level=1)
    document.add_paragraph(label("columns.overall") + ": " + marker("rules.overall"))
    add_grid(
        document,
        [
            "columns.code",
            "columns.status",
            "columns.actual",
            "columns.threshold",
            "columns.explanation",
        ],
        ["{{#rules.rows}}{{code}}", "{{status}}", "{{actual}}", "{{threshold}}", "{{explanation}}"],
    )
    document.add_heading(label("sections.comparison"), level=1)
    add_grid(
        document,
        [
            "columns.field",
            "columns.form_value",
            "columns.document_value",
            "columns.status",
            "columns.explanation",
        ],
        [
            "{{#comparison.rows}}{{field}}",
            "{{form_value}}",
            "{{document_value}}",
            "{{status}}",
            "{{explanation}}",
        ],
    )
    document.add_heading(label("sections.risk"), level=1)
    add_pairs(
        document,
        (
            ("columns.score", "risk.score"),
            ("columns.band", "risk.band"),
            ("columns.model_version", "risk.model_version"),
        ),
    )
    document.add_paragraph(label("sections.risk_note")).runs[0].italic = True
    add_grid(
        document,
        ["columns.feature", "columns.value", "columns.contribution"],
        ["{{#risk.contributions}}{{feature}}", "{{value}}", "{{contribution}}"],
    )
    document.add_heading(label("sections.ai"), level=1)
    document.add_paragraph(label("sections.ai_note")).runs[0].italic = True
    document.add_paragraph(marker("ai.summary"))
    add_grid(document, ["columns.strengths"], ["{{#ai.strengths}}{{text}}"])
    add_grid(
        document,
        ["columns.weaknesses", "columns.severity"],
        ["{{#ai.weaknesses}}{{text}}", "{{severity}}"],
    )
    document.add_heading(label("sections.conclusion"), level=1)
    add_pairs(
        document,
        (
            ("columns.recommendation", "conclusion.recommendation"),
            ("columns.conclusion_summary", "conclusion.summary"),
            ("columns.strengths", "conclusion.strengths"),
            ("columns.conclusion_risks", "conclusion.risks"),
            ("columns.conclusion_conditions", "conclusion.conditions"),
        ),
    )
    document.sections[0].footer.paragraphs[0].text = marker("meta.disclaimer")
    path.parent.mkdir(parents=True, exist_ok=True)
    document.save(str(path))


def build_protocol_template(path: Path) -> None:
    document = Document()
    document.styles["Normal"].font.size = Pt(10.5)
    document.add_heading(label("protocol.title"), level=0)
    document.add_paragraph(marker("application.number") + " · " + marker("project.title"))
    document.add_paragraph(marker("meta.disclaimer")).runs[0].italic = True
    add_pairs(
        document,
        (
            ("fields.fund_name", "meta.fund_name"),
            ("fields.legal_name", "company.legal_name"),
            ("protocol.round", "voting.position"),
            ("protocol.opened_at", "voting.opened_at"),
            ("protocol.closed_at", "voting.closed_at"),
            ("protocol.members_count", "voting.members_count"),
            ("protocol.quorum", "voting.quorum"),
        ),
    )
    document.add_heading(label("protocol.question_title"), level=1)
    document.add_paragraph(label("protocol.question"))
    add_pairs(
        document,
        (
            ("protocol.amount", "voting.amount"),
            ("protocol.share", "voting.share_percent"),
            ("columns.conclusion_conditions", "voting.conditions"),
            ("protocol.rationale", "voting.rationale"),
        ),
    )
    document.add_heading(label("protocol.votes"), level=1)
    add_grid(
        document,
        ["protocol.member", "protocol.choice", "protocol.explanation", "protocol.signature"],
        ["{{#voting.votes}}{{name}}", "{{choice}}", "{{explanation}}", ""],
    )
    document.add_heading(label("protocol.dissents"), level=1)
    add_grid(
        document,
        ["protocol.member", "protocol.dissent"],
        ["{{#voting.dissents}}{{name}}", "{{text}}"],
    )
    document.add_heading(label("protocol.result"), level=1)
    document.add_paragraph(marker("voting.result")).runs[0].bold = True
    add_pairs(
        document,
        (
            ("protocol.in_favour", "voting.in_favour"),
            ("protocol.against", "voting.against"),
            ("protocol.abstained", "voting.abstained"),
            ("protocol.recused", "voting.recused"),
            ("protocol.silent", "voting.silent"),
            ("protocol.reasons", "voting.reasons"),
        ),
    )
    document.add_paragraph(
        label("fields.generated_at")
        + ": "
        + marker("meta.generated_at")
        + " · "
        + marker("meta.generated_by")
    )
    document.sections[0].footer.paragraphs[0].text = marker("meta.disclaimer")
    path.parent.mkdir(parents=True, exist_ok=True)
    document.save(str(path))


def new_document(title: str, subtitle: str | None = None) -> DocxDocument:
    document = Document()
    document.styles["Normal"].font.size = Pt(10)
    document.add_heading(label(title), level=0)
    if subtitle:
        document.add_paragraph(subtitle)
    document.add_paragraph(marker("meta.disclaimer")).runs[0].italic = True
    document.sections[0].footer.paragraphs[0].text = marker("meta.disclaimer")
    return document


def _dossier_part(title: str) -> DocxDocument:
    return new_document(title, marker("application.number") + " · " + marker("project.title"))


def build_inventory_template(path: Path) -> None:
    document = _dossier_part("dossier.inventory")
    section = document.sections[0]
    section.orientation = WD_ORIENT.LANDSCAPE
    section.page_width, section.page_height = section.page_height, section.page_width
    section.left_margin = INVENTORY_MARGIN
    section.right_margin = INVENTORY_MARGIN
    section.top_margin = INVENTORY_MARGIN
    section.bottom_margin = INVENTORY_MARGIN
    add_pairs(
        document,
        (
            ("fields.legal_name", "company.legal_name"),
            ("fields.status", "application.status"),
            ("fields.generated_at", "meta.generated_at"),
            ("fields.generated_by", "meta.generated_by"),
        ),
    )
    document.add_heading(label("dossier.files"), level=1)
    add_grid(
        document,
        [
            "dossier.position",
            "dossier.name",
            "dossier.path",
            "dossier.original",
            "dossier.version",
            "dossier.date",
            "dossier.sha256",
        ],
        [
            "{{#files}}{{position}}",
            "{{name}}",
            "{{path}}",
            "{{original}}",
            "{{version}}",
            "{{date}}",
            "{{sha256}}",
        ],
    )
    table = document.tables[-1]
    table.autofit = False
    for index, width in enumerate(INVENTORY_WIDTHS):
        for row in table.rows:
            row.cells[index].width = Inches(width)
    table.rows[1].cells[-1].paragraphs[0].runs[0].font.size = Pt(7)
    document.add_heading(label("dossier.left_out"), level=1)
    document.add_paragraph(marker("left_out"))
    path.parent.mkdir(parents=True, exist_ok=True)
    document.save(str(path))


def build_history_template(path: Path) -> None:
    document = _dossier_part("dossier.history")
    document.add_heading(label("dossier.decision"), level=1)
    add_pairs(
        document,
        (
            ("protocol.result", "decision.outcome"),
            ("protocol.amount", "decision.amount"),
            ("protocol.share", "decision.share_percent"),
            ("columns.conclusion_conditions", "decision.conditions"),
            ("protocol.rationale", "decision.rationale"),
        ),
    )
    document.add_heading(label("dossier.statuses"), level=1)
    add_grid(
        document,
        ["dossier.date", "columns.status", "dossier.actor", "dossier.comment"],
        ["{{#history}}{{at}}", "{{status}}", "{{actor}}", "{{comment}}"],
    )
    path.parent.mkdir(parents=True, exist_ok=True)
    document.save(str(path))


SLIDE_WIDTH = Inches(13.333)
SLIDE_HEIGHT = Inches(7.5)
MARGIN = Inches(0.6)
CONTENT_WIDTH = Emu(SLIDE_WIDTH - 2 * MARGIN)


def _text_box(slide: Slide, top: float, height: float, lines: list[str], size: int = 16) -> None:
    box = slide.shapes.add_textbox(MARGIN, Inches(top), CONTENT_WIDTH, Inches(height))
    frame = box.text_frame
    frame.word_wrap = True
    for index, line in enumerate(lines):
        paragraph = frame.paragraphs[0] if index == 0 else frame.add_paragraph()
        run = paragraph.add_run()
        run.text = line
        run.font.size = SlidePt(size)


def _slide(presentation: PptxPresentation, title: str) -> Slide:
    slide: Slide = presentation.slides.add_slide(presentation.slide_layouts[6])
    _text_box(slide, 0.4, 0.9, [title], 30)
    _text_box(slide, 6.9, 0.4, [marker("meta.disclaimer")], 10)
    return slide


def _lines(rows: tuple[tuple[str, str], ...]) -> list[str]:
    return [f"{label(name)}: {marker(value)}" for name, value in rows]


def _slide_table(slide: Slide, top: float, headers: list[str], row: list[str]) -> None:
    frame = slide.shapes.add_table(2, len(headers), MARGIN, Inches(top), CONTENT_WIDTH, Inches(0.8))
    table = frame.table
    for index, header in enumerate(headers):
        table.cell(0, index).text = label(header)
        table.cell(1, index).text = row[index]
        for cell in (table.cell(0, index), table.cell(1, index)):
            for paragraph in cell.text_frame.paragraphs:
                for run in paragraph.runs:
                    run.font.size = SlidePt(11)


def build_presentation_template(path: Path) -> None:
    presentation = Presentation()
    presentation.slide_width = SLIDE_WIDTH
    presentation.slide_height = SLIDE_HEIGHT
    title = _slide(presentation, label("sections.presentation"))
    _text_box(
        title,
        2.0,
        3.5,
        [
            marker("application.number") + " · " + marker("project.title"),
            marker("company.legal_name"),
            label("fields.fund_name") + ": " + marker("meta.fund_name"),
            label("fields.generated_at") + ": " + marker("meta.generated_at"),
        ],
        22,
    )
    for section, rows in MEMO_SECTIONS:
        slide = _slide(presentation, label(f"sections.{section}"))
        _text_box(slide, 1.5, 5.2, _lines(rows), 15)
    rules = _slide(presentation, label("sections.rules"))
    _text_box(rules, 1.4, 0.6, [label("columns.overall") + ": " + marker("rules.overall")], 18)
    _slide_table(
        rules,
        2.2,
        ["columns.code", "columns.status", "columns.explanation"],
        ["{{#rules.rows}}{{code}}", "{{status}}", "{{explanation}}"],
    )
    risk = _slide(presentation, label("sections.risk") + " · " + label("sections.ai"))
    _text_box(
        risk,
        1.4,
        5.4,
        [
            label("columns.score") + ": " + marker("risk.score"),
            label("columns.band") + ": " + marker("risk.band"),
            label("columns.model_version") + ": " + marker("risk.model_version"),
            label("sections.risk_note"),
            "",
            marker("ai.summary"),
            label("sections.ai_note"),
        ],
        14,
    )
    conclusion = _slide(presentation, label("sections.conclusion"))
    _text_box(
        conclusion,
        1.5,
        5.2,
        _lines(
            (
                ("columns.recommendation", "conclusion.recommendation"),
                ("columns.conclusion_summary", "conclusion.summary"),
                ("columns.conclusion_risks", "conclusion.risks"),
                ("columns.conclusion_conditions", "conclusion.conditions"),
            )
        ),
        16,
    )
    path.parent.mkdir(parents=True, exist_ok=True)
    presentation.save(str(path))

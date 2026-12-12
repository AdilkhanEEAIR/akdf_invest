from pathlib import Path

from docx import Document
from docx.document import Document as DocxDocument
from docx.shared import Pt
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.worksheet.worksheet import Worksheet

MONEY = "#,##0"
DECIMAL = "#,##0.0"
HEADER_FILL = PatternFill("solid", fgColor="DDE6F0")
BOLD = Font(bold=True)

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


def _marker(path: str) -> str:
    return "{{" + path + "}}"


def _label(path: str) -> str:
    return _marker(f"label.{path}")


def _header(sheet: Worksheet, row: int, labels: list[str]) -> None:
    for column, path in enumerate(labels, start=1):
        cell = sheet.cell(row=row, column=column, value=_label(path))
        cell.font = BOLD
        cell.fill = HEADER_FILL


def build_excel_template(path: Path) -> None:
    workbook = Workbook()
    application = workbook.active
    application.title = "Application"
    application["A1"] = _marker("meta.disclaimer")
    application["A1"].font = Font(italic=True)
    for index, (label, value, number_format) in enumerate(APPLICATION_ROWS, start=3):
        application.cell(row=index, column=1, value=_label(label)).font = BOLD
        cell = application.cell(row=index, column=2, value=_marker(value))
        cell.alignment = Alignment(wrap_text=True, vertical="top")
        if number_format:
            cell.number_format = number_format
    application.column_dimensions["A"].width = 34
    application.column_dimensions["B"].width = 70

    rules = workbook.create_sheet("Rules")
    rules["A1"] = _label("columns.overall")
    rules["A1"].font = BOLD
    rules["B1"] = _marker("rules.overall")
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
    for row, (label, value) in enumerate(
        (
            ("columns.score", "risk.score"),
            ("columns.band", "risk.band"),
            ("columns.model_version", "risk.model_version"),
        ),
        start=1,
    ):
        risk.cell(row=row, column=1, value=_label(label)).font = BOLD
        risk.cell(row=row, column=2, value=_marker(value))
    risk["B1"].number_format = DECIMAL
    risk["A4"] = _label("sections.risk_note")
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


def _pairs(document: DocxDocument, rows: tuple[tuple[str, str], ...]) -> None:
    table = document.add_table(rows=0, cols=2)
    table.style = "Table Grid"
    for label, value in rows:
        cells = table.add_row().cells
        cells[0].text = _label(label)
        cells[1].text = _marker(value)


def _grid(document: DocxDocument, headers: list[str], row: list[str]) -> None:
    table = document.add_table(rows=2, cols=len(headers))
    table.style = "Table Grid"
    for index, header in enumerate(headers):
        cell = table.rows[0].cells[index]
        cell.text = _label(header)
        cell.paragraphs[0].runs[0].bold = True
        table.rows[1].cells[index].text = row[index]


def build_memorandum_template(path: Path) -> None:
    document = Document()
    document.styles["Normal"].font.size = Pt(10)
    document.add_heading(_label("sections.title"), level=0)
    document.add_paragraph(_marker("application.number") + " · " + _marker("project.title"))
    document.add_paragraph(_marker("meta.disclaimer")).runs[0].italic = True
    _pairs(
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
        document.add_heading(_label(f"sections.{section}"), level=1)
        _pairs(document, rows)
    document.add_heading(_label("sections.rules"), level=1)
    document.add_paragraph(_label("columns.overall") + ": " + _marker("rules.overall"))
    _grid(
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
    document.add_heading(_label("sections.comparison"), level=1)
    _grid(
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
    document.add_heading(_label("sections.risk"), level=1)
    _pairs(
        document,
        (
            ("columns.score", "risk.score"),
            ("columns.band", "risk.band"),
            ("columns.model_version", "risk.model_version"),
        ),
    )
    document.add_paragraph(_label("sections.risk_note")).runs[0].italic = True
    _grid(
        document,
        ["columns.feature", "columns.value", "columns.contribution"],
        ["{{#risk.contributions}}{{feature}}", "{{value}}", "{{contribution}}"],
    )
    document.add_heading(_label("sections.ai"), level=1)
    document.add_paragraph(_label("sections.ai_note")).runs[0].italic = True
    document.add_paragraph(_marker("ai.summary"))
    _grid(document, ["columns.strengths"], ["{{#ai.strengths}}{{text}}"])
    _grid(
        document,
        ["columns.weaknesses", "columns.severity"],
        ["{{#ai.weaknesses}}{{text}}", "{{severity}}"],
    )
    document.add_heading(_label("sections.conclusion"), level=1)
    _pairs(
        document,
        (
            ("columns.recommendation", "conclusion.recommendation"),
            ("columns.conclusion_summary", "conclusion.summary"),
            ("columns.strengths", "conclusion.strengths"),
            ("columns.conclusion_risks", "conclusion.risks"),
            ("columns.conclusion_conditions", "conclusion.conditions"),
        ),
    )
    document.sections[0].footer.paragraphs[0].text = _marker("meta.disclaimer")
    path.parent.mkdir(parents=True, exist_ok=True)
    document.save(str(path))

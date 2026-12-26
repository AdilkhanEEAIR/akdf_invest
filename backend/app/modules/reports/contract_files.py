from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Pt
from sqlalchemy.orm import Session

from app.modules.reports.meeting_files import DASH, FileRequest, fund_info
from app.modules.reports.render import Context
from app.modules.reports.word import render_word

SAMPLE = "Образец. Синтетические данные. Юридической силы не имеет."
PARTIES = (
    ("Фонд", "{{contract.fund_name}}"),
    ("Представитель фонда", "{{contract.fund_signatory}}"),
    ("Компания", "{{contract.company_name}}"),
    ("ИНН", "{{contract.company_inn}}"),
    ("Адрес", "{{contract.company_address}}"),
    ("Представитель компании", "{{contract.company_director}}"),
)
FINAL = (
    (
        "Прочее",
        (
            "Стороны решают споры переговорами, а если договориться не удалось, в суде.",
            "Договор меняется только письменно и по согласию обеих сторон.",
            "Договор вступает в силу после подписи обеих сторон.",
        ),
    ),
)
Sections = tuple[tuple[str, tuple[str, ...]], ...]
INVESTMENT: Sections = (
    (
        "Предмет",
        (
            "Фонд вкладывает {{contract.amount}} долларов США в капитал Компании для проекта "
            "«{{contract.project_title}}».",
            "Взамен Фонд получает долю {{contract.share_percent}} % в капитале Компании.",
            "Основание: заявка {{contract.application_number}} и решение правления Фонда "
            "от {{contract.decision_on}}.",
        ),
    ),
    (
        "Перечисление денег",
        (
            "Деньги перечисляются частями по плану выплат на счёт: {{contract.company_account}}.",
            "Каждая часть перечисляется после того, как выполнены связанные с ней условия.",
        ),
    ),
    ("Условия правления", ("{{contract.conditions}}",)),
    ("Особые условия", ("{{contract.special_terms}}",)),
    (
        "Обязанности Компании",
        (
            "Тратить деньги только на проект и подтверждать расходы по запросу Фонда.",
            "Передавать Фонду отчёт каждый квартал и показывать площадку проекта.",
            "Сообщать Фонду о событиях, которые мешают проекту, в течение десяти рабочих дней.",
        ),
    ),
    (
        "Выход Фонда",
        ("Фонд планирует выйти из капитала Компании до {{contract.planned_exit_on}}.",),
    ),
    *FINAL,
)
SHAREHOLDERS: Sections = (
    (
        "Участники",
        (
            "До вложения Фонда доли в Компании принадлежат: {{contract.founders}}.",
            "После вложения доля Фонда составляет {{contract.share_percent}} %, доли остальных "
            "участников уменьшаются пропорционально.",
            "Соглашение связано с проектом «{{contract.project_title}}», заявка "
            "{{contract.application_number}}, решение правления от {{contract.decision_on}}.",
        ),
    ),
    (
        "Управление",
        (
            "Без согласия Фонда Компания не меняет устав, не продаёт основные активы и не берёт "
            "займы больше четверти вложенной Фондом суммы.",
            "Фонд получает отчётность Компании каждый квартал.",
        ),
    ),
    (
        "Продажа долей",
        (
            "Участник, который продаёт долю, сначала предлагает её остальным участникам.",
            "Если участники продают контроль над Компанией, Фонд может продать свою долю "
            "на тех же условиях.",
        ),
    ),
    ("Условия правления", ("{{contract.conditions}}",)),
    ("Особые условия", ("{{contract.special_terms}}",)),
    (
        "Выход Фонда",
        ("Фонд планирует выйти из капитала Компании до {{contract.planned_exit_on}}.",),
    ),
    *FINAL,
)


def _build(path: Path, title: str, sections: Sections) -> None:
    document = Document()
    document.styles["Normal"].font.size = Pt(11)
    document.add_paragraph(SAMPLE).runs[0].italic = True
    heading = document.add_heading(title, level=1)
    heading.alignment = WD_ALIGN_PARAGRAPH.CENTER
    document.add_paragraph("№ {{contract.number}}").alignment = WD_ALIGN_PARAGRAPH.CENTER
    table = document.add_table(rows=0, cols=2)
    table.style = "Light Grid Accent 1"
    for name, value in PARTIES:
        cells = table.add_row().cells
        cells[0].text, cells[1].text = name, value
    for position, (name, clauses) in enumerate(sections, start=1):
        document.add_heading(f"{position}. {name}", level=2)
        for index, clause in enumerate(clauses, start=1):
            document.add_paragraph(f"{position}.{index}. {clause}")
    document.add_heading("Подписи", level=2)
    for side, person in (("Фонд", "fund_signatory"), ("Компания", "company_director")):
        document.add_paragraph(f"{side}: ____________________ {{{{contract.{person}}}}}")
    document.sections[0].footer.paragraphs[0].text = SAMPLE
    document.save(str(path))


def build_investment_contract(path: Path) -> None:
    _build(path, "Договор об инвестициях", INVESTMENT)


def build_shareholders_contract(path: Path) -> None:
    _build(path, "Соглашение участников", SHAREHOLDERS)


def contract_document(session: Session, templates_dir: Path, kind: str, terms: Context) -> bytes:
    folder = FileRequest(templates_dir, "ru").folder(fund_info(session).code)
    return render_word(folder / f"contract_{kind}.docx", {"contract": terms}, "ru", DASH)

from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Pt
from sqlalchemy.orm import Session

from app.modules.reports.contract_files import SAMPLE
from app.modules.reports.meeting_files import DASH, FileRequest, fund_info
from app.modules.reports.render import Context
from app.modules.reports.word import render_word


def build_outgoing_letter(path: Path) -> None:
    document = Document()
    document.styles["Normal"].font.size = Pt(11)
    document.add_paragraph(SAMPLE).runs[0].italic = True
    document.add_paragraph("Номер: {{letter.number}}\nДата: {{letter.date}}")
    receiver = document.add_paragraph("{{letter.counterparty}}")
    receiver.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    document.add_heading("{{letter.subject}}", level=1)
    document.add_paragraph("{{letter.body}}")
    document.add_paragraph("Подпись: ____________________")
    document.sections[0].footer.paragraphs[0].text = SAMPLE
    document.save(str(path))


def letter_document(session: Session, templates_dir: Path, letter: Context) -> bytes:
    folder = FileRequest(templates_dir, "ru").folder(fund_info(session).code)
    return render_word(folder / "letter_outgoing.docx", {"letter": letter}, "ru", DASH)

from collections.abc import Callable
from pathlib import Path

from app.modules.reports.contract_files import (
    build_investment_contract,
    build_shareholders_contract,
)
from app.modules.reports.correspondence_files import build_outgoing_letter
from app.modules.reports.letter import build_approval_letter, build_rejection_letter
from app.modules.reports.meeting_templates import (
    build_agenda_template,
    build_extract_template,
    build_meeting_protocol_template,
)
from app.modules.reports.template_builder import (
    build_excel_template,
    build_history_template,
    build_inventory_template,
    build_memorandum_template,
    build_presentation_template,
    build_protocol_template,
)

BUILDERS: dict[str, Callable[[Path], None]] = {
    "export.xlsx": build_excel_template,
    "memorandum.docx": build_memorandum_template,
    "presentation.pptx": build_presentation_template,
    "board_protocol.docx": build_protocol_template,
    "inventory.docx": build_inventory_template,
    "history.docx": build_history_template,
    "agenda.docx": build_agenda_template,
    "meeting_protocol.docx": build_meeting_protocol_template,
    "meeting_extract.docx": build_extract_template,
    "letter_approved.docx": build_approval_letter,
    "letter_rejected.docx": build_rejection_letter,
    "letter_outgoing.docx": build_outgoing_letter,
    "contract_investment.docx": build_investment_contract,
    "contract_shareholders.docx": build_shareholders_contract,
}


def build_templates(output: Path) -> None:
    output.mkdir(parents=True, exist_ok=True)
    for name, build in BUILDERS.items():
        build(output / name)

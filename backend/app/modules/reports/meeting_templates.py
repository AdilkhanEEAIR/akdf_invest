from pathlib import Path

from app.modules.reports.template_builder import (
    add_grid,
    add_pairs,
    label,
    marker,
    new_document,
)

ABOUT = (
    ("meeting.number", "meeting.number"),
    ("meeting.held_at", "meeting.held_at"),
    ("meeting.place", "meeting.place"),
    ("fields.fund_name", "meta.fund_name"),
)
AGENDA = (
    ("meeting.position", "{{#meeting.items}}{{position}}"),
    ("meeting.application", "{{application}}"),
    ("fields.legal_name", "{{company}}"),
    ("fields.requested_amount", "{{amount}}"),
    ("meeting.speaker", "{{speaker}}"),
)
RESULTS = (
    ("meeting.position", "{{#meeting.items}}{{position}}"),
    ("meeting.application", "{{application}}"),
    ("fields.legal_name", "{{company}}"),
    ("meeting.speaker", "{{speaker}}"),
    ("meeting.outcome", "{{outcome}}"),
    ("meeting.votes", "{{votes}}"),
)


def _made() -> str:
    return (
        label("fields.generated_at")
        + ": "
        + marker("meta.generated_at")
        + " · "
        + marker("meta.generated_by")
    )


def build_agenda_template(path: Path) -> None:
    document = new_document("meeting.agenda_title")
    add_pairs(document, ABOUT)
    document.add_heading(label("meeting.agenda"), level=1)
    add_grid(document, [name for name, _ in AGENDA], [value for _, value in AGENDA])
    document.add_paragraph(_made())
    document.save(str(path))


def build_meeting_protocol_template(path: Path) -> None:
    document = new_document("meeting.protocol_title")
    add_pairs(document, ABOUT)
    document.add_heading(label("meeting.decided"), level=1)
    add_grid(document, [name for name, _ in RESULTS], [value for _, value in RESULTS])
    document.add_heading(label("protocol.dissents"), level=1)
    add_grid(
        document,
        ["meeting.application", "protocol.member", "protocol.dissent"],
        ["{{#meeting.dissents}}{{application}}", "{{name}}", "{{text}}"],
    )
    document.add_paragraph(label("meeting.chair") + ": ____________________")
    document.add_paragraph(_made())
    document.save(str(path))


def build_extract_template(path: Path) -> None:
    document = new_document("meeting.extract_title")
    add_pairs(
        document,
        (
            *ABOUT,
            ("fields.number", "item.number"),
            ("fields.title", "item.title"),
            ("fields.legal_name", "item.company"),
        ),
    )
    document.add_heading(label("meeting.decided"), level=1)
    document.add_paragraph(marker("item.outcome")).runs[0].bold = True
    add_pairs(
        document,
        (
            ("protocol.amount", "item.approved_amount"),
            ("protocol.share", "item.approved_share"),
            ("columns.conclusion_conditions", "item.conditions"),
            ("meeting.votes", "item.votes"),
        ),
    )
    document.add_paragraph(label("meeting.secretary") + ": ____________________")
    document.add_paragraph(_made())
    document.save(str(path))

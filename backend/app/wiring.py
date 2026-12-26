from app.core import events
from app.modules.ai import public as ai
from app.modules.applications.public import set_documents_providers, set_review_state_provider
from app.modules.correspondence import public as correspondence
from app.modules.counterparties import public as counterparties
from app.modules.documents.public import (
    create_items,
    missing_codes,
    pending_codes,
    review_states,
)
from app.modules.portfolio import public as portfolio
from app.modules.scoring import public as scoring


def connect_modules() -> None:
    set_documents_providers(missing_codes, pending_codes)
    set_review_state_provider(review_states)
    events.reset()
    events.subscribe(events.ApplicationCreated, create_items)
    events.subscribe(events.ApplicationSubmitted, ai.on_application_submitted)
    events.subscribe(events.ApplicationSubmitted, counterparties.on_application_submitted)
    events.subscribe(events.DocumentTextExtracted, ai.on_document_text_extracted)
    events.subscribe(events.WorkbookChecked, ai.on_workbook_checked)
    events.subscribe(events.StatementUploaded, ai.on_statement_uploaded)
    events.subscribe(events.PrescreeningCompleted, scoring.on_prescreening_completed)
    events.subscribe(events.ApplicationApproved, portfolio.on_application_approved)
    events.subscribe(events.AssignmentChanged, correspondence.on_assignment_changed)

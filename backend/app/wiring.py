from app.core import events
from app.modules.ai import public as ai
from app.modules.applications.public import set_documents_provider
from app.modules.documents.public import attached_kinds


def connect_modules() -> None:
    set_documents_provider(attached_kinds)
    events.reset()
    events.subscribe(events.ApplicationSubmitted, ai.on_application_submitted)
    events.subscribe(events.DocumentTextExtracted, ai.on_document_text_extracted)

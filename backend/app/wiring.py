from app.modules.applications.public import set_documents_provider
from app.modules.documents.public import attached_kinds


def connect_modules() -> None:
    set_documents_provider(attached_kinds)

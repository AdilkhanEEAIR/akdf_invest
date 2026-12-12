from uuid import UUID

from sqlalchemy.orm import Session

from app.modules.ai.analysis_service import current_analysis
from app.modules.ai.models import AnalysisKind


def current_result(
    session: Session, application_id: UUID, kind: AnalysisKind
) -> dict[str, object] | None:
    analysis = current_analysis(session, application_id, kind)
    return analysis.result if analysis is not None else None

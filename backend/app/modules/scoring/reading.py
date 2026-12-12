from dataclasses import dataclass
from uuid import UUID

from sqlalchemy.orm import Session

from app.modules.scoring.models import RiskModel
from app.modules.scoring.service import latest_score


@dataclass(frozen=True)
class ScoreSummary:
    score: float
    band: str
    model_version: str
    contributions: list[dict[str, object]]


def score_summary(session: Session, application_id: UUID) -> ScoreSummary | None:
    score = latest_score(session, application_id)
    if score is None:
        return None
    model = session.get(RiskModel, score.risk_model_id)
    return ScoreSummary(
        score=score.score,
        band=score.band,
        model_version=model.version if model else "",
        contributions=list(score.contributions),
    )

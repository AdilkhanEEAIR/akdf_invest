from collections.abc import Collection
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modules.rules.models import RuleEvaluation


class RuleEvaluationRepository:
    def __init__(self, session: Session) -> None:
        self.session = session

    def add(self, evaluation: RuleEvaluation) -> RuleEvaluation:
        self.session.add(evaluation)
        self.session.flush()
        return evaluation

    def latest(self, application_id: UUID) -> RuleEvaluation | None:
        query = (
            select(RuleEvaluation)
            .where(RuleEvaluation.application_id == application_id)
            .order_by(RuleEvaluation.created_at.desc(), RuleEvaluation.id.desc())
            .limit(1)
        )
        return self.session.scalars(query).first()

    def latest_overall(self, application_ids: Collection[UUID] | None = None) -> dict[UUID, str]:
        query = select(RuleEvaluation.application_id, RuleEvaluation.overall).order_by(
            RuleEvaluation.created_at, RuleEvaluation.id
        )
        if application_ids is not None:
            query = query.where(RuleEvaluation.application_id.in_(application_ids))
        return dict(self.session.execute(query).all())

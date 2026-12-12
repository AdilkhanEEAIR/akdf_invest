from uuid import UUID

from sqlalchemy.orm import Session

from app.modules.rules.repository import ReferenceRepository
from app.modules.rules.schemas import FundProfileConfig, RulesText


def is_active_region(session: Session, region_id: UUID) -> bool:
    return ReferenceRepository(session).active_region(region_id) is not None


__all__ = ["FundProfileConfig", "RulesText", "is_active_region"]

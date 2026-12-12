from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modules.rules.models import FundProfile, Region, Sector


class ReferenceRepository:
    def __init__(self, session: Session) -> None:
        self.session = session

    def active_profile(self) -> FundProfile | None:
        query = select(FundProfile).where(FundProfile.is_active.is_(True))
        return self.session.scalars(query).first()

    def sectors(self, *, include_inactive: bool = False) -> list[Sector]:
        query = select(Sector).order_by(Sector.code)
        if not include_inactive:
            query = query.where(Sector.is_active.is_(True))
        return list(self.session.scalars(query))

    def regions(self, *, include_inactive: bool = False) -> list[Region]:
        query = select(Region).order_by(Region.code)
        if not include_inactive:
            query = query.where(Region.is_active.is_(True))
        return list(self.session.scalars(query))

    def active_region(self, region_id: UUID) -> Region | None:
        region = self.session.get(Region, region_id)
        return region if region is not None and region.is_active else None

    def active_sector(self, sector_id: UUID) -> Sector | None:
        sector = self.session.get(Sector, sector_id)
        return sector if sector is not None and sector.is_active else None

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import AppError, ErrorDetail, conflict_error
from app.modules.rules.models import FundProfile, Region, Sector
from app.modules.rules.public_service import RegionItem, SectorItem, regions, sectors
from app.modules.rules.repository import ReferenceRepository
from app.modules.rules.schemas import FundProfileConfig, RulesText

SECTOR_LIST_PARAMETERS = ("priority_sector_codes",)


class FundProfileRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    code: str
    name: str
    version: int
    config: FundProfileConfig
    rules_text: RulesText
    updated_at: datetime


class FundProfileWrite(BaseModel):
    model_config = ConfigDict(extra="forbid")

    version: int
    name: str = Field(min_length=2, max_length=200)
    config: FundProfileConfig
    rules_text: RulesText


class Names(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    name_ru: str = Field(min_length=1, max_length=150)
    name_ky: str = Field(min_length=1, max_length=150)
    name_en: str = Field(min_length=1, max_length=150)


class SectorCreate(Names):
    code: str = Field(pattern=r"^[a-z][a-z0-9_]{1,49}$")


class SectorUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    name_ru: str | None = Field(default=None, min_length=1, max_length=150)
    name_ky: str | None = Field(default=None, min_length=1, max_length=150)
    name_en: str | None = Field(default=None, min_length=1, max_length=150)
    is_active: bool | None = None


class RegionCreate(SectorCreate):
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)


class RegionUpdate(SectorUpdate):
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)


def _active(session: Session) -> FundProfile:
    profile = ReferenceRepository(session).active_profile()
    if profile is None:
        raise AppError("resource.not_found", 404)
    return profile


def read_profile(session: Session) -> FundProfileRead:
    return FundProfileRead.model_validate(_active(session))


def second_step_roles(session: Session) -> frozenset[str]:
    profile = ReferenceRepository(session).active_profile()
    return frozenset(profile.config.get("second_step_roles", [])) if profile else frozenset()


def _unknown_sectors(session: Session, config: FundProfileConfig) -> list[ErrorDetail]:
    known = {sector.code for sector in ReferenceRepository(session).sectors(include_inactive=True)}
    problems = []
    for name in SECTOR_LIST_PARAMETERS:
        value = config.parameters.get(name, [])
        unknown = [code for code in value if code not in known] if isinstance(value, list) else []
        if unknown:
            problems.append(
                ErrorDetail(
                    field=f"config.parameters.{name}",
                    code="unknown_code",
                    message=", ".join(unknown),
                )
            )
    return problems


def save_profile(session: Session, data: FundProfileWrite, user_id: UUID) -> FundProfileRead:
    profile = _active(session)
    if data.version != profile.version:
        raise AppError("resource.conflict", 409)
    problems = _unknown_sectors(session, data.config)
    if problems:
        raise AppError("validation.failed", 422, details=problems)
    profile.name = data.name
    profile.config = data.config.model_dump(mode="json")
    profile.rules_text = data.rules_text.model_dump(mode="json")
    profile.version += 1
    profile.updated_by_id = user_id
    session.flush()
    return FundProfileRead.model_validate(profile)


def set_required_document_kinds(session: Session, kinds: list[str], user_id: UUID) -> None:
    profile = _active(session)
    config = FundProfileConfig.model_validate(profile.config)
    if [str(kind) for kind in config.required_document_kinds] == kinds:
        return
    updated = FundProfileConfig.model_validate(
        config.model_dump(mode="json") | {"required_document_kinds": kinds}
    )
    profile.config = updated.model_dump(mode="json")
    profile.version += 1
    profile.updated_by_id = user_id
    session.flush()


def _code_taken(session: Session, model: type[Sector] | type[Region], code: str) -> bool:
    return session.scalars(select(model.id).where(model.code == code)).first() is not None


def create_sector(session: Session, data: SectorCreate) -> SectorItem:
    if _code_taken(session, Sector, data.code):
        raise conflict_error("code")
    sector = Sector(**data.model_dump(), is_active=True)
    session.add(sector)
    session.flush()
    return next(item for item in sectors(session, include_inactive=True) if item.code == data.code)


def update_sector(session: Session, sector_id: UUID, data: SectorUpdate) -> SectorItem:
    sector = session.get(Sector, sector_id)
    if sector is None:
        raise AppError("resource.not_found", 404)
    for name, value in data.model_dump(exclude_unset=True).items():
        if value is not None:
            setattr(sector, name, value)
    session.flush()
    return next(
        item for item in sectors(session, include_inactive=True) if item.id == str(sector_id)
    )


def create_region(session: Session, data: RegionCreate) -> RegionItem:
    if _code_taken(session, Region, data.code):
        raise conflict_error("code")
    region = Region(**data.model_dump(), is_active=True)
    session.add(region)
    session.flush()
    return next(item for item in regions(session, include_inactive=True) if item.code == data.code)


def update_region(session: Session, region_id: UUID, data: RegionUpdate) -> RegionItem:
    region = session.get(Region, region_id)
    if region is None:
        raise AppError("resource.not_found", 404)
    for name, value in data.model_dump(exclude_unset=True).items():
        if value is not None:
            setattr(region, name, value)
    session.flush()
    return next(
        item for item in regions(session, include_inactive=True) if item.id == str(region_id)
    )

from datetime import date
from typing import Self
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.core import clock
from app.modules.organizations.models import LegalForm
from app.modules.organizations.profile import (
    WHOLE,
    Account,
    Founder,
    Manager,
    OwnershipLists,
    share_total,
)

EMAIL_PATTERN = r"^[^@\s]+@[^@\s]+\.[^@\s]+$"
OPTIONAL_FIELDS = frozenset({"website"})


class OrganizationCreate(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    legal_name: str = Field(min_length=2, max_length=200)
    legal_form: LegalForm
    inn: str = Field(pattern=r"^\d{14}$")
    registration_date: date
    country_code: str = Field(default="KG", pattern=r"^[A-Z]{2}$")
    region_id: UUID
    address: str = Field(min_length=5, max_length=300)
    director_full_name: str = Field(min_length=5, max_length=150)
    contact_phone: str = Field(pattern=r"^\+996\d{9}$")
    contact_email: str = Field(max_length=254, pattern=EMAIL_PATTERN)
    employees_count: int = Field(ge=0, le=100_000)
    website: str | None = Field(default=None, max_length=300, pattern=r"^https?://\S+$")

    @field_validator("registration_date")
    @classmethod
    def _not_in_future(cls, value: date) -> date:
        _date_not_in_future(value)
        return value


def _date_not_in_future(value: date | None) -> date | None:
    if value is not None and value > clock.utc_now().date():
        msg = "registration date cannot be in the future"
        raise ValueError(msg)
    return value


class OrganizationUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    legal_name: str | None = Field(default=None, min_length=2, max_length=200)
    legal_form: LegalForm | None = None
    region_id: UUID | None = None
    inn: str | None = Field(default=None, pattern=r"^\d{14}$")
    registration_date: date | None = None
    address: str | None = Field(default=None, min_length=5, max_length=300)
    director_full_name: str | None = Field(default=None, min_length=5, max_length=150)
    contact_phone: str | None = Field(default=None, pattern=r"^\+996\d{9}$")
    contact_email: str | None = Field(default=None, max_length=254, pattern=EMAIL_PATTERN)
    employees_count: int | None = Field(default=None, ge=0, le=100_000)
    website: str | None = Field(default=None, max_length=300, pattern=r"^https?://\S+$")
    founders: list[Founder] | None = Field(default=None, max_length=20)
    managers: list[Manager] | None = Field(default=None, max_length=20)
    accounts: list[Account] | None = Field(default=None, max_length=10)

    @field_validator("founders")
    @classmethod
    def _shares_fit(cls, value: list[Founder] | None) -> list[Founder] | None:
        if value and share_total(value) > WHOLE:
            msg = "shares exceed one hundred percent"
            raise ValueError(msg)
        return value

    @field_validator("registration_date")
    @classmethod
    def _not_in_future(cls, value: date | None) -> date | None:
        return _date_not_in_future(value)

    @model_validator(mode="after")
    def _required_fields_are_not_cleared(self) -> Self:
        cleared = [
            field
            for field in self.model_fields_set - OPTIONAL_FIELDS
            if getattr(self, field) is None
        ]
        if cleared:
            msg = f"fields cannot be empty: {', '.join(sorted(cleared))}"
            raise ValueError(msg)
        return self


class OrganizationRead(OwnershipLists):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    legal_name: str
    legal_form: LegalForm
    inn: str
    registration_date: date
    country_code: str
    region_id: UUID
    address: str
    director_full_name: str
    contact_phone: str
    contact_email: str
    employees_count: int
    website: str | None

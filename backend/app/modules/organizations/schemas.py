from datetime import date
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.core import clock
from app.modules.organizations.models import LegalForm

EMAIL_PATTERN = r"^[^@\s]+@[^@\s]+\.[^@\s]+$"


class OrganizationCreate(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    legal_name: str = Field(min_length=2, max_length=200)
    legal_form: LegalForm
    inn: str = Field(pattern=r"^\d{14}$")
    registration_date: date
    country_code: str = Field(default="KG", pattern=r"^[A-Z]{2}$")
    region_id: UUID | None = None
    address: str = Field(min_length=5, max_length=300)
    director_full_name: str = Field(min_length=5, max_length=150)
    contact_phone: str = Field(pattern=r"^\+996\d{9}$")
    contact_email: str = Field(max_length=254, pattern=EMAIL_PATTERN)
    employees_count: int = Field(ge=0, le=100_000)
    website: str | None = Field(default=None, max_length=300, pattern=r"^https?://\S+$")

    @field_validator("registration_date")
    @classmethod
    def _not_in_future(cls, value: date) -> date:
        if value > clock.utc_now().date():
            msg = "registration date cannot be in the future"
            raise ValueError(msg)
        return value


class OrganizationRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    legal_name: str
    legal_form: LegalForm
    inn: str
    registration_date: date
    country_code: str
    region_id: UUID | None
    address: str
    director_full_name: str
    contact_phone: str
    contact_email: str
    employees_count: int
    website: str | None

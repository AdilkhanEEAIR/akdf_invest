from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from app.modules.users.models import Expertise, UserLocale, UserRole


class UserRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    email: str
    full_name: str
    role: UserRole
    expertise: Expertise | None = None
    organization_id: UUID | None
    locale: UserLocale
    is_active: bool


class UserCredentials(UserRead):
    password_hash: str


class NewUser(BaseModel):
    email: str
    password_hash: str
    full_name: str
    role: UserRole
    expertise: Expertise | None = None
    organization_id: UUID | None = None
    locale: UserLocale = UserLocale.RU


class ProfileUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    full_name: str | None = Field(default=None, min_length=2, max_length=150)
    locale: UserLocale | None = None

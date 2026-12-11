from uuid import UUID

from pydantic import BaseModel, ConfigDict

from app.modules.users.models import UserLocale, UserRole


class UserRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    email: str
    full_name: str
    role: UserRole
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
    organization_id: UUID | None = None
    locale: UserLocale = UserLocale.RU

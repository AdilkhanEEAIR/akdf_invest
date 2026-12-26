from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.modules.organizations.public import EMAIL_PATTERN, OrganizationCreate, OrganizationRead
from app.modules.users.public import Expertise, UserLocale, UserRead

PASSWORD_MIN_LENGTH = 10
PASSWORD_MAX_LENGTH = 128

StaffRole = Literal["analyst", "board", "expert", "admin"]


class AccountFields(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    email: str = Field(max_length=254, pattern=EMAIL_PATTERN)
    password: str = Field(min_length=PASSWORD_MIN_LENGTH, max_length=PASSWORD_MAX_LENGTH)
    full_name: str = Field(min_length=2, max_length=150)
    locale: UserLocale = UserLocale.RU


class RegistrationRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    user: AccountFields
    organization: OrganizationCreate


class StaffUserCreate(AccountFields):
    role: StaffRole
    expertise: Expertise | None = None


class AuthSession(BaseModel):
    user: UserRead
    organization: OrganizationRead | None = None
    access_token: str
    refresh_token: str
    refresh_expires_at: datetime
    second_step_required: bool = False


class PasswordChange(BaseModel):
    model_config = ConfigDict(extra="forbid")

    current_password: str = Field(max_length=PASSWORD_MAX_LENGTH)
    new_password: str = Field(min_length=PASSWORD_MIN_LENGTH, max_length=PASSWORD_MAX_LENGTH)


class CodeInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    code: str = Field(min_length=1, max_length=40)


class LoginCode(CodeInput):
    token: str = Field(min_length=1, max_length=200)


class SecondStepStart(BaseModel):
    model_config = ConfigDict(extra="forbid")

    password: str = Field(max_length=PASSWORD_MAX_LENGTH)


class SecondStepDisable(CodeInput):
    password: str = Field(max_length=PASSWORD_MAX_LENGTH)


class PasswordForgot(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: str = Field(max_length=254)


class PasswordReset(BaseModel):
    model_config = ConfigDict(extra="forbid")

    token: str = Field(min_length=1, max_length=200)
    new_password: str = Field(min_length=PASSWORD_MIN_LENGTH, max_length=PASSWORD_MAX_LENGTH)

from datetime import datetime
from enum import StrEnum
from uuid import UUID

from sqlalchemy import CheckConstraint, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column, validates

from app.core.db import Base, IdMixin, TimestampMixin, enum_check


class UserRole(StrEnum):
    APPLICANT = "applicant"
    ANALYST = "analyst"
    BOARD = "board"
    ADMIN = "admin"


class UserLocale(StrEnum):
    RU = "ru"
    KY = "ky"
    EN = "en"


def normalize_email(email: str) -> str:
    return email.strip().lower()


class User(IdMixin, TimestampMixin, Base):
    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint(enum_check("role", UserRole), name="role"),
        CheckConstraint(enum_check("locale", UserLocale), name="locale"),
    )

    email: Mapped[str] = mapped_column(String(254), unique=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    full_name: Mapped[str] = mapped_column(String(150))
    role: Mapped[str] = mapped_column(String(20), index=True)
    organization_id: Mapped[UUID | None] = mapped_column(ForeignKey("organizations.id"), index=True)
    locale: Mapped[str] = mapped_column(String(2), default=UserLocale.RU.value)
    is_active: Mapped[bool] = mapped_column(default=True)
    last_login_at: Mapped[datetime | None]

    @validates("email")
    def _normalize_email(self, _: str, value: str) -> str:
        return normalize_email(value)

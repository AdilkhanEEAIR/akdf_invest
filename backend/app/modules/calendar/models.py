from uuid import UUID

from sqlalchemy import CheckConstraint, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, CreatedMixin, IdMixin, enum_check
from app.modules.users.public import UserLocale


class CalendarSubscription(IdMixin, CreatedMixin, Base):
    __tablename__ = "calendar_subscriptions"
    __table_args__ = (CheckConstraint(enum_check("locale", UserLocale), name="locale"),)

    user_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"), unique=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    locale: Mapped[str] = mapped_column(String(2))

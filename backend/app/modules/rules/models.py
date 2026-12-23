from typing import Any
from uuid import UUID

from sqlalchemy import JSON, CheckConstraint, ForeignKey, Index, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, CreatedMixin, IdMixin, TimestampMixin


class FundProfile(IdMixin, TimestampMixin, Base):
    __tablename__ = "fund_profiles"

    code: Mapped[str] = mapped_column(String(50), unique=True)
    name: Mapped[str] = mapped_column(String(200))
    is_active: Mapped[bool] = mapped_column(default=False)
    version: Mapped[int] = mapped_column(default=1)
    config: Mapped[dict[str, Any]] = mapped_column(JSON)
    rules_text: Mapped[dict[str, Any]] = mapped_column(JSON)
    updated_by_id: Mapped[UUID | None] = mapped_column(ForeignKey("users.id"))


class Sector(IdMixin, TimestampMixin, Base):
    __tablename__ = "sectors"

    code: Mapped[str] = mapped_column(String(50), unique=True)
    name_ru: Mapped[str] = mapped_column(String(150))
    name_ky: Mapped[str] = mapped_column(String(150))
    name_en: Mapped[str] = mapped_column(String(150))
    is_active: Mapped[bool] = mapped_column(default=True)


class Region(IdMixin, TimestampMixin, Base):
    __tablename__ = "regions"

    code: Mapped[str] = mapped_column(String(50), unique=True)
    name_ru: Mapped[str] = mapped_column(String(150))
    name_ky: Mapped[str] = mapped_column(String(150))
    name_en: Mapped[str] = mapped_column(String(150))
    latitude: Mapped[float]
    longitude: Mapped[float]
    is_active: Mapped[bool] = mapped_column(default=True)


class RuleEvaluation(IdMixin, CreatedMixin, Base):
    __tablename__ = "rule_evaluations"
    __table_args__ = (
        CheckConstraint(
            "overall IN ('eligible', 'eligible_with_warnings', 'not_eligible')", name="overall"
        ),
        Index("ix_rule_evaluations_application_created", "application_id", "created_at"),
    )

    application_id: Mapped[UUID] = mapped_column(ForeignKey("applications.id"))
    fund_profile_id: Mapped[UUID] = mapped_column(ForeignKey("fund_profiles.id"))
    fund_profile_version: Mapped[int]
    overall: Mapped[str] = mapped_column(String(30))
    results: Mapped[list[dict[str, Any]]] = mapped_column(JSON)
    input_snapshot: Mapped[dict[str, Any]] = mapped_column(JSON)
    triggered_by_id: Mapped[UUID | None] = mapped_column(ForeignKey("users.id"))


class RejectionReason(IdMixin, Base):
    __tablename__ = "rejection_reasons"

    code: Mapped[str] = mapped_column(String(40), unique=True)
    name_ru: Mapped[str] = mapped_column(String(200))
    name_ky: Mapped[str] = mapped_column(String(200))
    name_en: Mapped[str] = mapped_column(String(200))
    position: Mapped[int]

from enum import StrEnum
from uuid import UUID

from sqlalchemy import JSON, CheckConstraint, ForeignKey, Index, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, CreatedMixin, IdMixin, enum_check


class RiskModel(IdMixin, CreatedMixin, Base):
    __tablename__ = "risk_models"

    version: Mapped[str] = mapped_column(String(30), unique=True)
    algorithm: Mapped[str] = mapped_column(String(50))
    metrics: Mapped[dict[str, object]] = mapped_column(JSON)
    feature_names: Mapped[list[str]] = mapped_column(JSON)
    dataset_meta: Mapped[dict[str, object]] = mapped_column(JSON)
    artifact_path: Mapped[str] = mapped_column(String(300))
    artifact_sha256: Mapped[str] = mapped_column(String(64))
    is_active: Mapped[bool] = mapped_column(default=False)


class RiskBand(StrEnum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"


class RiskScore(IdMixin, CreatedMixin, Base):
    __tablename__ = "risk_scores"
    __table_args__ = (
        CheckConstraint(enum_check("band", RiskBand), name="band"),
        CheckConstraint("score >= 0 AND score <= 1", name="score_range"),
        Index("ix_risk_scores_application_created", "application_id", "created_at"),
    )

    application_id: Mapped[UUID] = mapped_column(ForeignKey("applications.id"))
    risk_model_id: Mapped[UUID] = mapped_column(ForeignKey("risk_models.id"))
    score: Mapped[float]
    band: Mapped[str] = mapped_column(String(10))
    base_value: Mapped[float]
    contributions: Mapped[list[dict[str, object]]] = mapped_column(JSON)
    features: Mapped[dict[str, object]] = mapped_column(JSON)

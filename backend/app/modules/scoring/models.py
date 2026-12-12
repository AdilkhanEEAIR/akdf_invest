from sqlalchemy import JSON, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, CreatedMixin, IdMixin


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

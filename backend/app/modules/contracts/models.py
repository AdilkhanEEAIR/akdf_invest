from datetime import date, datetime
from enum import StrEnum
from typing import Any
from uuid import UUID

from sqlalchemy import JSON, CheckConstraint, ForeignKey, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, CreatedMixin, IdMixin, enum_check


class ContractKind(StrEnum):
    INVESTMENT = "investment"
    SHAREHOLDERS = "shareholders"


class ContractStatus(StrEnum):
    DRAFT = "draft"
    ON_APPROVAL = "on_approval"
    APPROVED = "approved"
    SIGNED = "signed"
    CANCELLED = "cancelled"


class ApprovalDecision(StrEnum):
    PENDING = "pending"
    APPROVED = "approved"
    RETURNED = "returned"


class Contract(IdMixin, CreatedMixin, Base):
    __tablename__ = "contracts"
    __table_args__ = (
        CheckConstraint(enum_check("kind", ContractKind), name="kind"),
        CheckConstraint(enum_check("status", ContractStatus), name="status"),
        CheckConstraint(
            "(status = 'signed') = (signed_on IS NOT NULL AND scan_key IS NOT NULL)", name="signed"
        ),
        UniqueConstraint("project_id", "kind", "version_no"),
    )

    project_id: Mapped[UUID] = mapped_column(ForeignKey("portfolio_projects.id"))
    kind: Mapped[str] = mapped_column(String(20))
    version_no: Mapped[int]
    status: Mapped[str] = mapped_column(String(20), default=ContractStatus.DRAFT)
    terms: Mapped[dict[str, Any]] = mapped_column(JSON)
    file_key: Mapped[str] = mapped_column(String(100))
    signed_on: Mapped[date | None]
    scan_key: Mapped[str | None] = mapped_column(String(100))
    scan_mime: Mapped[str | None] = mapped_column(String(100))
    created_by_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"))


class ContractApproval(IdMixin, Base):
    __tablename__ = "contract_approvals"
    __table_args__ = (
        CheckConstraint(enum_check("decision", ApprovalDecision), name="decision"),
        UniqueConstraint("contract_id", "position"),
    )

    contract_id: Mapped[UUID] = mapped_column(ForeignKey("contracts.id"))
    position: Mapped[int]
    approver_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"), index=True)
    decision: Mapped[str] = mapped_column(String(10), default=ApprovalDecision.PENDING)
    note: Mapped[str | None] = mapped_column(Text)
    decided_by_id: Mapped[UUID | None] = mapped_column(ForeignKey("users.id"))
    decided_at: Mapped[datetime | None]

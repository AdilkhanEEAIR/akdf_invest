import uuid
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0031"
down_revision: str | None = "0030"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

REASONS = (
    (
        "unproven_returns",
        "Не подтверждена доходность",
        "Кирешелүүлүгү далилденген эмес",
        "Returns are not proven",
    ),
    (
        "low_contribution",
        "Недостаточный собственный вклад",
        "Өздүк салым жетишсиз",
        "Own contribution is too low",
    ),
    (
        "weak_market",
        "Слабое обоснование рынка",
        "Рыноктун негиздемеси начар",
        "The market case is weak",
    ),
    ("team_risk", "Риск команды", "Команданын тобокелдиги", "Team risk"),
    (
        "off_strategy",
        "Не соответствует целям фонда",
        "Фонддун максаттарына туура келбейт",
        "Does not match the fund's goals",
    ),
    (
        "incomplete_documents",
        "Неполные документы",
        "Документтер толук эмес",
        "Documents are incomplete",
    ),
    ("other", "Другое", "Башка", "Other"),
)
BEFORE = (
    "application.submitted",
    "application.ready_for_review",
    "application.info_requested",
    "application.info_answered",
    "application.info_request_cancelled",
    "application.sent_to_committee",
    "application.approved",
    "application.rejected",
    "application.withdrawn",
    "application.deadline_approaching",
    "application.stage_due_soon",
    "application.stage_overdue",
)
ADDED = "application.returned"


def replace_check(values: Sequence[str]) -> None:
    allowed = ", ".join(f"'{value}'" for value in values)
    with op.batch_alter_table("notifications", schema=None) as batch_op:
        batch_op.drop_constraint(op.f("ck_notifications_type"), type_="check")
        batch_op.create_check_constraint("type", f"type IN ({allowed})")


def upgrade() -> None:
    reasons = op.create_table(
        "rejection_reasons",
        sa.Column("code", sa.String(length=40), nullable=False),
        sa.Column("name_ru", sa.String(length=200), nullable=False),
        sa.Column("name_ky", sa.String(length=200), nullable=False),
        sa.Column("name_en", sa.String(length=200), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_rejection_reasons")),
        sa.UniqueConstraint("code", name=op.f("uq_rejection_reasons_code")),
    )
    op.bulk_insert(
        reasons,
        [
            {
                "id": uuid.uuid4(),
                "code": code,
                "name_ru": name_ru,
                "name_ky": name_ky,
                "name_en": name_en,
                "position": position,
            }
            for position, (code, name_ru, name_ky, name_en) in enumerate(REASONS, start=1)
        ],
    )
    op.add_column("votes", sa.Column("reason_code", sa.String(length=40), nullable=True))
    replace_check((*BEFORE, ADDED))


def downgrade() -> None:
    notifications = sa.table("notifications", sa.column("type", sa.String()))
    op.execute(sa.delete(notifications).where(notifications.c.type == ADDED))
    replace_check(BEFORE)
    op.execute(sa.text("ALTER TABLE votes DROP COLUMN reason_code"))
    op.drop_table("rejection_reasons")

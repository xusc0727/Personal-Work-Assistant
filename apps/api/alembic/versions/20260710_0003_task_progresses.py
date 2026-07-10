"""add task progress timeline

Revision ID: 20260710_0003
Revises: 20260710_0002
Create Date: 2026-07-10
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "20260710_0003"
down_revision: str | None = "20260710_0002"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "task_progresses",
        sa.Column("id", sa.String(length=40), nullable=False),
        sa.Column("task_id", sa.String(length=40), nullable=False),
        sa.Column("progress_date", sa.Date(), nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("status_after", sa.Enum("todo", "doing", "done", "blocked", "cancelled", name="taskstatus"), nullable=True),
        sa.Column("next_action_date", sa.Date(), nullable=True),
        sa.Column("created_at", sa.DateTime(), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["task_id"], ["tasks.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_task_progresses_task_id"), "task_progresses", ["task_id"], unique=False)
    op.create_index(op.f("ix_task_progresses_progress_date"), "task_progresses", ["progress_date"], unique=False)
    op.create_index(op.f("ix_task_progresses_status_after"), "task_progresses", ["status_after"], unique=False)
    op.create_index(op.f("ix_task_progresses_next_action_date"), "task_progresses", ["next_action_date"], unique=False)


def downgrade() -> None:
    op.drop_index(op.f("ix_task_progresses_next_action_date"), table_name="task_progresses")
    op.drop_index(op.f("ix_task_progresses_status_after"), table_name="task_progresses")
    op.drop_index(op.f("ix_task_progresses_progress_date"), table_name="task_progresses")
    op.drop_index(op.f("ix_task_progresses_task_id"), table_name="task_progresses")
    op.drop_table("task_progresses")

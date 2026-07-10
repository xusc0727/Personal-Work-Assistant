"""add task scheduling dates

Revision ID: 20260710_0002
Revises: 20260708_0001
Create Date: 2026-07-10
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "20260710_0002"
down_revision: str | None = "20260708_0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("tasks", sa.Column("start_date", sa.Date(), nullable=True))
    op.add_column("tasks", sa.Column("due_date", sa.Date(), nullable=True))
    op.add_column("tasks", sa.Column("next_action_date", sa.Date(), nullable=True))
    op.add_column("tasks", sa.Column("completed_at", sa.DateTime(), nullable=True))

    # Existing tasks keep their original work date as their first actionable date.
    op.execute("UPDATE tasks SET next_action_date = work_date WHERE next_action_date IS NULL")
    op.alter_column("tasks", "next_action_date", existing_type=sa.Date(), nullable=False)

    op.create_index(op.f("ix_tasks_start_date"), "tasks", ["start_date"], unique=False)
    op.create_index(op.f("ix_tasks_due_date"), "tasks", ["due_date"], unique=False)
    op.create_index(op.f("ix_tasks_next_action_date"), "tasks", ["next_action_date"], unique=False)
    op.create_index(op.f("ix_tasks_completed_at"), "tasks", ["completed_at"], unique=False)


def downgrade() -> None:
    op.drop_index(op.f("ix_tasks_completed_at"), table_name="tasks")
    op.drop_index(op.f("ix_tasks_next_action_date"), table_name="tasks")
    op.drop_index(op.f("ix_tasks_due_date"), table_name="tasks")
    op.drop_index(op.f("ix_tasks_start_date"), table_name="tasks")
    op.drop_column("tasks", "completed_at")
    op.drop_column("tasks", "next_action_date")
    op.drop_column("tasks", "due_date")
    op.drop_column("tasks", "start_date")

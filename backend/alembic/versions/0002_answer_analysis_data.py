"""Store structured answer analysis and preserve question order."""

import sqlalchemy as sa
from alembic import op

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("answer_analyses") as batch:
        batch.alter_column("sentiment", existing_type=sa.String(16), nullable=True)
        batch.add_column(sa.Column("data", sa.JSON(none_as_null=True), nullable=True))
    op.add_column(
        "questions", sa.Column("position", sa.Integer(), nullable=False, server_default="0")
    )


def downgrade() -> None:
    op.drop_column("questions", "position")
    analysis = sa.table("answer_analyses", sa.column("sentiment", sa.String(16)))
    op.execute(analysis.update().where(analysis.c.sentiment.is_(None)).values(sentiment="neutral"))
    with op.batch_alter_table("answer_analyses") as batch:
        batch.drop_column("data")
        batch.alter_column("sentiment", existing_type=sa.String(16), nullable=False)

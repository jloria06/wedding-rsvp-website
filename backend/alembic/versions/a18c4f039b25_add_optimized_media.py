"""Store optimized variants alongside original media."""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import mysql

revision = "a18c4f039b25"
down_revision = "f8b2d4e6a901"
branch_labels = None
depends_on = None


def upgrade() -> None:
    blob = sa.LargeBinary().with_variant(mysql.LONGBLOB(), "mysql")
    op.add_column("media_assets", sa.Column("optimized_data", blob))
    for name in ("width", "height", "optimized_size_bytes"):
        op.add_column("media_assets", sa.Column(name, sa.Integer()))


def downgrade() -> None:
    for name in ("optimized_size_bytes", "height", "width", "optimized_data"):
        op.drop_column("media_assets", name)

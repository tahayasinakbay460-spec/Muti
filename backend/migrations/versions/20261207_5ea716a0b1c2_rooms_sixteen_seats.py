"""rooms: 16 seats by default

Revision ID: 5ea716a0b1c2
Revises: 1e4418694ae8
Create Date: 2026-12-07 22:30:00

Şema değişmiyor; yalnızca veri: 8 koltuklu sesli odalar 16 koltuğa çıkar (kullanıcı kararı:
"varsayılan 16 olsun, oda sahibi/admin 8-12-16 seçsin"). Canlı yayın odaları (seat_count=0) etkilenmez.
"""
from alembic import op


revision = '5ea716a0b1c2'
down_revision = '1e4418694ae8'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("UPDATE rooms SET seat_count = 16 WHERE seat_count = 8")


def downgrade() -> None:
    op.execute("UPDATE rooms SET seat_count = 8 WHERE seat_count = 16")

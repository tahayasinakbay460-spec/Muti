"""
CP (çift) sistemi: iki kullanıcının profilde birbirine bağlanması (bkz. services/couple_service.py).
(Aile sistemi 2026-11-23'te kaldırıldı; ajans sistemi aynı ihtiyacı karşılıyor.)
"""
from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base, BigIntPk, utcnow


class Couple(Base):
    """
    CP teklifi ya da ilişkisi. İki kullanıcı arasında tek satır olur (küçük id önce yazılır).
    status: pending (teklif bekliyor) | active (kabul edildi). Ayrılınca satır silinir.
    Kimin kiminle CP olduğu ayrıca User.cp_partner_id'de tutulur (hızlı okuma ve "aynı anda
    tek CP" kuralının atomik kontrolü için).
    """
    __tablename__ = "couples"
    __table_args__ = (
        UniqueConstraint("user_low_id", "user_high_id"),
        CheckConstraint("user_low_id < user_high_id", name="couple_ordered_pair"),
    )

    id: Mapped[int] = mapped_column(BigIntPk, primary_key=True)
    user_low_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    user_high_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    requested_by: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    status: Mapped[str] = mapped_column(String(16), default="pending")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    accepted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

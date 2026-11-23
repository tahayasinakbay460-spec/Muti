"""
Oda içi eğlence ve para hareketi olan kayıtlar: kırmızı zarf (coin yağmuru).

Kırmızı zarf parayla ilgili olduğu için bellekte değil veritabanında durur: sunucu yeniden başlasa da
kimin ne kaptığı ve kalan coin kaybolmaz; süresi dolan zarfın kalan coini gönderene geri döner.
"""
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Integer, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base, BigIntPk, utcnow


class RedPacket(Base):
    """Odaya bırakılan coin zarfı: `count` kişi kapar, toplam `total_coins` rastgele bölünür."""
    __tablename__ = "red_packets"

    id: Mapped[int] = mapped_column(BigIntPk, primary_key=True)
    room_id: Mapped[int] = mapped_column(ForeignKey("rooms.id", ondelete="CASCADE"), index=True)
    sender_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    total_coins: Mapped[int] = mapped_column(Integer)
    count: Mapped[int] = mapped_column(Integer)
    # Kalanlar: her kapışta tek komutla (atomik) azalır
    remaining_coins: Mapped[int] = mapped_column(Integer)
    remaining_count: Mapped[int] = mapped_column(Integer)
    # Herkes aynı anda başlasın diye birkaç saniye sonra açılır; süresi dolunca kalan geri döner
    opens_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    refunded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class RedPacketClaim(Base):
    """Kim kaç coin kaptı. (zarf, kişi) benzersiz: aynı kişi aynı zarftan iki kez kapamaz."""
    __tablename__ = "red_packet_claims"
    __table_args__ = (UniqueConstraint("packet_id", "user_id"),)

    id: Mapped[int] = mapped_column(BigIntPk, primary_key=True)
    packet_id: Mapped[int] = mapped_column(ForeignKey("red_packets.id", ondelete="CASCADE"), index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    coins: Mapped[int] = mapped_column(Integer)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

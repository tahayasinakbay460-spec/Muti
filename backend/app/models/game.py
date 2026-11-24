"""
Oyun kayıtları: game_results (her maçın her oyuncusu için bir satır) ve game_stats (kişi × oyun özeti).

Maçın kendisi (tahta, sıra) bellektedir (bkz. realtime/play.py); burada yalnızca bitmiş maçların
sonucu kalıcı tutulur: profil istatistiği, sıralama ve eşleşmede puanı yakın rakip bulmak için.

PUAN (rating, Elo): herkes 1000 ile başlar. Kendinden güçlüyü yenen çok, zayıfı yenen az puan alır.
Bota karşı oynanan maç istatistiğe sayılır ama puanı değiştirmez (bot puanı şişirmek için kullanılmasın).
"""
from datetime import datetime

from sqlalchemy import BigInteger, Boolean, DateTime, ForeignKey, Index, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base, BigIntPk, utcnow

GAME_OUTCOMES = ("win", "loss", "draw")
START_RATING = 1000


class GameResult(Base):
    __tablename__ = "game_results"
    __table_args__ = (Index("ix_game_results_user_created", "user_id", "created_at"),)

    id: Mapped[int] = mapped_column(BigIntPk, primary_key=True)
    match_id: Mapped[str] = mapped_column(String(32), index=True)
    game: Mapped[str] = mapped_column(String(24))
    user_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("users.id", ondelete="CASCADE"))
    seat: Mapped[int] = mapped_column(Integer)
    outcome: Mapped[str] = mapped_column(String(8))
    reason: Mapped[str] = mapped_column(String(16))
    vs_bot: Mapped[bool] = mapped_column(Boolean, default=False)
    rating_before: Mapped[int] = mapped_column(Integer)
    rating_after: Mapped[int] = mapped_column(Integer)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class GameStat(Base):
    __tablename__ = "game_stats"
    __table_args__ = (
        UniqueConstraint("user_id", "game"),
        # Oyun sıralaması: bir oyunun en yüksek puanlıları
        Index("ix_game_stats_game_rating", "game", "rating"),
    )

    id: Mapped[int] = mapped_column(BigIntPk, primary_key=True)
    user_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("users.id", ondelete="CASCADE"))
    game: Mapped[str] = mapped_column(String(24))
    played: Mapped[int] = mapped_column(Integer, default=0)
    wins: Mapped[int] = mapped_column(Integer, default=0)
    losses: Mapped[int] = mapped_column(Integer, default=0)
    draws: Mapped[int] = mapped_column(Integer, default=0)
    rating: Mapped[int] = mapped_column(Integer, default=START_RATING)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

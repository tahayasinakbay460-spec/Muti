"""
Kullanıcının yüklediği şarkılar: music_tracks (oda ve canlı yayında çalınır).

Dosyanın kendisi diskte durur (bkz. services/media_storage.py, "music/" klasörü). Bu tablo
"kimin şarkısı, adı, kaç saniye" bilgisini tutar. Bir odada yalnızca kişinin KENDİ şarkısı çalınabilir.
"""
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base, BigIntPk, utcnow


class MusicTrack(Base):
    __tablename__ = "music_tracks"

    id: Mapped[int] = mapped_column(BigIntPk, primary_key=True)
    # Depodaki anahtar, ör. "music/3f9c...e1.mp3". Adı sunucu rastgele üretir.
    key: Mapped[str] = mapped_column(String(80), unique=True)
    owner_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(80))
    # Süreyi tarayıcı ölçüp gönderir (sunucuda ses çözücü yok). Yalnızca "sıradaki şarkıya ne zaman
    # geçilsin" için kullanılır; yanlış gelirse en kötü ihtimalle şarkı erken/geç değişir.
    duration_seconds: Mapped[int] = mapped_column(Integer)
    size_bytes: Mapped[int] = mapped_column(Integer)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

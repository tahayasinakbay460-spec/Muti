"""
animations: panelden yüklenen hediye / giriş animasyonları.

Animasyonun kendisi bir dosyadır (Lottie = JSON, SVGA = sıkıştırılmış ikili dosya, WebP = hareketli resim), isteğe bağlı
bir de sesi (mp3) olur. Dosyalar `media_storage` içinde durur, burada yalnızca anahtarları var.
Bir hediye (`gifts.animation_id`) ya da giriş efekti (`store_items.animation_id`) bu satırlardan
birine bağlanır; bağlı değilse istemci eski CSS animasyonunu oynatır.

Dosya değişince anahtar da değişir (her yükleme rastgele yeni ad alır). Böylece tarayıcı eski
dosyayı önbellekten yeni sanıp oynatamaz; dosyalar "bir yıl, değişmez" önbellekle verilebilir.
"""
from datetime import datetime

from sqlalchemy import BigInteger, Boolean, DateTime, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base, BigIntPk, utcnow

# Desteklenen biçimler. Yeni biçim (ör. şeffaf MP4) = buraya değer + servis denetimi + istemci oynatıcısı.
ANIMATION_FORMATS = ("lottie", "svga", "webp")
# fullscreen: ekranın tamamında (büyük hediye, tam ekran giriş) · banner: üstte/ortada şerit boyu
ANIMATION_DISPLAYS = ("fullscreen", "banner")

MEDIA_PREFIX = "/api/v1/media/"


class Animation(Base):
    __tablename__ = "animations"

    id: Mapped[int] = mapped_column(BigIntPk, primary_key=True)
    name: Mapped[str] = mapped_column(String(60))
    format: Mapped[str] = mapped_column(String(16))
    file_key: Mapped[str] = mapped_column(String(120))
    sound_key: Mapped[str | None] = mapped_column(String(120), nullable=True, default=None)
    display: Mapped[str] = mapped_column(String(16), default="fullscreen")
    # Dosyanın kendi süresi (kare sayısı / kare hızı); istemci bu kadar sonra sıradakine geçer.
    duration_ms: Mapped[int] = mapped_column(Integer)
    width: Mapped[int] = mapped_column(Integer, default=0)
    height: Mapped[int] = mapped_column(Integer, default=0)
    size_bytes: Mapped[int] = mapped_column(Integer)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_by: Mapped[int | None] = mapped_column(
        BigInteger, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, default=None,
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    # İstemcinin indireceği adresler (anahtar "animations/<ad>" → "/api/v1/media/animations/<ad>").
    @property
    def url(self) -> str:
        return MEDIA_PREFIX + self.file_key

    @property
    def sound_url(self) -> str | None:
        return MEDIA_PREFIX + self.sound_key if self.sound_key else None

"""Panelden değiştirilebilen uygulama ayarları: app_settings."""
from datetime import datetime

from sqlalchemy import JSON, DateTime, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base, utcnow


class AppSetting(Base):
    """
    Her satır bir ayar grubu ("vip", "messages"); değer JSON. Satır yoksa koddaki varsayılan geçerlidir.
    Neden .env değil? .env'i değiştirmek sunucuya girip yeniden başlatmak ister; bunları panelden personel değiştirir.
    """
    __tablename__ = "app_settings"

    key: Mapped[str] = mapped_column(String(40), primary_key=True)
    value: Mapped[dict] = mapped_column(JSON)
    updated_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

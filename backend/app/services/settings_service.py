"""
Panelden değiştirilen ayarlar: VIP, ücretli mesaj, uygulama teması.

Ayarlar her istekte lazım (ör. "bu kişi GIF yükleyebilir mi?"); her seferinde veritabanına sormamak için
bellekte durur. Sunucu açılırken `load`, panel kaydedince `save_*` belleği tazeler.

DEMO KISAYOLU: Bellek tek sunucu süreci içindir. Birden çok süreçte (Redis aşaması) değişiklik öbürlerine
yayınlanmalı.
"""
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.logs import audit
from app.models import AppSetting
from app.schemas.settings import AppearanceSettings, MessageSettings, VipSettings
from app.services import staff_service

_current: dict[str, BaseModel] = {
    "vip": VipSettings(), "messages": MessageSettings(), "appearance": AppearanceSettings(),
}


def vip() -> VipSettings:
    return _current["vip"]


def messages() -> MessageSettings:
    return _current["messages"]


def appearance() -> AppearanceSettings:
    return _current["appearance"]


async def load(db: AsyncSession) -> None:
    for row in await db.scalars(select(AppSetting)):
        if row.key in _current:
            _current[row.key] = type(_current[row.key]).model_validate(row.value)


def _changes(old: dict, new: dict, prefix: str = "") -> list[str]:
    """İşlem kaydı için okunur fark: "membership_price: 3000 -> 2500"."""
    result = []
    for key, value in new.items():
        before = old[key]
        if value == before:
            continue
        if isinstance(value, dict):
            result += _changes(before, value, f"{prefix}{key}.")
        elif isinstance(value, list):
            for i, (a, b) in enumerate(zip(before, value), start=1):
                result += _changes(a, b, f"{prefix}{key}.{i}.")
        else:
            result.append(f"{prefix}{key}: {before} -> {value}")
    return result


async def save(db: AsyncSession, staff_id: int, key: str, value: BaseModel) -> None:
    """Ayarı kaydeder; hemen geçerli olur. Kim neyi değiştirdi, işlem kaydında görünür."""
    changes = _changes(_current[key].model_dump(), value.model_dump())
    if not changes:
        return
    await db.merge(AppSetting(key=key, value=value.model_dump(), updated_by=staff_id))
    await db.commit()
    _current[key] = value
    audit("settings_updated", setting=key, changes=changes)
    await staff_service.record(db, staff_id, "settings_updated", "settings", None, f"{key} · {', '.join(changes)}")

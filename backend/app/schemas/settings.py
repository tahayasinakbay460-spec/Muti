"""Panelden değiştirilen ayarların kalıbı ve varsayılanları (bkz. services/settings_service.py)."""
from typing import Literal

from pydantic import BaseModel, Field, model_validator

# Seviyeye bağlı VIP ayrıcalıkları; ne yaptıkları: services/vip_service.py PERK_LABELS
PerkId = Literal[
    "room_theme_basic", "room_theme_animated", "entry_announce", "room_background_upload",
    "anti_kick", "hidden_visit", "gif_media", "vanity_id", "anti_mute",
]
VIP_LEVEL_COUNT = 7


class VipLevelSetting(BaseModel):
    points: int = Field(ge=0, le=1_000_000_000)      # bu seviye için gereken toplam VIP puanı
    daily_coins: int = Field(ge=0, le=10_000)        # günlük ödül


def _default_levels() -> list[VipLevelSetting]:
    return [VipLevelSetting(points=points, daily_coins=coins) for points, coins in (
        (0, 30), (5_000, 60), (20_000, 120), (50_000, 200), (120_000, 300), (300_000, 500), (800_000, 800),
    )]


def _default_perks() -> dict[PerkId, int]:
    return {
        "room_theme_basic": 2, "room_theme_animated": 3, "entry_announce": 3, "room_background_upload": 4,
        "anti_kick": 5, "hidden_visit": 5, "gif_media": 6, "vanity_id": 7, "anti_mute": 7,
    }


class VipSettings(BaseModel):
    membership_price: int = Field(default=3_000, ge=1, le=10_000_000)
    membership_days: int = Field(default=30, ge=1, le=365)
    levels: list[VipLevelSetting] = Field(default_factory=_default_levels,
                                          min_length=VIP_LEVEL_COUNT, max_length=VIP_LEVEL_COUNT)
    perks: dict[PerkId, int] = Field(default_factory=_default_perks)   # ayrıcalık → gereken seviye

    @model_validator(mode="after")
    def _check(self) -> "VipSettings":
        points = [level.points for level in self.levels]
        if points[0] != 0:
            raise ValueError("VIP 1 puanı 0 olmalı: üyelik alan herkes VIP 1 başlar.")
        if any(b <= a for a, b in zip(points, points[1:])):
            raise ValueError("Her seviyenin puanı bir öncekinden büyük olmalı.")
        if set(self.perks) != set(_default_perks()):
            raise ValueError("Bütün ayrıcalıkların seviyesi verilmeli.")
        if any(not 1 <= level <= VIP_LEVEL_COUNT for level in self.perks.values()):
            raise ValueError(f"Ayrıcalık seviyesi 1 ile {VIP_LEVEL_COUNT} arasında olmalı.")
        return self


class PerkOption(BaseModel):
    id: PerkId
    label: str


class VipSettingsOut(BaseModel):
    settings: VipSettings
    perk_options: list[PerkOption]      # panel formundaki satırlar


AppTheme = Literal["turquoise", "newyear", "violet", "rose", "gold", "forest"]


class AppearanceSettings(BaseModel):
    """Bütün kullanıcıların gördüğü renk teması ve ekrana yağan süs (frontend js/theme.js)."""
    theme: AppTheme = "turquoise"
    effect: Literal["none", "snow", "hearts", "confetti"] = "none"


class MessageSettings(BaseModel):
    """Onaylı yayıncıya yazmanın ücreti (bkz. services/paid_message_service.py)."""
    price: int = Field(default=2, ge=0, le=10_000)           # mesaj başı coin; 0 = ücretsiz
    free_messages: int = Field(default=5, ge=0, le=100)      # her yayıncıya ilk kaç mesaj ücretsiz

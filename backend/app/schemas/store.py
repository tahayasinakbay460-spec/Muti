"""
Mağaza, VIP üyelik ve hazine sandığı JSON şemaları.
"""
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

StoreItemKind = Literal["frame", "entry_effect", "chat_bubble", "name_color", "mic_wave", "room_theme", "badge"]


class StoreItemBrief(BaseModel):
    """Eşyanın yalnızca görünüşü (paket içeriğinde, profilde kullanılır)."""
    model_config = ConfigDict(from_attributes=True)

    id: int
    kind: StoreItemKind
    name: str
    style: str
    emoji: str


class StoreItemOut(StoreItemBrief):
    price_7d: int
    price_30d: int
    vip_level_required: int
    # ── İsteği atan kişiye göre ───────────────────────────────────────────────
    is_owned: bool = False            # şu an geçerli (süresi dolmamış) olarak sahip mi?
    owned_until: datetime | None = None
    is_equipped: bool = False


class OwnedItemOut(StoreItemBrief):
    """Bir kullanıcının sahip olduğu, süresi dolmamış eşya (profilde gösterilir)."""
    owned_until: datetime
    is_equipped: bool


class StorePurchaseRequest(BaseModel):
    days: Literal[7, 30]


class StorePurchaseResult(BaseModel):
    coin_balance: int
    item: StoreItemOut


class EquipRequest(BaseModel):
    # true: tak (aynı türden takılı olan çıkarılır), false: çıkar
    equipped: bool


class VipLevelOut(BaseModel):
    level: int
    points: int               # bu seviye için gereken toplam VIP puanı
    daily_coins: int          # her gün alınabilen ödül
    perks: list[str]          # bu seviyede açılan ayrıcalıklar
    items: list[StoreItemBrief]   # bu seviyede verilen eşyalar (üyelik süresince)


class VipStatus(BaseModel):
    level: int                # şu an geçerli seviye (0 = üyelik yok / bitmiş)
    saved_level: int          # üyelik bitse de saklanan seviye (yenileyince buradan devam)
    points: int               # toplam VIP puanı (VIP'ken harcanan coin)
    next_level_points: int | None   # bir sonraki seviye için gereken toplam puan (en üstte null)
    is_member: bool
    expires_at: datetime | None   # null + level>0 → süresiz üyelik
    daily_reward_available: bool
    membership_price: int
    membership_days: int
    vanity_id: str | None = None
    can_set_vanity_id: bool = False
    levels: list[VipLevelOut]


class VanityIdRequest(BaseModel):
    # 4-9 rakam; boş metin özel ID'yi kaldırır
    vanity_id: str = Field(pattern=r"^(\d{4,9})?$")


class VipPurchaseResult(BaseModel):
    coin_balance: int
    status: VipStatus


class DailyRewardResult(BaseModel):
    coins: int
    coin_balance: int


class ChestOut(BaseModel):
    """Odanın hazine sandığı. Hediyeler doldurur; dolunca herkes kapışır."""
    chest_id: str
    status: Literal["filling", "open"]
    progress: int             # şu ana kadar odada gönderilen hediyelerin coin toplamı
    target: int
    # Yalnızca açıkken dolu:
    ends_at: datetime | None = None
    coins_left: int = 0
    claimed_by_me: bool = False


class ChestClaimResult(BaseModel):
    coins: int
    coin_balance: int

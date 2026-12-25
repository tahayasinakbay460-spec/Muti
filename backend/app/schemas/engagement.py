"""
Bağlılık sistemleri JSON şemaları: günlük giriş, görevler, aile, CP, sıralamalar, etkinlikler.
"""
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.user import UserOut


# ── Günlük giriş ve görevler ──────────────────────────────────────────────────

class CheckInStatus(BaseModel):
    day: int                  # bugün alınacak (ya da alınmış) gün, 1-7
    claimed_today: bool
    rewards: list[int]        # 7 günün coin ödülleri


class CheckInResult(BaseModel):
    day: int
    coins: int
    coin_balance: int


class TaskOut(BaseModel):
    id: str
    title: str
    target: int
    progress: int
    coins: int
    claimed: bool


class TaskClaimResult(BaseModel):
    task_id: str
    coins: int
    coin_balance: int


# ── Aile ──────────────────────────────────────────────────────────────────────

def _strip(value):
    return value.strip() if isinstance(value, str) else value


# ── CP ────────────────────────────────────────────────────────────────────────

class CoupleOut(BaseModel):
    partner: UserOut
    status: Literal["pending", "active"]
    requested_by_me: bool
    since: datetime           # teklif ya da kabul anı
    cp_coins: int             # ikisinin birbirine gönderdiği hediyelerin coin toplamı ("sevgi puanı")
    level: int = 1            # CP seviyesi (sevgi puanına göre, bkz. couple_service.CP_LEVELS)
    next_level_coins: int | None = None   # bir sonraki seviye için gereken toplam puan; en üstteyse None


class CoupleStatus(BaseModel):
    active: CoupleOut | None
    incoming: list[CoupleOut]   # bana gelen, bekleyen teklifler
    outgoing: list[CoupleOut]   # benim gönderdiğim, bekleyen teklifler
    proposal_price: int


# ── Sıralamalar ───────────────────────────────────────────────────────────────

LeaderboardKind = Literal["rich", "charm", "rooms"]
LeaderboardPeriod = Literal["day", "week", "month"]


class LeaderboardEntry(BaseModel):
    rank: int
    score: int
    # Türüne göre biri dolu: kişi (rich/charm) ya da oda
    user: UserOut | None = None
    room: dict | None = None


class Leaderboard(BaseModel):
    kind: LeaderboardKind
    period: LeaderboardPeriod
    entries: list[LeaderboardEntry]
    me: LeaderboardEntry | None = None   # kişi sıralamalarında isteği atanın sırası (listede yoksa da)


# ── Etkinlikler ───────────────────────────────────────────────────────────────

EventMetric = Literal["gifts_sent", "gifts_received", "gift_count", "games_won", "checkin_days", "room_gifts"]
EventTheme = Literal["default", "newyear", "love", "gold", "ocean", "night", "game", "launch"]


class EventPrize(BaseModel):
    """Bir ödül: coin ve/veya mağaza eşyası (kaç günlük). İkisi de boş olamaz."""
    coins: int = Field(default=0, ge=0, le=10_000_000)
    item_id: int | None = None
    item_days: int = Field(default=7, ge=1, le=365)


class EventPrizeTier(EventPrize):
    """Sıra aralığına verilen ödül: rank_from..rank_to (ikisi dahil)."""
    rank_from: int = Field(ge=1, le=100)
    rank_to: int = Field(ge=1, le=100)


class EventStep(EventPrize):
    """Basamaklı ödül yolunda bir durak: bu puana ulaşan herkes ödülü alır."""
    goal: int = Field(ge=1, le=1_000_000_000)


class EventPrizeOut(BaseModel):
    goal: int | None = None           # yalnızca basamak ödülünde
    rank_from: int | None = None      # hedef ödülünde boş
    rank_to: int | None = None
    coins: int
    item: dict | None = None          # { id, name, emoji, kind, days }


class EventOut(BaseModel):
    id: int
    title: str
    description: str
    emoji: str
    metric: EventMetric
    gift: dict | None = None          # gift_count türünde sayılan hediye { id, name, emoji }
    starts_at: datetime
    ends_at: datetime
    rewards: list[int]                # eski biçim (yalnızca coin); yeni istemci `prizes`'a bakar
    prizes: list[EventPrizeOut] = []
    goal: int | None = None
    goal_prize: EventPrizeOut | None = None
    steps: list[EventPrizeOut] = []   # küçükten büyüğe
    theme: EventTheme = "default"
    status: Literal["upcoming", "active", "ended"]


class EventDetail(EventOut):
    entries: list[LeaderboardEntry]
    me: LeaderboardEntry | None = None
    claimed: list[int] = []           # ödülünü aldığım basamakların hedefleri


class EventClaimResult(BaseModel):
    coins: int                        # eklenen toplam coin
    items: list[str]                  # eklenen eşyaların adları
    claimed: list[int]
    coin_balance: int


class EventWrite(BaseModel):
    """Panelden etkinlik oluşturma / düzenleme."""
    title: str = Field(min_length=2, max_length=80)
    description: str = Field(default="", max_length=500)
    emoji: str = Field(default="🎉", min_length=1, max_length=16)
    metric: EventMetric
    gift_id: int | None = None
    starts_at: datetime
    ends_at: datetime
    prizes: list[EventPrizeTier] = Field(default_factory=list, max_length=20)
    goal: int | None = Field(default=None, ge=1, le=1_000_000_000)
    goal_prize: EventPrize | None = None
    steps: list[EventStep] = Field(default_factory=list, max_length=10)
    theme: EventTheme = "default"


class AdminEventOut(EventOut):
    gift_id: int | None = None
    finalized_at: datetime | None = None


class WeeklyWinner(BaseModel):
    """Geçen haftaların Zengin / Çekici ilk 3'ü (sıralama ödülü alanlar)."""
    week: str
    kind: Literal["rich", "charm"]
    rank: int
    score: int
    user: UserOut

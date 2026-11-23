"""Kırmızı zarf ve şans çarkı şemaları (bkz. services/red_packet_service.py, services/wheel_service.py)."""
from datetime import datetime

from pydantic import BaseModel, Field

from app.schemas.user import UserOut


class RedPacketCreate(BaseModel):
    coins: int = Field(ge=100, le=1_000_000)     # toplam coin
    count: int = Field(ge=1, le=50)              # kaç kişi kapabilir


class RedPacketOut(BaseModel):
    id: int
    room_id: int
    sender: UserOut
    total_coins: int
    count: int
    remaining_count: int
    opens_at: datetime
    expires_at: datetime
    server_time: datetime      # istemci "kaç saniye sonra açılır" sayacını sunucu saatine göre kursun


class RedPacketClaimResult(BaseModel):
    packet_id: int
    coins: int
    coin_balance: int
    remaining_count: int


class WheelPrizeOut(BaseModel):
    label: str
    emoji: str


class WheelOut(BaseModel):
    cost: int
    prizes: list[WheelPrizeOut]


class WheelSpinResult(BaseModel):
    prize_index: int           # çark bu dilimde durur
    prize: WheelPrizeOut
    coins_won: int
    coin_balance: int

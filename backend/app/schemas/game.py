"""
Hızlı oyun şemaları: oyun listesi + kişinin istatistiği, oyun sıralaması.
"""
from pydantic import BaseModel

from app.schemas.user import UserOut


class GameStatOut(BaseModel):
    played: int = 0
    wins: int = 0
    losses: int = 0
    draws: int = 0
    rating: int = 1000


class GameInfoOut(BaseModel):
    game: str
    title: str
    players: int
    move_seconds: int
    stats: GameStatOut
    # Şu an bu oyunda rakip arayan kişi sayısı (lobide "3 kişi arıyor")
    searching: int = 0


class GameLeaderOut(BaseModel):
    rank: int
    user: UserOut
    rating: int
    wins: int
    played: int

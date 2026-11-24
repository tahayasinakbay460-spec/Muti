"""
/api/v1/games — hızlı oyun listesi (kişinin istatistiğiyle) ve oyun sıralaması.
Maçın kendisi WebSocket'tedir (bkz. realtime/play.py); burada yalnızca okunan bilgiler var.
"""
from fastapi import APIRouter

from app.core.deps import CurrentUserId, DbSession
from app.realtime.play import play
from app.schemas.game import GameInfoOut, GameLeaderOut
from app.services import game_service

router = APIRouter(prefix="/games", tags=["games"])


@router.get("", response_model=list[GameInfoOut])
async def list_games(user_id: CurrentUserId, db: DbSession):
    return await game_service.list_games(db, user_id, play.searching_counts())


@router.get("/{game}/leaderboard", response_model=list[GameLeaderOut])
async def leaderboard(game: str, user_id: CurrentUserId, db: DbSession):
    return await game_service.leaderboard(db, game, user_id)

"""
Oyun sonuçları ve istatistik (veritabanı tarafı). Maçın kendisi realtime/play.py'de.

ELO PUANI: Beklenen skor = 1 / (1 + 10^((rakip - ben) / 400)). Kazanınca 1, berabere 0,5, kaybedince 0
alınır; puan K × (gerçek - beklenen) kadar değişir. Güçlüyü yenen çok, zayıfı yenen az kazanır.
Bota karşı maçta puan değişmez.
"""
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import NotFoundError
from app.games import ENGINES
from app.models import START_RATING, GameResult, GameStat
from app.schemas.game import GameInfoOut, GameLeaderOut, GameStatOut
from app.services import user_service

ELO_K = 32


def elo_delta(rating: int, rival: int, score: float) -> int:
    expected = 1 / (1 + 10 ** ((rival - rating) / 400))
    return round(ELO_K * (score - expected))


async def _stats(db: AsyncSession, user_ids: list[int], game: str) -> dict[int, GameStat]:
    rows = await db.scalars(select(GameStat).where(GameStat.user_id.in_(user_ids), GameStat.game == game))
    return {row.user_id: row for row in rows}


async def ratings(db: AsyncSession, user_ids: list[int], game: str) -> dict[int, int]:
    stats = await _stats(db, user_ids, game)
    return {uid: stats[uid].rating if uid in stats else START_RATING for uid in user_ids}


async def record_match(
    db: AsyncSession, match_id: str, game: str, players: list[dict], winner: int | None, reason: str,
) -> dict[int, dict]:
    """
    Biten maçı yazar. players: sıra sırasıyla {"id", "is_bot"}. Bot satırı yazılmaz.
    Dönüş: { kullanıcı id: {"before", "after", "outcome"} } (sonuç ekranında puan değişimi).
    """
    humans = [(seat, p) for seat, p in enumerate(players) if not p.get("is_bot")]
    if not humans:
        return {}
    vs_bot = len(humans) < len(players)
    solo = len(players) == 1              # tek kişilik oyun: rakip yok, puan (Elo) değişmez
    stats = await _stats(db, [p["id"] for _, p in humans], game)
    for _, player in humans:
        if player["id"] not in stats:
            stats[player["id"]] = GameStat(user_id=player["id"], game=game, played=0, wins=0, losses=0, draws=0,
                                           rating=START_RATING)
            db.add(stats[player["id"]])

    def score(seat: int) -> float:
        return 0.5 if winner is None else (1.0 if seat == winner else 0.0)

    changes: dict[int, dict] = {}
    for seat, player in humans:
        row = stats[player["id"]]
        before = row.rating
        after = before
        # Puan yalnızca insanlar arası maçta; iki kişiden fazlasında herkese karşı ortalama alınır
        if not vs_bot and not solo:
            rivals = [stats[p["id"]].rating for s, p in humans if s != seat]
            deltas = [elo_delta(before, r, score(seat)) for r in rivals]
            after = max(100, before + round(sum(deltas) / len(deltas)))
        # Tek kişilikte kazanan yoksa bırakılmıştır; berabere sayılmaz
        outcome = "draw" if winner is None and not solo else ("win" if seat == winner else "loss")
        changes[player["id"]] = {"before": before, "after": after, "outcome": outcome}

    for seat, player in humans:
        row, change = stats[player["id"]], changes[player["id"]]
        row.played += 1
        row.wins += change["outcome"] == "win"
        row.losses += change["outcome"] == "loss"
        row.draws += change["outcome"] == "draw"
        row.rating = change["after"]
        db.add(GameResult(match_id=match_id, game=game, user_id=player["id"], seat=seat, outcome=change["outcome"],
                          reason=reason, vs_bot=vs_bot, rating_before=change["before"], rating_after=change["after"]))
    await db.commit()
    return changes


async def list_games(db: AsyncSession, user_id: int, searching: dict[str, int]) -> list[GameInfoOut]:
    stats = {row.game: row for row in await db.scalars(select(GameStat).where(GameStat.user_id == user_id))}
    result = []
    for engine in ENGINES.values():
        row = stats.get(engine.name)
        result.append(GameInfoOut(
            game=engine.name, title=engine.title, players=engine.players, move_seconds=engine.move_seconds,
            stats=GameStatOut(played=row.played, wins=row.wins, losses=row.losses, draws=row.draws, rating=row.rating)
            if row else GameStatOut(),
            searching=searching.get(engine.name, 0),
        ))
    return result


async def leaderboard(db: AsyncSession, game: str, viewer_id: int, limit: int = 50) -> list[GameLeaderOut]:
    if game not in ENGINES:
        raise NotFoundError("Oyun bulunamadı.")
    if ENGINES[game].players == 1:
        # Tek kişilik oyunda rakip yok: sıralama çözülen bulmaca sayısına göre, eşitlikte az denemeyle çözen önde
        query = select(GameStat).where(GameStat.game == game, GameStat.wins > 0).order_by(GameStat.wins.desc(), GameStat.played)
    else:
        query = (select(GameStat).where(GameStat.game == game, GameStat.played > 0)
                 .order_by(GameStat.rating.desc(), GameStat.wins.desc()))
    rows = list(await db.scalars(query.limit(limit)))
    users = await user_service.load_users_out(db, {r.user_id for r in rows}, viewer_id=viewer_id)
    return [GameLeaderOut(rank=i + 1, user=users[r.user_id], rating=r.rating, wins=r.wins, played=r.played)
            for i, r in enumerate(rows) if r.user_id in users]

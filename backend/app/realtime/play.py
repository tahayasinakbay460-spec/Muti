"""
Hızlı oyun: eşleşme (rakip arama), maç yönetimi, bot.

AKIŞ (hepsi kişiye özel /ws/me kanalından):
  istemci `play:queue {game}`  → sıraya girer, `play:queued` döner
  sunucu rakip bulur          → iki oyuncuya da `play:state` (maç başladı)
  istemci `play:move {move}`   → sunucu kuralı motorla denetler → herkese yeni `play:state`
  maç biter                    → son `play:state` (status=finished, kazanan, puan değişimi)

EŞLEŞME: Oyun başına bir bekleme sırası. Puanı yakın iki kişi eşleşir; kişi bekledikçe kabul edilen
puan farkı büyür (önce dengeli rakip, uzun beklemede herhangi biri). BOT_AFTER saniye içinde kimse
çıkmazsa bot gelir: kullanıcı az olduğunda kimse boş beklemesin. Bot adında "Bot" yazar.

SUNUCU OTORİTEDİR: hamlenin geçerliliğine, sıraya, kazanana motor (app/games) karar verir.
SÜRE: Sırası gelen MOVE süresi içinde oynamazsa motorun `on_timeout` kuralı uygulanır (hükmen yenilgi).
Uygulamayı kapatıp açan `play:resume` ile kaldığı maçın son durumunu alır.

DEMO KISAYOLU: Sıralar ve maçlar bu sürecin belleğinde. Birden çok sunucuda Redis'e taşınır (sıra =
sorted set, maç durumu = JSON; motor durumu zaten JSON'a çevrilebilir sözlük).
"""
import asyncio
import logging
import random
import secrets
import time
from dataclasses import dataclass, field
from datetime import datetime, timedelta

from app.core.database import SessionLocal, utcnow
from app.games import ENGINES, GameEngine, InvalidMove, Outcome
from app.realtime import events
from app.realtime.hub import user_hub
from app.services import game_service, user_service

logger = logging.getLogger("muti.play")

BOT_AFTER_SECONDS = 12.0          # bu kadar beklenince bot gelir
BOT_THINK_SECONDS = (0.7, 1.8)    # bot insan gibi biraz düşünür
BASE_RATING_WINDOW = 150          # ilk anda kabul edilen puan farkı
WINDOW_GROWTH_PER_SECOND = 50     # her saniye beklemede pencere bu kadar büyür
FINISHED_KEEP_SECONDS = 60        # biten maç bu kadar bellekte kalır (resume için)

BOT_PLAYER = {"id": 0, "username": "muti_bot", "display_name": "Muti Bot", "avatar_url": None, "is_bot": True}


@dataclass
class QueueEntry:
    user: dict
    rating: int
    since: float = field(default_factory=time.monotonic)


@dataclass
class Match:
    match_id: str
    engine: GameEngine
    players: list[dict]
    state: dict
    status: str = "playing"
    winner: int | None = None
    reason: str | None = None
    deadline: datetime | None = None
    # Her durum değişikliğinde artar: eski zamanlayıcı / bot görevi uyanınca güncel değilse bir şey yapmaz
    version: int = 0
    ratings: dict = field(default_factory=dict)       # bitince: { kullanıcı id: {before, after, outcome} }

    def seat_of(self, user_id: int) -> int | None:
        return next((i for i, p in enumerate(self.players) if not p.get("is_bot") and p["id"] == user_id), None)

    def humans(self) -> list[int]:
        return [p["id"] for p in self.players if not p.get("is_bot")]

    def payload(self, seat: int | None) -> dict:
        return {
            "match_id": self.match_id, "game": self.engine.name, "status": self.status, "players": self.players,
            "me": seat, "to_move": self.engine.to_move(self.state) if self.status == "playing" else [],
            "deadline": self.deadline.isoformat() if self.deadline else None,
            "move_seconds": self.engine.move_seconds,
            "winner": self.winner, "reason": self.reason, "ratings": self.ratings,
            "state": self.engine.view(self.state, seat),
        }


class PlayError(Exception):
    def __init__(self, code: str, detail: str):
        super().__init__(detail)
        self.code, self.detail = code, detail


class PlayManager:
    def __init__(self) -> None:
        self.queues: dict[str, list[QueueEntry]] = {name: [] for name in ENGINES}
        self.matches: dict[str, Match] = {}
        self.user_match: dict[int, str] = {}
        self._tasks: set[asyncio.Task] = set()
        self._ticker: asyncio.Task | None = None
        self.rng = random.Random(secrets.randbits(64))
        # Testler kısaltabilsin diye örnek değişkenleri
        self.bot_after = BOT_AFTER_SECONDS
        self.bot_think = BOT_THINK_SECONDS
        self.move_seconds_override: float | None = None

    # ── Yardımcılar ──────────────────────────────────────────────────────────
    def _spawn(self, coro) -> None:
        task = asyncio.create_task(coro)
        self._tasks.add(task)
        task.add_done_callback(self._tasks.discard)

    def searching_counts(self) -> dict[str, int]:
        return {game: len(queue) for game, queue in self.queues.items()}

    def queued_game(self, user_id: int) -> str | None:
        return next((g for g, q in self.queues.items() if any(e.user["id"] == user_id for e in q)), None)

    async def _send(self, user_id: int, event: str, payload: dict) -> None:
        await user_hub.publish(user_id, event, payload)

    async def _publish(self, match: Match) -> None:
        for seat, player in enumerate(match.players):
            if not player.get("is_bot"):
                await self._send(player["id"], events.PLAY_STATE, match.payload(seat))

    # ── Sıra ─────────────────────────────────────────────────────────────────
    async def queue(self, user_id: int, game: str) -> None:
        engine = ENGINES.get(game)
        if engine is None:
            raise PlayError("invalid_game", "Bilinmeyen oyun.")
        if user_id in self.user_match:
            # Zaten maçta: yeni sıra yerine sürdüğü maçı gönder
            await self.resume(user_id)
            return
        current = self.queued_game(user_id)
        if current is not None:
            self._remove_from_queue(user_id)
        async with SessionLocal() as db:
            users = await user_service.load_users_out(db, {user_id}, viewer_id=None)
            rating = (await game_service.ratings(db, [user_id], game))[user_id]
        user = users[user_id].model_dump(mode="json")
        self.queues[game].append(QueueEntry(user=user, rating=rating))
        await self._send(user_id, events.PLAY_QUEUED, {"game": game, "bot_after": self.bot_after})
        await self._try_match(game)
        self._ensure_ticker()

    def _remove_from_queue(self, user_id: int) -> bool:
        removed = False
        for game, queue in self.queues.items():
            kept = [e for e in queue if e.user["id"] != user_id]
            removed = removed or len(kept) != len(queue)
            self.queues[game] = kept
        return removed

    async def cancel(self, user_id: int) -> None:
        if self._remove_from_queue(user_id):
            await self._send(user_id, events.PLAY_CANCELLED, {})

    def _ensure_ticker(self) -> None:
        if self._ticker is None or self._ticker.done():
            self._ticker = asyncio.create_task(self._tick_forever())

    async def _tick_forever(self) -> None:
        """Bekleyen varken saniyede birkaç kez: pencere genişledi mi, bot zamanı geldi mi?"""
        while any(self.queues.values()):
            await asyncio.sleep(0.25)
            for game in ENGINES:
                try:
                    await self._try_match(game)
                except Exception:   # bir oyunun hatası sırayı durdurmasın
                    logger.exception("matchmaking tick failed")

    async def _try_match(self, game: str) -> None:
        engine = ENGINES[game]
        queue = self.queues[game]
        now = time.monotonic()
        queue.sort(key=lambda e: e.since)
        # En uzun bekleyenden başla: penceresine giren en yakın puanlı rakiplerle masa kur
        while len(queue) >= 1:
            first = queue[0]
            waited = now - first.since
            window = BASE_RATING_WINDOW + WINDOW_GROWTH_PER_SECOND * waited
            rivals = sorted((e for e in queue[1:] if abs(e.rating - first.rating) <= window),
                            key=lambda e: abs(e.rating - first.rating))
            need = engine.players - 1
            if len(rivals) >= need:
                group = [first, *rivals[:need]]
            elif waited >= self.bot_after:
                group = [first, *rivals]        # eksik koltuklar bot
            else:
                break
            for entry in group:
                queue.remove(entry)
            await self._start(engine, [e.user for e in group])

    # ── Maç ──────────────────────────────────────────────────────────────────
    async def _start(self, engine: GameEngine, users: list[dict]) -> None:
        bots = [dict(BOT_PLAYER, id=-(i + 1)) for i in range(engine.players - len(users))]
        players = users + bots
        self.rng.shuffle(players)         # kim hangi koltukta: rastgele
        match = Match(match_id=secrets.token_hex(8), engine=engine, players=players,
                      state=engine.new_state(self.rng))
        self.matches[match.match_id] = match
        for user in users:
            self.user_match[user["id"]] = match.match_id
        logger.info("match started game=%s match=%s humans=%d bots=%d", engine.name, match.match_id,
                    len(users), len(bots))
        self._arm(match)
        await self._publish(match)
        self._schedule_bots(match)

    def _move_seconds(self, match: Match) -> float:
        return self.move_seconds_override or match.engine.move_seconds

    def _arm(self, match: Match) -> None:
        """Yeni hamle süresi başlatır."""
        seconds = self._move_seconds(match)
        match.deadline = utcnow() + timedelta(seconds=seconds)
        self._spawn(self._expire(match.match_id, match.version, seconds))

    async def _expire(self, match_id: str, version: int, seconds: float) -> None:
        await asyncio.sleep(seconds)
        match = self.matches.get(match_id)
        if match is None or match.status != "playing" or match.version != version:
            return
        await self._finish(match, match.engine.on_timeout(match.state))

    def _schedule_bots(self, match: Match) -> None:
        if match.status != "playing":
            return
        for seat in match.engine.to_move(match.state):
            if match.players[seat].get("is_bot"):
                self._spawn(self._bot_turn(match.match_id, match.version, seat))

    async def _bot_turn(self, match_id: str, version: int, seat: int) -> None:
        await asyncio.sleep(self.rng.uniform(*self.bot_think))
        match = self.matches.get(match_id)
        if match is None or match.status != "playing" or match.version != version:
            return
        if seat not in match.engine.to_move(match.state):
            return
        await self._apply(match, seat, match.engine.bot_move(match.state, seat, self.rng))

    async def move(self, user_id: int, move) -> None:
        match = self.matches.get(self.user_match.get(user_id, ""))
        if match is None or match.status != "playing":
            raise PlayError("no_match", "Süren bir maçın yok.")
        await self._apply(match, match.seat_of(user_id), move)

    async def _apply(self, match: Match, seat: int, move) -> None:
        before = set(match.engine.to_move(match.state))
        try:
            outcome = match.engine.apply(match.state, seat, move)
        except InvalidMove as error:
            raise PlayError(error.code, error.detail) from None
        match.version += 1
        if outcome.finished:
            await self._finish(match, outcome)
            return
        # Yeni bir sıra başladıysa (yeni kişi hamle yapacak) süre baştan başlar; aynı anda seçilen
        # oyunlarda (TKM) biri seçince diğerinin süresi uzamaz.
        after = set(match.engine.to_move(match.state))
        if after - before or not after & before:
            self._arm(match)
        else:
            self._spawn(self._expire(match.match_id, match.version,
                                     max(0.0, (match.deadline - utcnow()).total_seconds())))
        await self._publish(match)
        self._schedule_bots(match)

    async def _finish(self, match: Match, outcome: Outcome) -> None:
        match.status, match.winner, match.reason = "finished", outcome.winner, outcome.reason
        match.version += 1
        match.deadline = None
        try:
            async with SessionLocal() as db:
                match.ratings = {
                    str(uid): change for uid, change in (await game_service.record_match(
                        db, match.match_id, match.engine.name, match.players, outcome.winner, outcome.reason or "win",
                    )).items()
                }
        except Exception:
            logger.exception("could not record match %s", match.match_id)
        for user_id in match.humans():
            if self.user_match.get(user_id) == match.match_id:
                del self.user_match[user_id]
        await self._publish(match)
        self._spawn(self._forget(match.match_id))

    async def _forget(self, match_id: str) -> None:
        await asyncio.sleep(FINISHED_KEEP_SECONDS)
        self.matches.pop(match_id, None)

    async def leave(self, user_id: int) -> None:
        """Oyuncu maçı bıraktı: hükmen kaybeder (iki kişilikte rakip kazanır)."""
        await self.cancel(user_id)
        match = self.matches.get(self.user_match.get(user_id, ""))
        if match is None or match.status != "playing":
            return
        seat = match.seat_of(user_id)
        winner = 1 - seat if match.engine.players == 2 else None
        await self._finish(match, Outcome(True, winner, "forfeit"))

    async def resume(self, user_id: int) -> None:
        """Uygulamaya dönen kişiye: maçtaysa maçın son hali, sıradaysa "arıyor", değilse boş."""
        match = self.matches.get(self.user_match.get(user_id, ""))
        if match is not None:
            await self._send(user_id, events.PLAY_STATE, match.payload(match.seat_of(user_id)))
            return
        game = self.queued_game(user_id)
        if game is not None:
            await self._send(user_id, events.PLAY_QUEUED, {"game": game, "bot_after": self.bot_after})
        else:
            await self._send(user_id, events.PLAY_IDLE, {})

    def on_disconnect(self, user_id: int) -> None:
        """Kişinin son bağlantısı koptu: sıradan çıkar (maç sürer; oynamazsa süre kuralı işler)."""
        if not user_hub.is_connected(user_id):
            self._remove_from_queue(user_id)

    def reset(self) -> None:
        """Testler için: her şeyi temizle."""
        for task in [*self._tasks, self._ticker]:
            if task is not None:
                task.cancel()
        self.__init__()


play = PlayManager()


async def handle(user_id: int, event: str, payload: dict) -> None:
    """/ws/me'den gelen `play:*` olayını işler; hata kişiye `play:error` olarak döner."""
    try:
        if event == events.PLAY_QUEUE:
            await play.queue(user_id, str(payload.get("game", "")))
        elif event == events.PLAY_CANCEL:
            await play.cancel(user_id)
        elif event == events.PLAY_MOVE:
            await play.move(user_id, payload.get("move"))
        elif event == events.PLAY_LEAVE:
            await play.leave(user_id)
        elif event == events.PLAY_RESUME:
            await play.resume(user_id)
    except PlayError as error:
        await user_hub.publish(user_id, events.PLAY_ERROR, {"code": error.code, "detail": error.detail})

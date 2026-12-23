"""
Hızlı oyun: eşleşme (rakip arama), maç yönetimi, bot.

AKIŞ (hepsi kişiye özel /ws/me kanalından):
  istemci `play:queue {game, mode}`:
    mode="human" → sıraya girer, `play:queued` döner; rakip bulunana kadar bekler (bot gelmez)
    mode="bot"   → beklemeden bota karşı maç başlar
  sunucu rakip bulur          → iki oyuncuya da `play:state` (maç başladı)
  istemci `play:move {move}`   → sunucu kuralı motorla denetler → herkese yeni `play:state`
  maç biter                    → son `play:state` (status=finished, kazanan, puan değişimi)

EŞLEŞME: Oyun başına bir bekleme sırası (bellekte liste). Sırada bekleyen varken saniyede dört kez
"eşleşebilecek iki kişi var mı?" diye bakılır. Puanı yakın iki kişi eşleşir; kişi bekledikçe kabul edilen
puan farkı büyür (önce dengeli rakip, uzun beklemede herhangi biri). Bot yalnızca oyuncu "Botla oyna"
derse gelir; bot adında "Bot" yazar, zorluğu oyuncunun puanına göre seçilir.

DÖRT KİŞİLİK OYUNLAR (101 Okey): Masa dört kişiyle başlar. Sırada en uzun bekleyen GROUP_FILL_SECONDS
beklediğinde en az iki kişi varsa masa onlarla açılır, boş koltuklara bot oturur. Tek başına bekleyene
istemci 30 sn sonra "Botlarla oynamak ister misin?" diye sorar (kabul ederse mode="bot"). Sıradakilere
masanın dolma durumu `play:queued {waiting, need}` ile gider. Maçtan çıkan ya da üst üste süresi dolan
oyuncunun yerine bot geçer (maç diğerleri için sürer); çıkan yenilmiş sayılır.

SUNUCU OTORİTEDİR: hamlenin geçerliliğine, sıraya, kazanana motor (app/games) karar verir.
SÜRE: Sırası gelen MOVE süresi içinde oynamazsa motorun `on_timeout` kuralı uygulanır (çoğunlukla hükmen
yenilgi; motor oyunu bitirmeden ilerletebilir de).
Uygulamayı kapatıp açan `play:resume` ile kaldığı maçın son durumunu alır.

DEMO KISAYOLU: Sıralar ve maçlar bu sürecin belleğinde. Birden çok sunucuda Redis'e taşınır (sıra =
sorted set, maç durumu = JSON; motor durumu zaten JSON'a çevrilebilir sözlük).
"""
import asyncio
import logging
import secrets
import time
from dataclasses import dataclass, field
from datetime import datetime, timedelta

from app.core.database import SessionLocal, utcnow
from app.games import ENGINES, GameEngine, InvalidMove, Outcome
from app.games.base import SECURE_RNG
from app.realtime import events
from app.realtime.hub import user_hub
from app.services import game_service, user_service
from app.voice import voice_provider

logger = logging.getLogger("muti.play")

BOT_THINK_SECONDS = (0.7, 1.8)    # bot insan gibi biraz düşünür
BASE_RATING_WINDOW = 150          # ilk anda kabul edilen puan farkı
WINDOW_GROWTH_PER_SECOND = 50     # her saniye beklemede pencere bu kadar büyür
FINISHED_KEEP_SECONDS = 60        # biten maç bu kadar bellekte kalır (resume için)
CHAT_MAX_LENGTH = 120             # maç içi mesajın en uzun hali (kısa sohbet: "iyi oyunlar", "güzel zar")
GROUP_FILL_SECONDS = 25           # çok kişilik oyunda en az iki kişi bu kadar bekleyince eksikler bot olur
CHAT_KEEP = 30                   # maçta saklanan son mesaj sayısı (uygulamaya dönen görsün)

# Bot zorluğu oyuncunun o oyundaki puanına (Elo) göre: yeni başlayan kolay bota, iyi oyuncu zor bota denk gelir
BOT_LEVEL_BY_RATING = ((950, "easy"), (1150, "normal"))


def bot_level_for(rating: int) -> str:
    return next((level for limit, level in BOT_LEVEL_BY_RATING if rating < limit), "hard")


BOT_PLAYER = {"id": 0, "username": "muti_bot", "display_name": "Muti Bot", "avatar_url": None, "is_bot": True}


@dataclass
class QueueEntry:
    user: dict
    rating: int
    options: dict = field(default_factory=dict)
    setup: object = None              # oyuncunun kişisel hazırlığı (futbolda diziliş); motor denetler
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
    voice: set = field(default_factory=set)           # sesli sohbete katılan oyuncular (kullanıcı id)
    chat: list = field(default_factory=list)          # maç içi son mesajlar: {from, text, at}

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
            "chat": self.chat,
            "state": self.engine.view(self.state, seat),
        }


class PlayError(Exception):
    def __init__(self, code: str, detail: str):
        super().__init__(detail)
        self.code, self.detail = code, detail


class PlayManager:
    def __init__(self) -> None:
        # Sıra anahtarı: oyun adı, kural seçenekli oyunda "oyun:seçenek" (ör. "okey101:folding"); aynı
        # kurallı masayı isteyenler aynı sırada eşleşir
        self.queues: dict[str, list[QueueEntry]] = {name: [] for name in ENGINES}
        self.matches: dict[str, Match] = {}
        self.user_match: dict[int, str] = {}
        self._tasks: set[asyncio.Task] = set()
        self._ticker: asyncio.Task | None = None
        # İşletim sisteminin şifreleme kalitesindeki rastgele sayı kaynağı (os.urandom): zar sonucu önceden
        # tahmin edilemez, tohum (seed) yoktur. Sıradan random.Random, yeterince çıktısı izlenince tahmin
        # edilebilir; zarlı (ileride belki ödüllü) oyunlarda bunu istemeyiz. Bkz. games/base.py SECURE_RNG.
        self.rng = SECURE_RNG
        # Testler kısaltabilsin diye örnek değişkenleri
        self.bot_think = BOT_THINK_SECONDS
        self.move_seconds_override: float | None = None
        self.group_fill = GROUP_FILL_SECONDS

    # ── Yardımcılar ──────────────────────────────────────────────────────────
    def _spawn(self, coro) -> None:
        task = asyncio.create_task(coro)
        self._tasks.add(task)
        task.add_done_callback(self._tasks.discard)

    def searching_counts(self) -> dict[str, int]:
        counts: dict[str, int] = {}
        for key, queue in self.queues.items():
            game = key.split(":")[0]
            counts[game] = counts.get(game, 0) + len(queue)
        return counts

    def queued_key(self, user_id: int) -> str | None:
        return next((k for k, q in self.queues.items() if any(e.user["id"] == user_id for e in q)), None)

    def queued_game(self, user_id: int) -> str | None:
        key = self.queued_key(user_id)
        return key.split(":")[0] if key else None

    async def _send(self, user_id: int, event: str, payload: dict) -> None:
        await user_hub.publish(user_id, event, payload)

    async def _publish(self, match: Match) -> None:
        for seat, player in enumerate(match.players):
            if not player.get("is_bot"):
                await self._send(player["id"], events.PLAY_STATE, match.payload(seat))

    # ── Sıra ─────────────────────────────────────────────────────────────────
    async def queue(self, user_id: int, game: str, mode: str = "human", options=None, setup=None) -> None:
        engine = ENGINES.get(game)
        if engine is None:
            raise PlayError("invalid_game", "Bilinmeyen oyun.")
        if mode not in ("human", "bot"):
            raise PlayError("invalid_mode", "Rakip türü seçilmedi.")
        options = engine.clean_options(options)
        key = engine.queue_key(options)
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
        if mode == "bot" or engine.seats(options) == 1:
            # Bekleme yok: bota karşı maç (ve tek kişilik oyun) hemen başlar
            await self._start(engine, [user], rating=rating, options=options, setups={user_id: setup})
            return
        self.queues.setdefault(key, []).append(QueueEntry(user=user, rating=rating, options=options, setup=setup))
        await self._announce_queue(key)
        await self._try_match(key)
        self._ensure_ticker()

    async def _announce_queue(self, key: str | None) -> None:
        """Sıradakilere: masada kaç kişi toplandı (dört kişilik oyunda koltuklar dolarken görünsün)."""
        if key is None:
            return
        queue = self.queues.get(key, [])
        game = key.split(":")[0]
        need = ENGINES[game].seats(queue[0].options) if queue else ENGINES[game].players
        waiting = [e.user for e in sorted(queue, key=lambda e: e.since)]
        for entry in queue:
            group = [entry.user, *[u for u in waiting if u["id"] != entry.user["id"]]][:need]
            await self._send(entry.user["id"], events.PLAY_QUEUED,
                             {"game": game, "waiting": group, "need": need})

    def _remove_from_queue(self, user_id: int) -> bool:
        removed = False
        for game, queue in self.queues.items():
            kept = [e for e in queue if e.user["id"] != user_id]
            removed = removed or len(kept) != len(queue)
            self.queues[game] = kept
        return removed

    async def cancel(self, user_id: int) -> None:
        key = self.queued_key(user_id)
        if self._remove_from_queue(user_id):
            await self._send(user_id, events.PLAY_CANCELLED, {})
            await self._announce_queue(key)

    def _ensure_ticker(self) -> None:
        if self._ticker is None or self._ticker.done():
            self._ticker = asyncio.create_task(self._tick_forever())

    async def _tick_forever(self) -> None:
        """Bekleyen varken saniyede birkaç kez: bekledikçe puan penceresi genişledi, artık eşleşen var mı?"""
        while any(self.queues.values()):
            await asyncio.sleep(0.25)
            for key in list(self.queues):
                try:
                    await self._try_match(key)
                except Exception:   # bir oyunun hatası sırayı durdurmasın
                    logger.exception("matchmaking tick failed")

    async def _try_match(self, key: str) -> None:
        engine = ENGINES[key.split(":")[0]]
        queue = self.queues[key]
        now = time.monotonic()
        queue.sort(key=lambda e: e.since)
        # En uzun bekleyenden başla: penceresine giren en yakın puanlı rakiplerle masa kur
        while len(queue) >= 1:
            first = queue[0]
            waited = now - first.since
            window = BASE_RATING_WINDOW + WINDOW_GROWTH_PER_SECOND * waited
            rivals = sorted((e for e in queue[1:] if abs(e.rating - first.rating) <= window),
                            key=lambda e: abs(e.rating - first.rating))
            seats = engine.seats(first.options)
            need = seats - 1
            if len(rivals) >= need:
                group = [first, *rivals[:need]]
            elif seats > 2 and len(queue) >= 2 and waited >= self.group_fill:
                # Çok kişilik oyunda uzun bekleyen var: toplanabilenlerle başla, eksik koltuklar bot
                group = queue[:seats]
            else:
                break
            for entry in group:
                queue.remove(entry)
            await self._start(engine, [e.user for e in group], rating=min(e.rating for e in group),
                              options=group[0].options, setups={e.user["id"]: e.setup for e in group})
            await self._announce_queue(key)

    # ── Maç ──────────────────────────────────────────────────────────────────
    async def _start(self, engine: GameEngine, users: list[dict], rating: int = 1000, options: dict | None = None,
                     setups: dict | None = None) -> None:
        level = bot_level_for(rating)
        seats = engine.seats(options or {})
        bots = [dict(BOT_PLAYER, id=-(i + 1), level=level) for i in range(seats - len(users))]
        players = users + bots
        self.rng.shuffle(players)         # kim hangi koltukta: rastgele
        match = Match(match_id=secrets.token_hex(8), engine=engine, players=players,
                      state=engine.new_state(self.rng))
        if bots:
            match.state["bot_level"] = level        # bot mantığı zorluğu durumdan okur
        match.state.update(options or {})           # masa kuralları (ör. katlamalı) motorun durumuna yazılır
        engine.setup(match.state, seats)
        for user_id, setup in (setups or {}).items():
            if setup is not None:
                engine.prepare(match.state, match.seat_of(user_id), setup)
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
        if not self.move_seconds_override:
            seconds += match.engine.extra_seconds(match.state)
        match.deadline = utcnow() + timedelta(seconds=seconds)
        self._spawn(self._expire(match.match_id, match.version, seconds))

    async def _expire(self, match_id: str, version: int, seconds: float) -> None:
        await asyncio.sleep(seconds)
        match = self.matches.get(match_id)
        if match is None or match.status != "playing" or match.version != version:
            return
        outcome = match.engine.on_timeout(match.state)
        if outcome.finished:
            await self._finish(match, outcome)
            return
        # Motor süre dolunca oyunu bitirmeden ilerletti (tur oyuncunun yerine oynandı). Üst üste çok kez
        # süresi dolan oyuncu (çok kişilik oyunda) masayı bırakmış sayılır: yerine bot geçer.
        for seat in match.engine.abandoned(match.state):
            if not match.players[seat].get("is_bot"):
                await self._replace_with_bot(match, seat)
        if match.status != "playing":
            return
        match.version += 1
        self._arm(match)
        await self._publish(match)
        self._schedule_bots(match)

    def _schedule_bots(self, match: Match) -> None:
        if match.status != "playing":
            return
        for seat in match.engine.to_move(match.state):
            if match.players[seat].get("is_bot"):
                delay = self.rng.uniform(*self.bot_think) * match.engine.bot_pace(match.state)
                self._spawn(self._bot_turn(match.match_id, match.version, seat, delay))

    async def _bot_turn(self, match_id: str, version: int, seat: int, delay: float) -> None:
        await asyncio.sleep(delay)
        match = self.matches.get(match_id)
        if match is None or match.status != "playing" or match.version != version:
            return
        if seat not in match.engine.to_move(match.state):
            return
        # Bot hesabı uzun sürebilir (bilardoda aday vuruşları dener): ayrı iş parçacığında yapılır ki
        # sunucu bu arada başka oyunculara cevap vermeye devam etsin. Bot durumu değiştirmez, yalnızca okur.
        move = await asyncio.to_thread(match.engine.bot_move, match.state, seat, self.rng)
        if match.status != "playing" or match.version != version:
            return
        await self._apply(match, seat, move)

    async def move(self, user_id: int, move) -> None:
        match = self.matches.get(self.user_match.get(user_id, ""))
        if match is None or match.status != "playing":
            raise PlayError("no_match", "Süren bir maçın yok.")
        await self._apply(match, match.seat_of(user_id), move)

    async def _apply(self, match: Match, seat: int, move) -> None:
        before = set(match.engine.to_move(match.state))
        turn_before = match.state.get("turn_no")
        try:
            outcome = match.engine.apply(match.state, seat, move, self.rng)
        except InvalidMove as error:
            raise PlayError(error.code, error.detail) from None
        match.version += 1
        if outcome.finished:
            await self._finish(match, outcome)
            return
        # Yeni bir sıra başladıysa (yeni kişi hamle yapacak) süre baştan başlar; aynı anda seçilen
        # oyunlarda (TKM) biri seçince diğerinin süresi uzamaz.
        after = set(match.engine.to_move(match.state))
        # `turn_no`: sıra aynı kişide kalsa da yeni tur başladığını söyleyen oyunlar için (tavlada
        # başlangıç zarını son atan ilk turu da oynayacaksa süresi baştan başlamalı)
        if after - before or not after & before or match.state.get("turn_no") != turn_before:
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

    async def _replace_with_bot(self, match: Match, seat: int) -> None:
        """Çok kişilik maçta oyuncu gitti: koltuğuna bot oturur, maç diğerleri için sürer. Giden yenilmiş yazılır."""
        player = match.players[seat]
        user_id = player["id"]
        match.players[seat] = dict(BOT_PLAYER, id=-(10 + seat), level=match.state.get("bot_level", "normal"),
                                   display_name=f"{BOT_PLAYER['display_name']} ({player['display_name']})")
        if self.user_match.get(user_id) == match.match_id:
            del self.user_match[user_id]
        match.voice.discard(user_id)
        try:
            async with SessionLocal() as db:
                await game_service.record_match(db, match.match_id, match.engine.name,
                                                [player, dict(BOT_PLAYER, id=-99)], 1, "forfeit")
        except Exception:
            logger.exception("could not record leaver %s", match.match_id)
        await self._send(user_id, events.PLAY_IDLE, {})
        if not match.humans():
            # Masada insan kalmadı: maç kapanır (botlar kendi kendine oynamasın)
            match.status = "finished"
            match.version += 1
            match.deadline = None
            self._spawn(self._forget(match.match_id))

    async def leave(self, user_id: int) -> None:
        """Oyuncu maçı bıraktı: hükmen kaybeder (iki kişilikte rakip kazanır; çok kişilikte yerine bot geçer)."""
        await self.cancel(user_id)
        match = self.matches.get(self.user_match.get(user_id, ""))
        if match is None or match.status != "playing":
            return
        seat = match.seat_of(user_id)
        if len(match.players) > 2:
            await self._replace_with_bot(match, seat)
            if match.status == "playing":
                match.version += 1          # eski zamanlayıcı/bot görevi geçersiz: yenileri kurulur
                self._arm(match)
                await self._publish(match)
                self._schedule_bots(match)
            return
        winner = 1 - seat if len(match.players) == 2 else None
        await self._finish(match, Outcome(True, winner, "forfeit"))

    async def resume(self, user_id: int) -> None:
        """Uygulamaya dönen kişiye: maçtaysa maçın son hali, sıradaysa "arıyor", değilse boş."""
        match = self.matches.get(self.user_match.get(user_id, ""))
        if match is not None:
            await self._send(user_id, events.PLAY_STATE, match.payload(match.seat_of(user_id)))
            return
        game = self.queued_game(user_id)
        if game is not None:
            await self._send(user_id, events.PLAY_QUEUED, {"game": game})
        else:
            await self._send(user_id, events.PLAY_IDLE, {})

    # ── Maç içi sesli sohbet ─────────────────────────────────────────────────
    # Maçtaki insan oyuncular birbiriyle konuşabilir (bota karşı yok).
    # GRUP KİPİ (dört kişilik masa + Agora/LiveKit gibi sunucu üzerinden giden ses): mikrofona dokunan
    # hemen kanala girer, sonra gelenler de aynı kanala katılır (oda gibi). Mesh (tarayıcıdan tarayıcıya)
    # yalnızca iki kişiyi bağlayabildiği için masada üç-dört insan varken mesh'te sesli sohbet açılmaz.
    # İKİ KİŞİLİK akış:
    #   oyuncu mikrofona dokunur → `play:voice_join` → sunucu onu "katıldı" listesine yazar
    #   tek kişi katıldıysa: karşı tarafa davet (ready=false) gider, onun ekranında mikrofon tuşu parlar
    #   ikisi de katılınca: ikisine de ready=true + kendi bağlantı bilgisi gider, tarayıcılar bağlanır
    # Ses sağlayıcısı odalardakiyle aynı (.env VOICE_PROVIDER). Mesh'te tarayıcıların birbirine
    # gönderdiği bağlantı mesajlarını (`play:voice_signal`) sunucu yalnızca maçın iki oyuncusu arasında taşır.
    def _voice_match(self, user_id: int) -> Match | None:
        match = self.matches.get(self.user_match.get(user_id, ""))
        if match is None:
            # Maç bitmiş olabilir (bitince oyuncu maçtan düşer); bitmiş maçta da sohbet sürebilir
            match = next((m for m in self.matches.values() if user_id in m.voice), None)
        return match

    @staticmethod
    def _group_voice(match: Match) -> bool:
        """Grup kipi: masa ikiden fazla kişilik ve ses sağlayıcısı çok kişiyi taşıyabiliyor."""
        return len(match.players) > 2 and voice_provider.name != "mesh"

    async def _voice_state(self, match: Match) -> None:
        humans = match.humans()
        group = self._group_voice(match)
        # Grupta katılan hemen bağlanır; ikili sohbette ikisi de katılınca
        ready = bool(match.voice) if group else len(match.voice) == 2
        initiator = humans[0]
        for user_id in humans:
            payload = {"match_id": match.match_id, "joined": sorted(match.voice), "ready": ready,
                       "initiator": user_id == initiator, "group": group}
            if user_id in match.voice:
                name = next(p["display_name"] for p in match.players if p.get("id") == user_id)
                payload["info"] = (await voice_provider.match_join_info(match.match_id, user_id, name)).model_dump(mode="json")
            await self._send(user_id, events.PLAY_VOICE, payload)

    async def voice_join(self, user_id: int) -> None:
        match = self._voice_match(user_id)
        if match is None or match.status != "playing":
            raise PlayError("no_match", "Süren bir maçın yok.")
        humans = match.humans()
        if len(humans) < 2:
            raise PlayError("voice_bot", "Sesli sohbet için masada en az iki gerçek oyuncu olmalı.")
        if len(humans) > 2 and not self._group_voice(match):
            raise PlayError("voice_group", "Bu sunucuda sesli sohbet yalnızca iki kişi arasında açılabiliyor.")
        match.voice.add(user_id)
        await self._voice_state(match)

    async def voice_leave(self, user_id: int) -> None:
        match = self._voice_match(user_id)
        if match is None or user_id not in match.voice:
            return
        match.voice.discard(user_id)
        await self._voice_state(match)

    async def voice_signal(self, user_id: int, signal: events.PlaySignalIn) -> None:
        match = self._voice_match(user_id)
        if match is None or user_id not in match.voice or len(match.voice) < 2:
            return
        other = next(uid for uid in match.voice if uid != user_id)
        await self._send(other, events.PLAY_VOICE_SIGNAL, {
            "match_id": match.match_id, "from": user_id,
            "description": signal.description.model_dump() if signal.description else None,
            "candidate": signal.candidate.model_dump() if signal.candidate else None,
        })

    # ── Maç içi mesaj ────────────────────────────────────────────────────────
    # İki insan oyuncu kısa mesaj yazışabilir (bota yazılmaz). Maç bitince de sonuç ekranında birkaç
    # dakika yazışabilirler ("iyi oyundu"). Birbirini engelleyenler yazışamaz. Mesajlar yalnızca bellekte,
    # maçla birlikte silinir (kalıcı sohbet için özel mesajlar var).
    async def chat(self, user_id: int, text) -> None:
        match = self._voice_match(user_id)
        if match is None:
            raise PlayError("no_match", "Süren bir maçın yok.")
        humans = match.humans()
        if len(humans) < 2:
            raise PlayError("chat_bot", "Bota mesaj gönderilemez.")
        text = text.strip() if isinstance(text, str) else ""
        if not text or len(text) > CHAT_MAX_LENGTH:
            raise PlayError("invalid_text", f"Mesaj 1-{CHAT_MAX_LENGTH} karakter olmalı.")
        if user_id not in humans:
            raise PlayError("no_match", "Süren bir maçın yok.")
        # Engelleşenler birbirinin mesajını görmez (iki kişilikte hiç yazışamazlar)
        async with SessionLocal() as db:
            blocked = {uid for uid in humans
                       if uid != user_id and await user_service.is_blocked_between(db, user_id, uid)}
        receivers = [uid for uid in humans if uid not in blocked]
        if len(receivers) < 2:
            raise PlayError("blocked", "Bu oyuncuyla mesajlaşamazsın.")
        message = {"from": user_id, "text": text, "at": utcnow().isoformat()}
        if not blocked:
            match.chat = [*match.chat, message][-CHAT_KEEP:]
        for uid in receivers:
            await self._send(uid, events.PLAY_CHAT, {"match_id": match.match_id, "message": message})

    async def aim(self, user_id: int, aim: events.PlayAimIn) -> None:
        """Sırası olanın nişanını masadaki diğer gerçek oyunculara iletir (kaydedilmez, kuralı etkilemez)."""
        match = self.matches.get(self.user_match.get(user_id, ""))
        if match is None or match.status != "playing" or not match.engine.shares_aim:
            return
        seat = match.seat_of(user_id)
        if seat is None or seat not in match.engine.to_move(match.state):
            return
        for uid in match.humans():
            if uid != user_id:
                await self._send(uid, events.PLAY_AIM, {"match_id": match.match_id, "seat": seat, **aim.model_dump()})

    def on_disconnect(self, user_id: int) -> None:
        """Kişinin son bağlantısı koptu: sıradan çıkar (maç sürer; oynamazsa süre kuralı işler)."""
        if not user_hub.is_connected(user_id):
            self._remove_from_queue(user_id)
            match = self._voice_match(user_id)
            if match is not None and user_id in match.voice:
                self._spawn(self.voice_leave(user_id))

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
            await play.queue(user_id, str(payload.get("game", "")), str(payload.get("mode", "human")),
                             payload.get("options"), payload.get("setup"))
        elif event == events.PLAY_CANCEL:
            await play.cancel(user_id)
        elif event == events.PLAY_MOVE:
            await play.move(user_id, payload.get("move"))
        elif event == events.PLAY_LEAVE:
            await play.leave(user_id)
        elif event == events.PLAY_RESUME:
            await play.resume(user_id)
        elif event == events.PLAY_VOICE_JOIN:
            await play.voice_join(user_id)
        elif event == events.PLAY_VOICE_LEAVE:
            await play.voice_leave(user_id)
        elif event == events.PLAY_CHAT:
            await play.chat(user_id, payload.get("text"))
    except PlayError as error:
        await user_hub.publish(user_id, events.PLAY_ERROR, {"code": error.code, "detail": error.detail})

"""
Çiz Tahmin Et: sesli odadaki herkesin katılabildiği çok kişilik oyun.

AKIŞ:
  1. Biri oyunu açar (`draw:open`) → bekleme salonu; odadakiler katılır (`draw:join`).
  2. Açan kişi en az 2 oyuncuyla başlatır (`draw:start`). Sırayla her oyuncu bir kez (2-3 kişide iki kez) çizer.
  3. Çizen, sunucunun verdiği üç kelimeden birini seçer (`draw:pick`, CHOOSE_SECONDS; seçmezse ilki).
  4. DRAW_SECONDS boyunca çizer (`draw:stroke` parça parça, `draw:undo`, `draw:clear`); diğerleri tahmin eder
     (`draw:guess`). Sürenin yarısında ve dörtte üçünde birer harf ipucu açılır.
  5. Herkes bilince ya da süre dolunca kelime açıklanır (REVEAL_SECONDS), sıra sonrakine geçer.
  6. Bütün turlar bitince puan tablosu FINISHED_SECONDS görünür, sonra oyun kapanır.

PUAN: Bilen = 50 + kalan süreye göre en fazla 50 (+20 ilk bilene). Çizen = bilen her kişi için 25.

SUNUCU OTORİTEDİR: Kelimeyi yalnızca çizen (ve bilenler) görür; diğerlerine yalnızca harf sayısı ve açılan
ipuçları gider. Doğru tahmin yazı olarak yayınlanmaz (kelime açığa çıkmasın), yalnızca "X bildi". Çizgiler
sunucudan geçer; yalnızca sırası olan çizebilir; nokta, renk ve kalınlık sınırlıdır.

DEMO KISAYOLU: Oyunlar sürecin belleğinde (oda başına bir oyun). Birden fazla sunucuda Redis'e taşınır.
"""
import asyncio
import secrets
import unicodedata
from dataclasses import dataclass, field
from datetime import datetime, timedelta

from app.core.database import utcnow
from app.core.errors import AppError, ConflictError, NotFoundError
from app.realtime import events
from app.realtime.draw_words import WORDS
from app.realtime.hub import room_hub

MIN_PLAYERS, MAX_PLAYERS = 2, 10
CHOOSE_SECONDS = 12
DRAW_SECONDS = 80
REVEAL_SECONDS = 5
FINISHED_SECONDS = 25
LOBBY_SECONDS = 180               # başlatılmayan salon kapanır
COLORS = ("#1b2329", "#ffffff", "#e23d4f", "#ff8a3d", "#ffd23f", "#3cc26a", "#21a7c4", "#2f63e0", "#8c6bff", "#8a5a3c")
SIZES = (4, 8, 14, 26)
MAX_CHUNK_POINTS = 64
MAX_TURN_POINTS = 20000
CANVAS = 1000                     # çizim alanı 1000 × 1000 birim; ekran kendine göre ölçekler

_FOLD = str.maketrans("çğıöşüâîû", "cgiosuaiu")


def normalize(text: str) -> str:
    """Tahmini karşılaştırmak için sadeleştirir: küçük harf (Türkçe İ/I doğru), Türkçe harfler düz, boşluksuz."""
    text = text.replace("İ", "i").replace("I", "ı").lower().translate(_FOLD)
    text = unicodedata.normalize("NFKD", text)
    return "".join(ch for ch in text if ch.isalnum())


def distance(a: str, b: str) -> int:
    """İki kelime arasındaki en az harf değişikliği (Levenshtein). "Çok yaklaştın" için."""
    if abs(len(a) - len(b)) > 1:
        return 2
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        cur = [i]
        for j, cb in enumerate(b, 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (ca != cb)))
        prev = cur
    return prev[-1]


@dataclass
class Game:
    host: dict
    players: list[dict]
    phase: str = "lobby"               # lobby | choosing | drawing | reveal | finished
    scores: dict[int, int] = field(default_factory=dict)
    order: list[int] = field(default_factory=list)      # çizim sırası (kullanıcı id'leri, tekrarlı)
    turn: int = -1
    drawer_id: int | None = None
    choices: list[str] = field(default_factory=list)
    word: str | None = None
    revealed: set[int] = field(default_factory=set)     # açılmış ipucu harflerinin yeri
    guessed: list[int] = field(default_factory=list)
    gained: dict[int, int] = field(default_factory=dict)  # bu turda kazanılan puan
    strokes: list[dict] = field(default_factory=list)
    points: int = 0
    deadline: datetime | None = None
    started_at: datetime | None = None
    last_word: str | None = None
    hints_given: int = 0
    task: asyncio.Task | None = None

    def ids(self) -> list[int]:
        return [p["id"] for p in self.players]

    def hint(self) -> list[str]:
        """Tahmin edenlerin gördüğü kelime: açılmamış harf "_", boşluk " "."""
        if not self.word:
            return []
        return [ch if ch == " " or i in self.revealed else "_" for i, ch in enumerate(self.word.replace("i", "İ").upper())]

    def out(self) -> dict:
        return {
            "phase": self.phase, "host": self.host, "players": self.players,
            "scores": {str(k): v for k, v in self.scores.items()}, "drawer_id": self.drawer_id,
            "round": self.turn + 1, "rounds": len(self.order), "hint": self.hint() if self.phase == "drawing" else [],
            "guessed": self.guessed, "gained": {str(k): v for k, v in self.gained.items()},
            "deadline": self.deadline.isoformat() if self.deadline else None,
            "word": self.last_word if self.phase in ("reveal", "finished") else None,
            "seconds": {"choose": CHOOSE_SECONDS, "draw": DRAW_SECONDS},
        }


class DrawGames:
    def __init__(self) -> None:
        self._games: dict[int, Game] = {}
        # Testlerde süreler kısaltılabilsin diye örnek değişkenleri
        self.choose_seconds = CHOOSE_SECONDS
        self.draw_seconds = DRAW_SECONDS
        self.reveal_seconds = REVEAL_SECONDS
        self.finished_seconds = FINISHED_SECONDS
        self.lobby_seconds = LOBBY_SECONDS

    def get(self, room_id: int) -> Game | None:
        return self._games.get(room_id)

    def _need(self, room_id: int) -> Game:
        game = self._games.get(room_id)
        if game is None:
            raise NotFoundError("Odada açık Çiz Tahmin Et oyunu yok.")
        return game

    async def _publish(self, room_id: int, game: Game | None) -> None:
        await room_hub.publish(room_id, events.DRAW_UPDATED, {"game": game.out() if game else None})

    def _arm(self, room_id: int, game: Game, seconds: float) -> None:
        """Yeni süre: eski zamanlayıcı iptal, yenisi `_tick`."""
        game.deadline = utcnow() + timedelta(seconds=seconds)
        if game.task and game.task is not asyncio.current_task():
            game.task.cancel()
        game.task = asyncio.create_task(self._tick(room_id, game, seconds))

    async def _tick(self, room_id: int, game: Game, seconds: float) -> None:
        """Süre dolunca aşamayı ilerletir. Çizim sırasında arada ipucu harfleri açar."""
        try:
            if game.phase == "drawing":
                for share in (0.5, 0.75):
                    wait = seconds * share - (seconds - (game.deadline - utcnow()).total_seconds())
                    if wait > 0:
                        await asyncio.sleep(wait)
                    await self._give_hint(room_id, game)
                remaining = (game.deadline - utcnow()).total_seconds()
                if remaining > 0:
                    await asyncio.sleep(remaining)
            else:
                await asyncio.sleep(seconds)
        except asyncio.CancelledError:
            return
        if self._games.get(room_id) is not game:
            return
        if game.phase == "lobby" or game.phase == "finished":
            await self._close(room_id)
        elif game.phase == "choosing":
            await self._begin_drawing(room_id, game, game.choices[0])
        elif game.phase == "drawing":
            await self._end_turn(room_id, game)
        elif game.phase == "reveal":
            await self._next_turn(room_id, game)

    async def _give_hint(self, room_id: int, game: Game) -> None:
        if game.phase != "drawing" or not game.word:
            return
        hidden = [i for i, ch in enumerate(game.word) if ch != " " and i not in game.revealed]
        if len(hidden) < 3:
            return                                         # kısa kelimede harf açılınca kelime kendini söyler
        game.revealed.add(secrets.choice(hidden))
        await self._publish(room_id, game)

    async def _close(self, room_id: int) -> None:
        game = self._games.pop(room_id, None)
        if game and game.task and game.task is not asyncio.current_task():
            game.task.cancel()
        await self._publish(room_id, None)

    # ── Salon ────────────────────────────────────────────────────────────────
    async def open(self, room_id: int, user: dict) -> None:
        game = self._games.get(room_id)
        if game and game.phase != "finished":
            raise ConflictError("Odada zaten bir oyun var; ona katıl.", code="draw_exists")
        if game:
            await self._close(room_id)
        game = Game(host=user, players=[user], scores={user["id"]: 0})
        self._games[room_id] = game
        self._arm(room_id, game, self.lobby_seconds)
        await self._publish(room_id, game)

    async def join(self, room_id: int, user: dict) -> None:
        game = self._need(room_id)
        if user["id"] in game.ids():
            return
        if game.phase != "lobby":
            raise ConflictError("Oyun başladı; bir sonrakine katılabilirsin.", code="draw_running")
        if len(game.players) >= MAX_PLAYERS:
            raise ConflictError(f"Masa dolu (en fazla {MAX_PLAYERS} kişi).", code="draw_full")
        game.players.append(user)
        game.scores[user["id"]] = 0
        await self._publish(room_id, game)

    async def leave(self, room_id: int, user_id: int) -> None:
        """Oyuncu ayrıldı ya da odadan çıktı. Açan kişi salonda ayrılırsa salon kapanır."""
        game = self._games.get(room_id)
        if game is None or user_id not in game.ids():
            return
        game.players = [p for p in game.players if p["id"] != user_id]
        if game.phase == "lobby":
            if user_id == game.host["id"] or not game.players:
                await self._close(room_id)
            else:
                await self._publish(room_id, game)
            return
        if game.phase == "finished":
            return
        if len(game.players) < MIN_PLAYERS:
            await self._finish(room_id, game)
            return
        game.order = [uid for k, uid in enumerate(game.order) if k <= game.turn or uid != user_id]
        if game.drawer_id == user_id and game.phase in ("choosing", "drawing"):
            await self._end_turn(room_id, game)
        else:
            await self._publish(room_id, game)
            await self._check_all_guessed(room_id, game)

    async def start(self, room_id: int, user_id: int) -> None:
        game = self._need(room_id)
        if game.phase != "lobby":
            raise ConflictError("Oyun zaten başladı.", code="draw_running")
        if user_id != game.host["id"]:
            raise AppError("Oyunu yalnızca açan kişi başlatabilir.", code="not_host")
        if len(game.players) < MIN_PLAYERS:
            raise AppError(f"En az {MIN_PLAYERS} oyuncu gerekli.", code="draw_too_few")
        laps = 2 if len(game.players) <= 3 else 1
        game.order = [p["id"] for p in game.players] * laps
        await self._next_turn(room_id, game)

    # ── Turlar ───────────────────────────────────────────────────────────────
    async def _next_turn(self, room_id: int, game: Game) -> None:
        game.turn += 1
        if game.turn >= len(game.order):
            await self._finish(room_id, game)
            return
        game.phase = "choosing"
        game.drawer_id = game.order[game.turn]
        game.word = None
        game.revealed = set()
        game.guessed = []
        game.gained = {}
        game.strokes = []
        game.points = 0
        game.choices = secrets.SystemRandom().sample(WORDS, 3)
        self._arm(room_id, game, self.choose_seconds)
        await room_hub.publish(room_id, events.DRAW_CLEAR, {})
        await self._publish(room_id, game)
        await room_hub.send_to_user(room_id, game.drawer_id, events.DRAW_CHOICES, {"words": game.choices})

    async def pick(self, room_id: int, user_id: int, index) -> None:
        game = self._need(room_id)
        if game.phase != "choosing" or user_id != game.drawer_id:
            raise AppError("Şu an kelime seçme sırası sende değil.", code="not_drawer")
        if not isinstance(index, int) or isinstance(index, bool) or not 0 <= index < len(game.choices):
            raise AppError("Geçersiz seçim.", code="invalid_pick")
        await self._begin_drawing(room_id, game, game.choices[index])

    async def _begin_drawing(self, room_id: int, game: Game, word: str) -> None:
        game.phase = "drawing"
        game.word = word
        game.started_at = utcnow()
        self._arm(room_id, game, self.draw_seconds)
        await self._publish(room_id, game)
        await room_hub.send_to_user(room_id, game.drawer_id, events.DRAW_WORD, {"word": word})

    async def _end_turn(self, room_id: int, game: Game) -> None:
        game.phase = "reveal"
        game.last_word = game.word or (game.choices[0] if game.choices else None)
        game.word = None
        self._arm(room_id, game, self.reveal_seconds)
        await self._publish(room_id, game)

    async def _finish(self, room_id: int, game: Game) -> None:
        game.phase = "finished"
        game.drawer_id = None
        game.word = None
        self._arm(room_id, game, self.finished_seconds)
        await self._publish(room_id, game)

    async def _check_all_guessed(self, room_id: int, game: Game) -> None:
        guessers = [uid for uid in game.ids() if uid != game.drawer_id]
        if game.phase == "drawing" and guessers and all(uid in game.guessed for uid in guessers):
            await self._end_turn(room_id, game)

    # ── Çizim ───────────────────────────────────────────────────────────────
    def _drawer_game(self, room_id: int, user_id: int) -> Game:
        game = self._need(room_id)
        if game.phase != "drawing" or user_id != game.drawer_id:
            raise AppError("Şu an çizme sırası sende değil.", code="not_drawer")
        return game

    async def stroke(self, room_id: int, user_id: int, payload: dict) -> None:
        game = self._drawer_game(room_id, user_id)
        stroke_id = str(payload.get("id", ""))[:16]
        color = payload.get("color")
        size = payload.get("size")
        raw = payload.get("points")
        if not stroke_id or color not in COLORS or size not in SIZES or not isinstance(raw, list):
            raise AppError("Geçersiz çizgi.", code="invalid_stroke")
        if not 0 < len(raw) <= MAX_CHUNK_POINTS:
            raise AppError("Geçersiz çizgi.", code="invalid_stroke")
        points = []
        for point in raw:
            if not isinstance(point, list) or len(point) != 2:
                raise AppError("Geçersiz çizgi.", code="invalid_stroke")
            x, y = point
            if not all(isinstance(v, int) and not isinstance(v, bool) and 0 <= v <= CANVAS for v in (x, y)):
                raise AppError("Geçersiz çizgi.", code="invalid_stroke")
            points.append([x, y])
        if game.points + len(points) > MAX_TURN_POINTS:
            raise AppError("Çizim çok uzun; biraz sadeleştir.", code="too_many_points")
        game.points += len(points)
        current = game.strokes[-1] if game.strokes and game.strokes[-1]["id"] == stroke_id else None
        if current is None:
            current = {"id": stroke_id, "color": color, "size": size, "points": []}
            game.strokes.append(current)
        current["points"].extend(points)
        await room_hub.publish(room_id, events.DRAW_STROKE,
                               {"id": stroke_id, "color": color, "size": size, "points": points})

    async def undo(self, room_id: int, user_id: int) -> None:
        game = self._drawer_game(room_id, user_id)
        if game.strokes:
            removed = game.strokes.pop()
            await room_hub.publish(room_id, events.DRAW_UNDO, {"id": removed["id"]})

    async def clear(self, room_id: int, user_id: int) -> None:
        game = self._drawer_game(room_id, user_id)
        game.strokes = []
        await room_hub.publish(room_id, events.DRAW_CLEAR, {})

    async def sync(self, room_id: int, user_id: int) -> None:
        """Paneli yeni açan (ya da kopup dönen) kişiye durum + o ana kadarki çizim; çizene kelimesi."""
        game = self._games.get(room_id)
        await room_hub.send_to_user(room_id, user_id, events.DRAW_UPDATED, {"game": game.out() if game else None})
        if game is None:
            return
        await room_hub.send_to_user(room_id, user_id, events.DRAW_CANVAS, {"strokes": game.strokes})
        if user_id == game.drawer_id and game.phase == "choosing":
            await room_hub.send_to_user(room_id, user_id, events.DRAW_CHOICES, {"words": game.choices})
        if game.word and (user_id == game.drawer_id or user_id in game.guessed):
            await room_hub.send_to_user(room_id, user_id, events.DRAW_WORD, {"word": game.word})

    # ── Tahmin ──────────────────────────────────────────────────────────────
    async def guess(self, room_id: int, user: dict, text: str) -> None:
        game = self._need(room_id)
        user_id = user["id"]
        text = str(text).strip()[:40]
        if not text:
            return
        if game.phase != "drawing" or user_id == game.drawer_id or user_id not in game.ids() or user_id in game.guessed:
            # Oyuncu değil, çizen ya da zaten bilen: tahmin sayılmaz, yazı kelimeyi ele vermesin diye yayınlanmaz
            raise AppError("Şu an tahmin edemezsin.", code="cannot_guess")
        target = normalize(game.word)
        said = normalize(text)
        if said == target:
            remaining = max(0.0, (game.deadline - utcnow()).total_seconds())
            points = 50 + round(50 * remaining / self.draw_seconds) + (20 if not game.guessed else 0)
            game.guessed.append(user_id)
            game.scores[user_id] = game.scores.get(user_id, 0) + points
            game.gained[user_id] = points
            game.scores[game.drawer_id] = game.scores.get(game.drawer_id, 0) + 25
            game.gained[game.drawer_id] = game.gained.get(game.drawer_id, 0) + 25
            await room_hub.publish(room_id, events.DRAW_GUESS, {"user": user, "correct": True, "points": points})
            await room_hub.send_to_user(room_id, user_id, events.DRAW_WORD, {"word": game.word})
            await self._publish(room_id, game)
            await self._check_all_guessed(room_id, game)
            return
        if len(target) >= 4 and distance(said, target) == 1:
            await room_hub.send_to_user(room_id, user_id, events.DRAW_CLOSE, {"text": text})
        await room_hub.publish(room_id, events.DRAW_GUESS, {"user": user, "text": text, "correct": False})

    def drop_room(self, room_id: int) -> None:
        game = self._games.pop(room_id, None)
        if game and game.task:
            game.task.cancel()


# Uygulamanın kullandığı tek oyun yöneticisi.
draw_games = DrawGames()

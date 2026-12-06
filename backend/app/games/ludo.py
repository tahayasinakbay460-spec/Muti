"""
Ludo (2 ya da 4 kişi). Zarı SUNUCU atar; istemci yalnızca "at" ve "şu taşı oynat" der.

TAHTA: Ortak yol 52 kare. Her rengin çıkış karesi yolda 13 kare arayla: renk c'nin çıkışı = c * 13.
Renkler saat yönünde: 0 yeşil (sol alt), 1 sarı (sol üst), 2 mavi (sağ üst), 3 kırmızı (sağ alt).
İki kişilik masada karşılıklı iki renk oynar (yeşil ve mavi).

TAŞIN YERİ (kendi rengine göre "kaç adım yürüdü"):
  -1        evde (başlangıç köşesi)
  0 … 50    ortak yolda; 0 = kendi çıkış karesi. Yoldaki gerçek kare = (renk * 13 + adım) % 52
  51 … 55   kendi renginin ev yolu (başkası giremez)
  56        bitti (ortadaki üçgen)

KURALLAR:
  - Evdeki taş yalnızca 6 ile çıkar (çıkış karesine).
  - 6 atan bir kez daha atar. Üst üste üçüncü 6 yanar: o zarla oynanmaz, sıra geçer.
  - Rakip taşın durduğu kareye tam gelen onu yer: yenen taş evine döner, yiyen bir kez daha atar.
  - Güvenli kareler (her rengin çıkış karesi + çıkıştan 8 ileri yıldızlı kare) üzerinde yeme olmaz.
  - Bitişe tam sayıyla girilir (56'yı aşan zarla o taş oynanmaz). Taşı bitiren bir kez daha atar.
  - Dört taşını ilk bitiren kazanır (tek kazanan).
  - Oynanabilecek taş yoksa sıra kendiliğinden geçer; oynanabilecek bütün seçenekler aynı sonuca
    çıkıyorsa (ör. evdeki dört taştan biri) ya da tek seçenek varsa sunucu kendisi oynar.
"""
import random

from app.games.base import CONTINUE, SECURE_RNG, GameEngine, InvalidMove, Outcome

TRACK = 52
LAST_TRACK = 50
HOME_LANE = 55
FINISH = 56
PIECES = 4
SAFE_OFFSETS = (0, 8)               # her rengin çıkışına göre güvenli kareler
SAFE_SQUARES = frozenset((c * 13 + o) % TRACK for c in range(4) for o in SAFE_OFFSETS)
MAX_IDLE_TURNS = 3
COLORS_BY_SEATS = {2: [0, 2], 3: [0, 1, 2], 4: [0, 1, 2, 3]}


def square_of(color: int, step: int) -> int | None:
    """Ortak yoldaki gerçek kare (evdeyse ya da ev yolundaysa None)."""
    if 0 <= step <= LAST_TRACK:
        return (color * 13 + step) % TRACK
    return None


def target_of(step: int, die: int) -> int | None:
    """Taşın bu zarla gideceği yer; gidemiyorsa None."""
    if step == FINISH:
        return None
    if step < 0:
        return 0 if die == 6 else None
    target = step + die
    return target if target <= FINISH else None


class Ludo(GameEngine):
    name = "ludo"
    title = "Ludo"
    players = 4
    move_seconds = 15
    options = {"duo": False}           # True: iki kişilik masa (karşılıklı iki renk)

    def seats(self, options: dict) -> int:
        return 2 if options.get("duo") else 4

    def new_state(self, rng: random.Random) -> dict:
        return {
            "colors": [0, 1, 2, 3], "pieces": [[-1] * PIECES for _ in range(4)],
            "turn": 0, "phase": "roll", "dice": None, "sixes": 0, "turn_no": 0,
            "idle": [0] * 4, "away": [], "bot_level": "normal",
            "last": None, "event_no": 0, "events": [], "result": None,
        }

    def setup(self, state: dict, seats: int) -> None:
        state["colors"] = list(COLORS_BY_SEATS.get(seats, [0, 1, 2, 3]))
        state["pieces"] = [[-1] * PIECES for _ in range(seats)]
        state["idle"] = [0] * seats

    def to_move(self, state: dict) -> list[int]:
        return [] if state["result"] else [state["turn"]]

    # ── Yardımcılar ──────────────────────────────────────────────────────
    @staticmethod
    def _seats(state: dict) -> int:
        return len(state["pieces"])

    def _event(self, state: dict, seat: int, kind: str, **extra) -> None:
        state["event_no"] = state.get("event_no", 0) + 1
        state["events"] = [*state["events"], {"no": state["event_no"], "seat": seat, "kind": kind, **extra}][-12:]

    def legal(self, state: dict, seat: int, die: int) -> list[int]:
        """Bu zarla oynanabilecek taşların numaraları."""
        return [i for i, step in enumerate(state["pieces"][seat]) if target_of(step, die) is not None]

    def _victims(self, state: dict, seat: int, step: int) -> list[list[int]]:
        """`seat`'in taşı `step`'e gelirse yenecek rakip taşlar: [[koltuk, taş], ...]."""
        square = square_of(state["colors"][seat], step)
        if square is None or square in SAFE_SQUARES:
            return []
        out = []
        for other, pieces in enumerate(state["pieces"]):
            if other == seat:
                continue
            color = state["colors"][other]
            out.extend([other, i] for i, s in enumerate(pieces) if square_of(color, s) == square)
        return out

    def _next_turn(self, state: dict) -> None:
        state["turn"] = (state["turn"] + 1) % self._seats(state)
        state["sixes"] = 0
        state["phase"] = "roll"
        state["dice"] = None
        state["turn_no"] += 1

    def _again(self, state: dict) -> None:
        """Aynı oyuncu bir kez daha atar."""
        state["phase"] = "roll"
        state["dice"] = None
        state["turn_no"] += 1

    def _distinct(self, state: dict, seat: int, options: list[int]) -> list[int]:
        """Aynı yerden çıkan seçenekler aynı sonucu verir (evdeki dört taş): her yerden bir temsilci."""
        seen, out = set(), []
        for i in options:
            step = state["pieces"][seat][i]
            if step not in seen:
                seen.add(step)
                out.append(i)
        return out

    # ── Hamle ────────────────────────────────────────────────────────────
    def apply(self, state: dict, seat: int, move, rng: random.Random | None = None) -> Outcome:
        rng = rng or SECURE_RNG
        if state["result"]:
            raise InvalidMove("finished", "Oyun bitti.")
        if seat != state["turn"]:
            raise InvalidMove("not_your_turn", "Sıra sende değil.")
        if move == "roll":
            if state["phase"] != "roll":
                raise InvalidMove("must_move", "Önce taşını oynat.")
            outcome = self._roll(state, seat, rng)
        else:
            if state["phase"] != "move":
                raise InvalidMove("must_roll", "Önce zar at.")
            piece = move.get("piece") if isinstance(move, dict) else None
            if not isinstance(piece, int) or isinstance(piece, bool) or piece not in self.legal(state, seat, state["dice"]):
                raise InvalidMove("illegal_move", "Bu taş bu zarla oynanamaz.")
            outcome = self._move(state, seat, piece)
        state["idle"][seat] = 0
        return outcome

    def _roll(self, state: dict, seat: int, rng: random.Random) -> Outcome:
        die = rng.randint(1, 6)
        state["dice"] = die
        state["roll_no"] = state.get("roll_no", 0) + 1
        self._event(state, seat, "roll", die=die)
        if die == 6:
            state["sixes"] += 1
            if state["sixes"] >= 3:
                # Üçüncü 6 yanar: oynanmaz, sıra geçer
                self._event(state, seat, "three_sixes")
                state["last"] = {"seat": seat, "die": die, "piece": None, "burned": True}
                self._next_turn(state)
                return CONTINUE
        options = self._distinct(state, seat, self.legal(state, seat, die))
        if not options:
            state["last"] = {"seat": seat, "die": die, "piece": None, "no_move": True}
            self._event(state, seat, "pass", die=die)
            if die == 6:
                self._again(state)
            else:
                self._next_turn(state)
            return CONTINUE
        if len(options) == 1:
            # Tek seçenek: beklemeden oynanır (dokunmaya gerek yok)
            return self._move(state, seat, options[0], auto=True)
        state["phase"] = "move"
        state["last"] = {"seat": seat, "die": die, "piece": None, "pending": True}
        state["turn_no"] += 1
        return CONTINUE

    def _move(self, state: dict, seat: int, piece: int, auto: bool = False) -> Outcome:
        die = state["dice"]
        start = state["pieces"][seat][piece]
        target = target_of(start, die)
        victims = self._victims(state, seat, target)
        for other, i in victims:
            state["pieces"][other][i] = -1
        state["pieces"][seat][piece] = target
        state["last"] = {"seat": seat, "die": die, "piece": piece, "from": start, "to": target,
                         "captured": victims, "forced": auto}
        self._event(state, seat, "move", piece=piece, frm=start, to=target)
        if victims:
            self._event(state, seat, "capture", victims=victims)
        if target == FINISH:
            self._event(state, seat, "home", piece=piece)
        if all(step == FINISH for step in state["pieces"][seat]):
            state["result"] = {"winner": seat, "finished": [sum(s == FINISH for s in p) for p in state["pieces"]]}
            state["phase"] = "over"
            return Outcome(True, seat, "win")
        if die == 6 or victims or target == FINISH:
            self._again(state)
        else:
            self._next_turn(state)
        return CONTINUE

    # ── Süre ─────────────────────────────────────────────────────────────
    def on_timeout(self, state: dict) -> Outcome:
        """Süre doldu: tur oyuncunun yerine oynanır (zar atılır, en iyi taş oynatılır). Üst üste
        MAX_IDLE_TURNS kez olursa oyuncu `away` olur; maç yöneticisi yerine bot oturtur."""
        seat = state["turn"]
        idle = state["idle"][seat] + 1
        outcome = self.apply(state, seat, self.bot_move(state, seat, SECURE_RNG, level="normal"), SECURE_RNG)
        if not outcome.finished and state["turn"] == seat and state["phase"] == "move":
            # Zar atıldı ve seçim gerekiyor: taşı da oyuncunun yerine oynat
            outcome = self.apply(state, seat, self.bot_move(state, seat, SECURE_RNG, level="normal"), SECURE_RNG)
        if state["last"]:
            state["last"]["auto"] = True
        if not outcome.finished:
            state["idle"][seat] = idle
            if idle >= MAX_IDLE_TURNS and seat not in state["away"]:
                state["away"] = [*state["away"], seat]
        return outcome

    def abandoned(self, state: dict) -> list[int]:
        return list(state.get("away", []))

    def bot_pace(self, state: dict) -> float:
        return 0.8 if state["phase"] == "roll" else 0.6

    # ── Görünüm ──────────────────────────────────────────────────────────
    def view(self, state: dict, seat: int | None) -> dict:
        out = {key: state[key] for key in ("colors", "pieces", "turn", "phase", "dice", "sixes", "turn_no",
                                           "away", "last", "events", "result")}
        out["roll_no"] = state.get("roll_no", 0)
        out["legal"] = (self.legal(state, state["turn"], state["dice"])
                        if state["phase"] == "move" and seat == state["turn"] else [])
        out["safe"] = sorted(SAFE_SQUARES)
        return out

    # ── Bot ──────────────────────────────────────────────────────────────
    # Kurala dayalı puanlama: her oynanabilir taş için "oynarsam ne olur" bakılır.
    #   yemek +60, bitirmek +45, ev yoluna girmek +30, evden çıkmak +35, güvenli kareye gitmek +15,
    #   tehlikedeki taşı kurtarmak +20, tehlikeye girmek -25, ilerleme küçük artı.
    # Tehlike: arkasındaki 1-6 kare içinde rakip taş var ve kare güvenli değil.
    # Kolay bot arada rastgele oynar, zor bot puanlara gürültü eklemez.
    BOT_LEVELS = {"easy": (0.35, 12.0), "normal": (0.0, 4.0), "hard": (0.0, 0.0)}

    def _danger(self, state: dict, seat: int, step: int) -> bool:
        square = square_of(state["colors"][seat], step)
        if square is None or square in SAFE_SQUARES:
            return False
        for other, pieces in enumerate(state["pieces"]):
            if other == seat:
                continue
            color = state["colors"][other]
            for s in pieces:
                their = square_of(color, s)
                if their is not None and 1 <= (square - their) % TRACK <= 6:
                    # Rakip ev yoluna sapacaksa bizi geçemez: sapma noktasını aşan mesafe yok sayılır
                    if s + (square - their) % TRACK <= LAST_TRACK:
                        return True
        return False

    def _score(self, state: dict, seat: int, piece: int) -> float:
        start = state["pieces"][seat][piece]
        target = target_of(start, state["dice"])
        score = target * 0.3
        if self._victims(state, seat, target):
            score += 60
        if target == FINISH:
            score += 45
        elif target > LAST_TRACK and start <= LAST_TRACK:
            score += 30
        if start < 0:
            score += 35
        square = square_of(state["colors"][seat], target)
        if square is not None and square in SAFE_SQUARES:
            score += 15
        if start >= 0 and self._danger(state, seat, start):
            score += 20
        if self._danger(state, seat, target):
            score -= 25
        return score

    def bot_move(self, state: dict, seat: int, rng: random.Random, level: str | None = None):
        if state["phase"] == "roll":
            return "roll"
        options = self._distinct(state, seat, self.legal(state, seat, state["dice"]))
        chance, noise = self.BOT_LEVELS.get(level or state.get("bot_level"), self.BOT_LEVELS["normal"])
        if rng.random() < chance:
            return {"piece": rng.choice(options)}
        best = max(options, key=lambda i: self._score(state, seat, i) + rng.uniform(0, noise))
        return {"piece": best}

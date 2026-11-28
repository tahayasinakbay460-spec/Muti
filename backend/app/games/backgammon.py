"""
Tavla (Türk tavlası, tek el; mars sayılır, katlama zarı yok).

TAHTA: 24 hane, indeks 0-23. `points[i]` > 0 ise o hanede birinci oyuncunun (sıra 0) pulları, < 0 ise
ikinci oyuncunun (sıra 1) pulları vardır; sayı = pul adedi. Herkesin 15 pulu var.
  - Sıra 0, 23 → 0 yönünde ilerler; evi 0-5. Sıra 1, 0 → 23 yönünde ilerler; evi 18-23.
  - `bar[s]`: kırılıp (vurulup) kenara alınan pullar; önce bunlar girer.
  - `off[s]`: toplanan pullar. 15'i toplayan kazanır; rakip hiç toplayamadıysa MARS (2 sayı).

AŞAMALAR (`phase`):
  - "opening": Kimin başlayacağı. İki oyuncu da birer zar atar (aynı anda); büyük atan başlar ve iki
    zarı yeniden atar (Türk tavlası usulü). Eşit gelirse ikisi de tekrar atar.
  - "roll": Sırası gelen zar atar (`"roll"`).
  - "move": Pullar tek tek oynanır (`{"from": 12 | "bar", "to": 7 | "off"}`). Aynı pulu iki zarla birden
    götürmek de tek hamle olarak gönderilebilir (ör. 6-5 ile 12 → 1); sunucu yolu kendisi bulur.
  - "confirm": Zarlar bitti; oyuncu "confirm" ile sırayı bırakır. O zamana kadar "undo" ile bu turdaki
    hamlelerini geri alabilir (gerçek tahtadaki gibi: el pulun üstünden kalkmadan karar değişebilir).
Çift gelirse dört hamle. Atılan zarla oynanacak hamle yoksa sıra kendiliğinden geçer.

ZORUNLU HAMLE KURALI (sunucu denetler): Oyuncu atılan zarlardan oynayabileceği kadar ÇOK zarı oynamak
zorundadır; yalnızca biri oynanabiliyorsa BÜYÜK olanı oynamalıdır. Bunu sağlamak için o zarlarla
yapılabilecek bütün hamle dizileri hesaplanır; oyuncunun hamlesi en uzun dizilerden birinin başlangıcı
olmak zorundadır (`legal_steps`).
"""
import random

from app.games.base import CONTINUE, GameEngine, InvalidMove, Outcome

CHECKERS = 15
# Süresi dolan oyuncunun hamlesi otomatik oynanır; üst üste bu kadar tur hiç oynamayan hükmen kaybeder
MAX_IDLE_TURNS = 3
START = {23: 2, 12: 5, 7: 3, 5: 5}           # sıra 0'ın başlangıcı; sıra 1 bunun aynası


def _sign(seat: int) -> int:
    return 1 if seat == 0 else -1


def _own(points: list[int], index: int, seat: int) -> int:
    value = points[index] * _sign(seat)
    return value if value > 0 else 0


def _rival(points: list[int], index: int, seat: int) -> int:
    value = -points[index] * _sign(seat)
    return value if value > 0 else 0


def _distance(index: int, seat: int) -> int:
    """Haneden toplama yerine uzaklık (1-24)."""
    return index + 1 if seat == 0 else 24 - index


def _entry(die: int, seat: int) -> int:
    return 24 - die if seat == 0 else die - 1


def _all_home(points: list[int], bar: list[int], seat: int) -> bool:
    if bar[seat]:
        return False
    return all(_own(points, i, seat) == 0 or _distance(i, seat) <= 6 for i in range(24))


def single_moves(points: list[int], bar: list[int], seat: int, die: int) -> list[tuple]:
    """Bu zarla yapılabilecek tek pul hamleleri: (nereden, nereye). 'bar' / 'off' özel değerler."""
    moves = []
    if bar[seat]:
        target = _entry(die, seat)
        if _rival(points, target, seat) < 2:
            moves.append(("bar", target))
        return moves
    can_bear_off = _all_home(points, bar, seat)
    step = -die if seat == 0 else die
    for index in range(24):
        if not _own(points, index, seat):
            continue
        target = index + step
        if 0 <= target <= 23:
            if _rival(points, target, seat) < 2:
                moves.append((index, target))
        elif can_bear_off:
            distance = _distance(index, seat)
            # Tam zar: toplar. Büyük zar: daha uzakta pul yoksa en uzaktakini toplar.
            further = any(_own(points, i, seat) and _distance(i, seat) > distance for i in range(24))
            if distance == die or (distance < die and not further):
                moves.append((index, "off"))
    return moves


def apply_single(points: list[int], bar: list[int], off: list[int], seat: int, move: tuple) -> bool:
    """Tek pul hamlesini uygular (listeleri değiştirir). Rakip pulu kırıldıysa True."""
    source, target = move
    sign = _sign(seat)
    if source == "bar":
        bar[seat] -= 1
    else:
        points[source] -= sign
    if target == "off":
        off[seat] += 1
        return False
    hit = _rival(points, target, seat) == 1
    if hit:
        points[target] = 0
        bar[1 - seat] += 1
    points[target] += sign
    return hit


def sequences(points, bar, off, seat, dice) -> list[list[tuple]]:
    """
    Zarlarla yapılabilecek bütün azami uzunluktaki hamle dizileri (aynı sonucu veren tekrarlar elenir).
    Dönen dizinin her elemanı (nereden, nereye, zar).
    """
    best: list[list[tuple]] = []
    best_len = 0
    seen: set = set()

    def walk(points, bar, off, dice, path):
        nonlocal best, best_len
        # Aynı ilk hamleyle aynı yere varan yollar bir kez gezilir (ilk hamle farklıysa ayrı sayılır:
        # oyuncuya gösterilen "yapabileceğin hamleler" listesi ilk hamlelerden çıkar)
        first = path[0][:2] if path else None
        key = (first, tuple(points), tuple(bar), tuple(off), tuple(sorted(dice)))
        if key in seen:
            return
        seen.add(key)
        extended = False
        for die in sorted(set(dice), reverse=True):
            for move in single_moves(points, bar, seat, die):
                p, b, o = list(points), list(bar), list(off)
                apply_single(p, b, o, seat, move)
                rest = list(dice)
                rest.remove(die)
                extended = True
                walk(p, b, o, rest, path + [(*move, die)])
        if not extended:
            if len(path) > best_len:
                best, best_len = [path], len(path)
            elif len(path) == best_len and path:
                best.append(path)

    walk(list(points), list(bar), list(off), list(dice), [])
    # Yalnızca bir zar oynanabiliyor ve zarlar farklıysa: büyük olan oynanmalı
    if best_len == 1 and len(dice) == 2 and dice[0] != dice[1]:
        big = max(dice)
        with_big = [s for s in best if s[0][2] == big]
        best = with_big or best
    return best


def legal_steps(state: dict) -> list[dict]:
    """Sırası gelen oyuncunun şu an yapabileceği tek hamleler (istemci bunları vurgular)."""
    if state["phase"] != "move":
        return []
    seat = state["turn"]
    steps = {}
    for seq in sequences(state["points"], state["bar"], state["off"], seat, state["dice"]):
        source, target, _die = seq[0]
        steps[(source, target)] = {"from": source, "to": target}
    return list(steps.values())


def can_move_at_all(points: list[int], bar: list[int], seat: int) -> bool:
    """
    Bu oyuncu HANGİ zar gelirse gelsin en az bir hamle yapabilir mi? Bir zar değeriyle tek hamle varsa o
    değeri içeren her atışta da hamle vardır; hiçbir değerle yoksa hiçbir atışta yoktur (ör. kırık pul
    var ve rakibin evindeki altı kapı da kapalı). Böyle durumda zar atmak boşunadır.
    """
    return any(single_moves(points, bar, seat, die) for die in range(1, 7))


def pip_count(points: list[int], bar: list[int], seat: int) -> int:
    """Bütün pulları toplamak için gereken toplam adım (az olan önde)."""
    return sum(_own(points, i, seat) * _distance(i, seat) for i in range(24)) + bar[seat] * 25


def _copy(state: dict) -> dict:
    """Hamle hesabı için durumun değişen kısmının kopyası (asıl durum bozulmasın)."""
    return {"points": list(state["points"]), "bar": list(state["bar"]), "off": list(state["off"]),
            "dice": list(state["dice"]), "turn": state["turn"], "phase": "move"}


def play_step(state: dict, seat: int, step: tuple) -> dict:
    """
    Tek zarlık hamleyi kurala bakarak uygular (state'i değiştirir). Kurala aykırıysa InvalidMove.
    Döner: {"from", "to", "die", "hit"} (bu turun hamle listesine yazılır).
    """
    allowed = [s for s in sequences(state["points"], state["bar"], state["off"], seat, state["dice"])
               if (s[0][0], s[0][1]) == step]
    if not allowed:
        raise InvalidMove("invalid_move", "Bu hamle oynanamaz.")
    # Aynı hamleyi birden çok zar karşılıyorsa (toplamada) en küçüğü kullanılır
    die = min(s[0][2] for s in allowed)
    hit = apply_single(state["points"], state["bar"], state["off"], seat, step)
    state["dice"].remove(die)
    return {"from": step[0], "to": step[1], "die": die, "hit": hit}


def reach(state: dict) -> dict[tuple, list[tuple]]:
    """
    Sırası gelen oyuncunun bir pulu TEK SÜRÜKLEMEDE nereye götürebileceği: {(nereden, nereye): yol}.
    Yol, sırayla oynanacak tek zarlık hamlelerdir (ör. 6-5 ile 12 → 6 → 1). Her adım o anki duruma göre
    yeniden denetlenir; böylece yol da zorunlu hamle kuralına uyar. Ara durakta rakip pulu kıran yol
    yerine kırmayanı seçilir (oyuncu yalnızca varacağı yeri seçti; yolda kırmayı istememiş olabilir).
    """
    if state["phase"] != "move":
        return {}
    seat = state["turn"]
    found: dict[tuple, tuple[int, list]] = {}

    def walk(current: dict, source, position, path: list, hits: int) -> None:
        for step in legal_steps(current):
            if step["from"] != position:
                continue
            nxt = _copy(current)
            done = play_step(nxt, seat, (step["from"], step["to"]))
            new_path = path + [(step["from"], step["to"])]
            key = (source, step["to"])
            # Yalnızca ara duraklardaki kırmalar sayılır (son duraktaki kırma oyuncunun isteği)
            if key not in found or hits < found[key][0]:
                found[key] = (hits, new_path)
            if step["to"] != "off" and nxt["dice"]:
                walk(nxt, source, step["to"], new_path, hits + (1 if done["hit"] else 0))

    for source in {step["from"] for step in legal_steps(state)}:
        walk(_copy(state), source, source, [], 0)
    return {key: path for key, (_hits, path) in found.items()}


class Backgammon(GameEngine):
    name = "backgammon"
    title = "Tavla"
    players = 2
    move_seconds = 60

    def new_state(self, rng: random.Random) -> dict:
        points = [0] * 24
        for index, count in START.items():
            points[index] = count
            points[23 - index] = -count
        return {
            "points": points, "bar": [0, 0], "off": [0, 0], "turn": 0, "phase": "opening",
            "opening": [None, None], "opening_tie": None,
            "dice": [], "rolled": [], "last": None, "moves": [], "roll_no": 0,
            # Her yeni tur (başlangıçtan sonra ilk tur dahil) artar: maç yöneticisi süreyi baştan başlatır
            "turn_no": 0,
            # Oyuncunun üst üste kaç turu süre dolduğu için otomatik oynandı (oynayınca sıfırlanır)
            "idle": [0, 0],
            # Hiçbir zarla oynayamadığı için zar atmadan sırası geçen oyuncu (yoksa None)
            "blocked": None,
            # Bot zorluğu: "easy" | "normal" | "hard" (maç yöneticisi oyuncunun puanına göre seçer)
            "bot_level": "normal",
            # "history": bu turdaki her hamleden önceki durum (geri almak için); istemciye gitmez
            "history": [], "plan": None,
        }

    def to_move(self, state: dict) -> list[int]:
        if state["phase"] == "opening":
            return [seat for seat in (0, 1) if state["opening"][seat] is None]
        return [state["turn"]]

    def _roll(self, state: dict, rng: random.Random) -> None:
        a, b = rng.randint(1, 6), rng.randint(1, 6)
        state["rolled"] = [a, b]
        state["dice"] = [a] * 4 if a == b else [a, b]
        state["phase"] = "move"
        state["moves"] = []
        state["history"] = []
        state["plan"] = None
        state["roll_no"] += 1
        state["blocked"] = None

    def _end_turn(self, state: dict, passed: bool = False, auto: bool = False) -> None:
        state["last"] = {"seat": state["turn"], "rolled": state["rolled"], "moves": state["moves"],
                         "passed": passed, "auto": auto}
        state["turn"] = 1 - state["turn"]
        state["turn_no"] += 1
        state["phase"] = "roll"
        state["dice"] = []
        state["moves"] = []
        state["history"] = []
        state["plan"] = None
        self._skip_if_blocked(state)

    def _skip_if_blocked(self, state: dict) -> None:
        """Sırası gelen hiçbir zarla oynayamıyorsa zar attırmadan sıra karşıya geçer (`blocked` ekranda yazılır)."""
        seat = state["turn"]
        state["blocked"] = None
        if not can_move_at_all(state["points"], state["bar"], seat):
            state["blocked"] = seat
            state["turn"] = 1 - seat
            state["turn_no"] += 1

    def _opening(self, state: dict, seat: int, move, rng: random.Random) -> Outcome:
        if move != "roll":
            raise InvalidMove("roll_first", "Başlamak için zar at.")
        if seat not in (0, 1) or state["opening"][seat] is not None:
            raise InvalidMove("not_your_turn", "Zarını attın, rakibi bekle.")
        state["opening"][seat] = rng.randint(1, 6)
        state["opening_tie"] = None
        state["roll_no"] += 1
        a, b = state["opening"]
        if a is None or b is None:
            return CONTINUE
        if a == b:
            # Eşit: ikisi de yeniden atar (ekranda ne geldiği görünsün diye saklanır)
            state["opening_tie"] = [a, b]
            state["opening"] = [None, None]
            return CONTINUE
        state["turn"] = 0 if a > b else 1
        state["turn_no"] += 1
        state["phase"] = "roll"
        self._skip_if_blocked(state)
        return CONTINUE

    def apply(self, state: dict, seat: int, move, rng: random.Random | None = None) -> Outcome:
        rng = rng or random.Random()
        if seat in (0, 1):
            state.setdefault("idle", [0, 0])[seat] = 0          # oyuncu kendisi oynadı: başında
        if state["phase"] == "opening":
            return self._opening(state, seat, move, rng)
        if seat != state["turn"]:
            raise InvalidMove("not_your_turn", "Sıra sende değil.")
        if state["phase"] == "roll":
            if move != "roll":
                raise InvalidMove("roll_first", "Önce zar at.")
            self._roll(state, rng)
            if not sequences(state["points"], state["bar"], state["off"], seat, state["dice"]):
                self._end_turn(state, passed=True)       # oynanacak hamle yok: sıra geçer
            return CONTINUE

        if move == "undo":
            if not state["history"]:
                raise InvalidMove("nothing_to_undo", "Geri alınacak hamle yok.")
            snapshot = state["history"].pop()
            state.update(snapshot, phase="move", plan=None)
            return CONTINUE
        if state["phase"] == "confirm":
            if move != "confirm":
                raise InvalidMove("confirm_first", "Hamlen bitti: onayla ya da geri al.")
            self._end_turn(state)
            return CONTINUE
        if move == "confirm":
            raise InvalidMove("moves_left", "Oynaman gereken zar var.")

        step = self._parse(move)
        path = [step]
        if not any((legal["from"], legal["to"]) == step for legal in legal_steps(state)):
            # Tek zarla gidilemiyor: aynı pul birden çok zarla oraya varabiliyor mu?
            path = reach(state).get(step)
            if not path:
                raise InvalidMove("invalid_move", "Bu hamle oynanamaz.")
        # Geri alma için hamleden önceki durum (iki zarlık sürükleme tek seferde geri alınır)
        state["history"].append({"points": list(state["points"]), "bar": list(state["bar"]),
                                 "off": list(state["off"]), "dice": list(state["dice"]),
                                 "moves": list(state["moves"])})
        for part in path:
            state["moves"].append(play_step(state, seat, part))

        if state["off"][seat] == CHECKERS:
            # Mars: rakip hiç pul toplayamadıysa çift sayı
            return Outcome(True, seat, "mars" if state["off"][1 - seat] == 0 else "win")
        if not state["dice"] or not sequences(state["points"], state["bar"], state["off"], seat, state["dice"]):
            state["phase"] = "confirm"                   # zarlar bitti; oyuncu onaylayınca sıra geçer
        return CONTINUE

    def on_timeout(self, state: dict) -> Outcome:
        """
        Süre doldu. Hükmen yenilgi yerine (mobil tavla uygulamalarındaki gibi) oyuncunun turu onun yerine
        oynanır: zar atılır, bot mantığıyla hamleler yapılır, sıra geçer. Üst üste MAX_IDLE_TURNS tur
        hiç oynamayan oyunu bırakmış sayılır ve hükmen kaybeder.
        """
        rng = random.SystemRandom()          # zar yine sunucuda atılır
        idle = state.setdefault("idle", [0, 0])
        if state["phase"] == "opening":
            late = self.to_move(state)
            for seat in late:
                idle[seat] += 1
            gone = [seat for seat in late if idle[seat] >= MAX_IDLE_TURNS]
            if gone:
                return Outcome(True, None if len(gone) == 2 else 1 - gone[0], "forfeit")
            for seat in late:
                if state["phase"] == "opening" and state["opening"][seat] is None:
                    self._opening(state, seat, "roll", rng)
            return CONTINUE

        seat = state["turn"]
        idle[seat] += 1
        if idle[seat] >= MAX_IDLE_TURNS:
            return Outcome(True, 1 - seat, "forfeit")
        count = idle[seat]
        if state["phase"] == "roll":
            self._roll(state, rng)
            if not sequences(state["points"], state["bar"], state["off"], seat, state["dice"]):
                self._end_turn(state, passed=True, auto=True)
                return CONTINUE
        while state["phase"] == "move":
            outcome = self.apply(state, seat, self.bot_move(state, seat, rng), rng)
            if outcome.finished:
                return outcome
        idle[seat] = count                   # apply sıfırladı; bu tur oyuncunun kendi hamlesi değildi
        self._end_turn(state, auto=True)
        return CONTINUE

    def bot_pace(self, state: dict) -> float:
        """Bot zar attıktan sonra pulları hızlı oynar (her pulda insan gibi uzun düşünmesin)."""
        if state["phase"] == "move" and state["moves"]:
            return 0.35
        if state["phase"] == "confirm":
            return 0.3
        return 1.0

    @staticmethod
    def _parse(move) -> tuple:
        if not isinstance(move, dict):
            raise InvalidMove("invalid_move", "Geçersiz hamle.")
        source, target = move.get("from"), move.get("to")
        valid_source = source == "bar" or (isinstance(source, int) and not isinstance(source, bool) and 0 <= source <= 23)
        valid_target = target == "off" or (isinstance(target, int) and not isinstance(target, bool) and 0 <= target <= 23)
        if not (valid_source and valid_target):
            raise InvalidMove("invalid_move", "Geçersiz hamle.")
        return source, target

    def view(self, state: dict, seat: int | None) -> dict:
        out = {k: v for k, v in state.items() if k not in ("plan", "history")}
        out["pips"] = [pip_count(state["points"], state["bar"], s) for s in (0, 1)]
        mine = seat == state["turn"] and state["phase"] in ("move", "confirm")
        out["can_undo"] = bool(mine and state["history"])
        # Yalnızca sırası gelen oyuncuya: oynayabileceği hamleler. `legal` tek zarlık adımlar, `reach`
        # sürüklemede varılabilecek bütün yerler (iki zarı birden kullananlar dahil). Yardımlı kipte
        # istemci bunları parlatır; yardımsız kipte göstermez ama bırakılan yeri yine bununla denetler.
        out["legal"] = legal_steps(state) if mine else []
        out["reach"] = [{"from": f, "to": t, "steps": len(p)} for (f, t), p in reach(state).items()] if mine else []
        return out

    # ── Bot ──────────────────────────────────────────────────────────────────
    # ── Bot ──────────────────────────────────────────────────────────────────
    # Bot "yapay zekâ" değil, kurala dayalı bir algoritmadır: o zarla yapılabilecek BÜTÜN hamle dizilerini
    # dener, her birinin sonunda tahtaya puan verir, en yüksek puanlıyı oynar. Zorluk üç şeyle ayarlanır:
    #   - Tahtaya bakışı (puanlama): kolay ve orta basit bakar; zor, açık pulunun kırılma OLASILIĞINI
    #     (36 zar atışından kaçı vurur) ve evindeki kapıları, ardışık kapıları (blok) da hesaplar.
    #   - Rastgelelik (gürültü): puanlara eklenen rastgele sayı; büyüdükçe bot daha çok hata yapar.
    #   - Kolayda arada bir tamamen rastgele hamle.
    BOT_LEVELS = {
        "easy": {"noise": 9.0, "random_move": 0.25, "smart": False},
        "normal": {"noise": 1.5, "random_move": 0.0, "smart": False},
        "hard": {"noise": 0.2, "random_move": 0.0, "smart": True},
    }

    def bot_move(self, state: dict, seat: int, rng: random.Random):
        if state["phase"] in ("opening", "roll"):
            return "roll"
        if state["phase"] == "confirm":
            return "confirm"
        plan = state.get("plan")
        if not plan:
            level = self.BOT_LEVELS.get(state.get("bot_level"), self.BOT_LEVELS["normal"])
            options = sequences(state["points"], state["bar"], state["off"], seat, state["dice"])
            if rng.random() < level["random_move"]:
                chosen = rng.choice(options)
            else:
                scored = []
                for seq in options:
                    p, b, o = list(state["points"]), list(state["bar"]), list(state["off"])
                    hits = sum(apply_single(p, b, o, seat, (s, t)) for s, t, _ in seq)
                    value = (self._evaluate_smart if level["smart"] else self._evaluate)(p, b, o, seat, hits)
                    scored.append((value + rng.uniform(0, level["noise"]), seq))
                chosen = max(scored, key=lambda x: x[0])[1]
            plan = [[s, t] for s, t, _ in chosen]
        state["plan"] = plan[1:]
        source, target = plan[0]
        return {"from": source, "to": target}

    @staticmethod
    def _evaluate(points, bar, off, seat, hits) -> float:
        """Basit pozisyon puanı: önde olmak, kırmak, kapı yapmak iyi; açık pul (tek pul) kötü."""
        score = (pip_count(points, bar, 1 - seat) - pip_count(points, bar, seat)) * 0.4
        score += hits * 8 + off[seat] * 3
        for index in range(24):
            own = _own(points, index, seat)
            if own >= 2:
                score += 2.5 + (2 if _distance(index, seat) <= 6 else 0)    # kapı (evdeyse daha değerli)
            elif own == 1:
                # Rakibin önünde tek kalan pul kırılabilir
                exposed = any(_rival(points, j, seat) for j in range(24)
                              if (j < index if seat == 0 else j > index)) or bar[1 - seat]
                score -= 4 if exposed else 0.5
        return score

    @staticmethod
    def _evaluate_smart(points, bar, off, seat, hits) -> float:
        """
        Zor bot: açık pulun kırılma olasılığı (36 atıştan kaçı vurur), ev kapıları, blok (ardışık kapı),
        rakibin barda beklemesi, toplama. Puanlar deneme-yanılma ile seçilmiş ağırlıklardır.
        """
        rival = 1 - seat
        score = (pip_count(points, bar, rival) - pip_count(points, bar, seat)) * 0.5
        score += hits * 6 + off[seat] * 4 + bar[rival] * 7
        run = 0
        for step in range(1, 25):                       # oyuncunun evinden dışarı doğru
            index = step - 1 if seat == 0 else 24 - step
            own = _own(points, index, seat)
            if own >= 2:
                run += 1
                score += 2 + (3.5 if step <= 6 else 0) + run * 1.5          # blok uzadıkça değerli
            else:
                run = 0
                if own == 1:
                    shots = _shots(points, bar, seat, index)
                    weight = 1.0 if step > 6 else 1.6           # evdeki açık pul daha tehlikeli
                    score -= shots / 36 * 18 * weight + 0.5
        return score


def _shots(points: list[int], bar: list[int], seat: int, target: int) -> int:
    """Rakibin 36 zar atışından kaçı `target` hanesindeki açık pulu kırabilir (ara kapılar hesaba katılır)."""
    rival = 1 - seat
    # Rakibin pulu hedefe kaç adım uzakta (rakip 0 → 23 ya da 23 → 0 yönünde ilerler)
    distances = set()
    for index in range(24):
        if _own(points, index, rival):
            d = (target - index) if rival == 1 else (index - target)
            if 0 < d <= 24:
                distances.add(d)
    if bar[rival]:
        d = target + 1 if rival == 1 else 24 - target
        distances.add(d)
    if not distances:
        return 0

    def open_at(steps_from_target: int) -> bool:
        # Hedeften `steps_from_target` adım geride (rakibin yolunda) duran hane kapalı mı?
        index = target - steps_from_target if rival == 1 else target + steps_from_target
        return 0 <= index <= 23 and _own(points, index, seat) < 2

    count = 0
    for a in range(1, 7):
        for b in range(1, 7):
            moves = [a] * 4 if a == b else [a, b]
            hit = False
            for d in distances:
                if d in (a, b):
                    hit = True
                elif a != b and d == a + b and (open_at(b) or open_at(a)):
                    hit = True
                elif a == b and d % a == 0 and d // a <= len(moves):
                    hit = all(open_at(d - a * k) for k in range(1, d // a))
                if hit:
                    break
            count += hit
    return count

"""
101 Okey (dört kişilik, tek el; cezalı puanlama). Kaynak kurallar: pagat.com/rummy/okey101.html
(Erol Karataş'ın anlatımı) + Türkiye'de yaygın gösterge kuralı.

TAŞLAR: 106 taş. Dört renk (0 kırmızı, 1 sarı, 2 mavi, 3 siyah) × 1-13 × ikişer = 104, artı 2 sahte okey.
Taş numarası (id): renk * 26 + (sayı - 1) * 2 + kopya (0..103); 104 ve 105 sahte okey. İstemci de
aynı formülle rengi/sayıyı çıkarır; taşlar ağda tek bir tamsayı olarak gider.

GÖSTERGE VE OKEY: Desteden açılan bir taş gösterge olur; aynı rengin bir büyüğü OKEY'dir (13'ün büyüğü 1).
Okey taşları (iki tane) her taşın yerine geçen jokerdir. Sahte okeyler ise jokerin kendisi değil, OKEY
TAŞININ yerine geçer (rengi ve sayısı okeyinki sayılır).

DAĞITIM: Herkese 21 taş, başlayan oyuncuya (sıra 0) 22. Kalan 20 taş deste. Başlayan çekmeden atar.

SIRA: Sağa doğru (sıra 0 → 1 → 2 → 3). Her tur: desteden çek YA DA soldakinin (bir önceki oyuncunun) son
attığını al → istersen yere aç / işle → bir taş at. Attığın taş sağındakinin "yan taşı" olur.

PER (yere açılan grup):
  - Seri: aynı renk, art arda en az 3 sayı. 1 yalnızca en küçük taştır: 1-2-3 olur, 12-13-1 OLMAZ.
  - Takım: aynı sayı, farklı renk 3 ya da 4 taş.
  - Çift: aynı iki taş (yalnızca çifte gidenler). Çift uzatılamaz.
AÇMAK: Bir turda yere indirilen serilerin/takımların toplamı en az 101 olmalı (okey yerine geçtiği taşın
  sayısını alır) YA DA en az 5 çift. Seri/takımla açan sonra yalnızca seri/takım, çiftle açan yalnızca çift
  indirebilir. Elde en az bir taş kalmalı (bitirmek için son taş atılır).
İŞLEMEK: Kendi açtıktan sonra (aynı turda da) yerdeki herhangi bir seri/takıma taş eklemek. İşlenen taş
  101'e sayılmaz. Çifte taş eklenmez. Yerdeki okey geri alınamaz.
YAN TAŞ: Soldakinin attığı taş yalnızca o turda bir perde kullanılacaksa alınabilir; açmamış oyuncu onu
  açılışında kullanmak zorundadır. Kullanılmadan tur bitmez (sunucu atmaya izin vermez; "geri bırak" ile
  yerine koyup desteden çekilebilir). Atılan okey yandan alınamaz.
CEZALAR (+101): okey atmak; yerdeki bir pere işlenebilecek taşı atmak (işlek taş). Bitiren son taş muaftır.
GÖSTERGE: İlk turunda göstergenin aynısı elinde olan onu gösterirse -101 (bir kez).

BİTİRMEK: Açmış oyuncu elindeki son taşı atar. Puan (düşük iyi):
  bitiren -101; seri/takımla açanlar elde kalan taşların toplamı; çiftle açanlar bunun 2 katı;
  açmayanlar 202. Okey atarak bitirmek ×2, çifte giden bitirirse ×2 (ikisi birden ×4); açmayanın cezası en
  çok 404 olur. ELDEN bitmek (açmadan, tek turda hepsini indirip bitirmek): bitiren -202, herkes 404
  (okeyle: -404 ve 808). Eldeki okey taşı 101 sayılır.
KATLAMALI (masa kuralı, sıraya girerken seçilir): masada daha önce açan varsa sonraki, en son açılışın
  en az bir fazlasıyla açar (112 açıldıysa 113); çifte giden de bir öncekinden bir fazla çiftle gider.
DESTE BİTERSE: El kimse bitirmeden kapanır; yalnızca elinde okey kalanlara 101 ceza yazılır.
Tek el oynanır: en düşük puan kazanır (eşitlik = berabere).
"""
import random
from collections import Counter

from app.games.base import CONTINUE, GameEngine, InvalidMove, Outcome, SECURE_RNG

COLORS = 4
TOP = 13
FAKE = (104, 105)
HAND, FIRST_HAND = 21, 22
OPEN_MIN = 101
PAIRS_MIN = 5
PENALTY = 101
UNOPENED = 202
UNOPENED_CAP = 404
MAX_IDLE_TURNS = 3             # üst üste bu kadar tur süresi dolan oyuncu masayı bırakmış sayılır (yerine bot)
SEARCH_NODES = 40_000          # en iyi per dizilimini ararken denenecek en çok adım (bot ve "seri diz" önerisi)
COLOR_NAMES = ("kırmızı", "sarı", "mavi", "siyah")


# ── Taş yardımcıları ─────────────────────────────────────────────────────────
def real_face(tile: int) -> tuple[int, int]:
    return tile // 26, (tile % 26) // 2 + 1


def face(tile: int, okey: tuple[int, int]) -> tuple[int, int]:
    """Taşın oyundaki rengi/sayısı (sahte okey = okey taşının kendisi)."""
    return tuple(okey) if tile in FAKE else real_face(tile)


def is_joker(tile: int, okey) -> bool:
    return tile not in FAKE and real_face(tile) == tuple(okey)


def okey_of(indicator: int) -> tuple[int, int]:
    color, number = real_face(indicator)
    return color, number % TOP + 1


# ── Per denetimi ─────────────────────────────────────────────────────────────
def analyze(tiles: list[int], okey) -> dict | None:
    """
    Bir taş grubu geçerli bir seri ya da takım mı? Geçerliyse {"kind", "value", "tiles" (sıralı),
    "reps" (her taşın yerine geçtiği [renk, sayı])}; değilse None. Okey boşluğu doldurur; seride boşta
    kalan okeyler değeri en yüksek olacak uca konur.
    """
    size = len(tiles)
    if size < 3 or len(set(tiles)) != size:
        return None
    jokers = [t for t in tiles if is_joker(t, okey)]
    reals = [(t, *face(t, okey)) for t in tiles if not is_joker(t, okey)]
    if not reals:
        return None
    options = []
    # Takım
    numbers = {n for _, _, n in reals}
    colors = [c for _, c, _ in reals]
    if size <= COLORS and len(numbers) == 1 and len(set(colors)) == len(colors):
        n = reals[0][2]
        missing = [c for c in range(COLORS) if c not in colors]
        order = sorted(reals, key=lambda r: r[1])
        placed = [(t, c, n) for t, c, _ in order] + [(j, missing[i], n) for i, j in enumerate(jokers)]
        placed.sort(key=lambda r: r[1])
        options.append({"kind": "set", "value": n * size, "tiles": [p[0] for p in placed],
                        "reps": [[p[1], p[2]] for p in placed], "number": n})
    # Seri
    if size <= TOP and len({c for _, c, _ in reals}) == 1 and len(numbers) == len(reals):
        color = reals[0][1]
        lo, hi = min(numbers), max(numbers)
        if hi - lo + 1 <= size:
            start = min(lo, TOP - size + 1)          # okeyler önce yukarı uzar (değer büyük olsun)
            if start >= 1 and start + size - 1 >= hi:
                by_number = {n: t for t, _, n in reals}
                spare = list(jokers)
                placed = [(by_number[n] if n in by_number else spare.pop(), n) for n in range(start, start + size)]
                options.append({"kind": "run", "value": sum(range(start, start + size)), "tiles": [p[0] for p in placed],
                                "reps": [[color, p[1]] for p in placed], "color": color, "start": start})
    if not options:
        return None
    return max(options, key=lambda o: (o["value"], o["kind"] == "set"))


def is_pair(tiles: list[int], okey) -> bool:
    if len(tiles) != 2 or tiles[0] == tiles[1]:
        return False
    a, b = tiles
    if is_joker(a, okey) or is_joker(b, okey):
        return True
    return face(a, okey) == face(b, okey)


def attach_result(meld: dict, tile: int, okey) -> dict | None:
    """Taş bu pere işlenebilir mi? İşlenebiliyorsa perin yeni hali (tiles, reps); değilse None."""
    if meld["kind"] == "pair":
        return None
    joker = is_joker(tile, okey)
    if meld["kind"] == "set":
        if len(meld["tiles"]) >= COLORS:
            return None
        used = {c for c, _ in meld["reps"]}
        n = meld["number"]
        if joker:
            color = next(c for c in range(COLORS) if c not in used)
        else:
            color, number = face(tile, okey)
            if number != n or color in used:
                return None
        pairs = sorted([*zip(meld["tiles"], meld["reps"]), (tile, [color, n])], key=lambda p: p[1][0])
        return {"tiles": [p[0] for p in pairs], "reps": [p[1] for p in pairs]}
    start, end, color = meld["start"], meld["start"] + len(meld["tiles"]) - 1, meld["color"]
    if joker:
        if end < TOP:
            return {"tiles": [*meld["tiles"], tile], "reps": [*meld["reps"], [color, end + 1]], "start": start}
        if start > 1:
            return {"tiles": [tile, *meld["tiles"]], "reps": [[color, start - 1], *meld["reps"]], "start": start - 1}
        return None
    c, n = face(tile, okey)
    if c != color:
        return None
    if n == end + 1:
        return {"tiles": [*meld["tiles"], tile], "reps": [*meld["reps"], [color, n]], "start": start}
    if n == start - 1:
        return {"tiles": [tile, *meld["tiles"]], "reps": [[color, n], *meld["reps"]], "start": n}
    return None


def attachable(melds: list[dict], tile: int, okey) -> bool:
    return any(attach_result(m, tile, okey) is not None for m in melds)


# ── En iyi dizilim (bot ve "Seri diz" önerisi) ───────────────────────────────
def best_partition(hand: list[int], okey, budget: int = SEARCH_NODES) -> tuple[int, list[list[int]]]:
    """
    Eldeki taşlardan, birbirine karışmayan seri/takımlarla elde edilebilecek EN YÜKSEK toplam ve o perler.
    Yöntem: taşlar (renk, sayı) sayımıyla tutulur; en küçük taş ya boşta bırakılır ya da onu içeren bir
    perde kullanılır (her durum denenir = derinlik öncelikli arama). Adım sınırı aşılırsa bulunan en iyi döner.
    """
    jokers = [t for t in hand if is_joker(t, okey)]
    counts = Counter(face(t, okey) for t in hand if not is_joker(t, okey))
    joker_count = len(jokers)
    patterns: dict[tuple, list] = {}

    def add(keys: list[tuple], used_jokers: int, value: int) -> None:
        patterns.setdefault(min(keys), []).append((tuple(keys), used_jokers, value))

    present = set(counts)
    for n in range(1, TOP + 1):
        colors = [c for c in range(COLORS) if (c, n) in present]
        for size in (3, 4):
            for mask in range(1, 1 << len(colors)):
                chosen = [colors[i] for i in range(len(colors)) if mask >> i & 1]
                need = size - len(chosen)
                if 0 <= need <= joker_count and len(chosen) <= size:
                    add([(c, n) for c in chosen], need, n * size)
    for color in range(COLORS):
        for start in range(1, TOP - 1):
            for end in range(start + 2, TOP + 1):
                keys = [(color, n) for n in range(start, end + 1) if (color, n) in present]
                need = end - start + 1 - len(keys)
                if keys and need <= joker_count:
                    add(keys, need, sum(range(start, end + 1)))

    best = [0, []]
    nodes = [0]

    def search(order_keys: list[tuple], jokers_left: int, value: int, chosen: list) -> None:
        nodes[0] += 1
        if value > best[0]:
            best[0], best[1] = value, list(chosen)
        if nodes[0] > budget:
            return
        key = next((k for k in order_keys if counts[k] > 0), None)
        if key is None:
            return
        # Kalan her şey kullanılsa bile en iyiyi geçemiyorsa dur (kaba üst sınır: kalan taşların değeri × 1)
        for keys, need, worth in patterns.get(key, ()):
            if need > jokers_left or any(counts[k] <= 0 for k in keys):
                continue
            for k in keys:
                counts[k] -= 1
            chosen.append((keys, need))
            search(order_keys, jokers_left - need, value + worth, chosen)
            chosen.pop()
            for k in keys:
                counts[k] += 1
        counts[key] -= 1                     # bu taşı boşta bırak
        search(order_keys, jokers_left, value, chosen)
        counts[key] += 1

    search(sorted(counts), joker_count, 0, [])
    # Kalıpları gerçek taş numaralarına çevir
    pool: dict[tuple, list[int]] = {}
    for t in hand:
        if not is_joker(t, okey):
            pool.setdefault(face(t, okey), []).append(t)
    spare = list(jokers)
    groups = []
    for keys, need in best[1]:
        group = [pool[k].pop() for k in keys] + [spare.pop() for _ in range(need)]
        groups.append(group)
    return best[0], groups


def pair_groups(hand: list[int], okey) -> list[list[int]]:
    """Eldeki çiftler (okeyler tek kalan taşlarla eşleşir)."""
    jokers = [t for t in hand if is_joker(t, okey)]
    by_face: dict[tuple, list[int]] = {}
    for t in hand:
        if not is_joker(t, okey):
            by_face.setdefault(face(t, okey), []).append(t)
    groups, singles = [], []
    for tiles in by_face.values():
        while len(tiles) >= 2:
            groups.append([tiles.pop(), tiles.pop()])
        singles += tiles
    singles.sort(key=lambda t: -face(t, okey)[1])
    while jokers and singles:
        groups.append([singles.pop(0), jokers.pop()])
    if len(jokers) == 2:
        groups.append(jokers)
    return groups


_SUGGEST_CACHE: dict[tuple, dict] = {}


def suggestions(hand: list[int], okey) -> dict:
    """Oyuncunun "Seri diz" / "Çift diz" tuşları için önerilen gruplar (önbellekli)."""
    key = (tuple(sorted(hand)), tuple(okey))
    if key not in _SUGGEST_CACHE:
        if len(_SUGGEST_CACHE) > 512:
            _SUGGEST_CACHE.clear()
        value, runs = best_partition(hand, okey, budget=15_000)
        _SUGGEST_CACHE[key] = {"runs": runs, "runs_value": value, "pairs": pair_groups(hand, okey)}
    return _SUGGEST_CACHE[key]


# ── Motor ────────────────────────────────────────────────────────────────────
class Okey101(GameEngine):
    name = "okey101"
    title = "101 Okey"
    players = 4
    move_seconds = 30
    options = {"folding": False}             # katlamalı mı

    def new_state(self, rng: random.Random) -> dict:
        tiles = list(range(106))
        rng.shuffle(tiles)
        indicator = next(t for t in tiles if t not in FAKE)
        tiles.remove(indicator)
        hands = [sorted(tiles[:FIRST_HAND])]
        position = FIRST_HAND
        for _ in range(3):
            hands.append(sorted(tiles[position:position + HAND]))
            position += HAND
        return {
            "indicator": indicator, "okey": list(okey_of(indicator)), "deck": tiles[position:],
            "hands": hands, "discards": [[], [], [], []], "dead_top": [False] * 4,
            "turn": 0, "phase": "play", "turn_no": 0, "turns_played": [0] * 4,
            "melds": [], "meld_seq": 0,
            "opened": [None] * 4, "open_value": [0] * 4, "penalties": [0] * 4, "shown": [False] * 4,
            "taken": None, "opened_now": False, "drawn": None,
            "folding": False, "last_open": {"per": 0, "pair": 0},
            "idle": [0] * 4, "away": [], "bot_level": "normal", "bot_plan": [None] * 4,
            "last": None, "events": [], "result": None,
        }

    def to_move(self, state: dict) -> list[int]:
        return [] if state["result"] else [state["turn"]]

    # ── Yardımcılar ──────────────────────────────────────────────────────
    @staticmethod
    def left_of(seat: int) -> int:
        return (seat - 1) % 4

    def _event(self, state: dict, seat: int, kind: str, **extra) -> None:
        state["event_no"] = state.get("event_no", 0) + 1
        state["events"] = [*state["events"], {"no": state["event_no"], "seat": seat, "kind": kind, **extra}][-12:]

    def _take_from_hand(self, state: dict, seat: int, tiles: list[int]) -> None:
        hand = state["hands"][seat]
        for t in tiles:
            hand.remove(t)

    @staticmethod
    def _int_list(value, limit: int) -> list[int]:
        if not isinstance(value, list) or not value or len(value) > limit:
            raise InvalidMove("invalid_move", "Geçersiz hamle.")
        if not all(isinstance(t, int) and not isinstance(t, bool) and 0 <= t < 106 for t in value):
            raise InvalidMove("invalid_move", "Geçersiz taş.")
        return value

    @staticmethod
    def open_need(state: dict) -> dict:
        """Açmak için gereken en az per toplamı ve çift sayısı (katlamalıda bir öncekinin bir fazlası)."""
        last = state.get("last_open") or {"per": 0, "pair": 0}
        if not state.get("folding"):
            return {"per": OPEN_MIN, "pair": PAIRS_MIN}
        return {"per": max(OPEN_MIN, last["per"] + 1 if last["per"] else 0),
                "pair": max(PAIRS_MIN, last["pair"] + 1 if last["pair"] else 0)}

    def can_show(self, state: dict, seat: int) -> bool:
        if state["shown"][seat] or state["turns_played"][seat] or state["result"]:
            return False
        return any(t not in FAKE and real_face(t) == real_face(state["indicator"]) for t in state["hands"][seat])

    # ── Hamle ────────────────────────────────────────────────────────────
    def apply(self, state: dict, seat: int, move, rng: random.Random | None = None) -> Outcome:
        if state["result"]:
            raise InvalidMove("finished", "El bitti.")
        if seat != state["turn"]:
            raise InvalidMove("not_your_turn", "Sıra sende değil.")
        if not isinstance(move, dict) or not isinstance(move.get("type"), str):
            raise InvalidMove("invalid_move", "Geçersiz hamle.")
        state["idle"][seat] = 0
        kind = move["type"]
        handler = {
            "draw": self._draw, "take": self._take, "untake": self._untake, "open": self._open,
            "attach": self._attach, "discard": self._discard, "show": self._show,
        }.get(kind)
        if handler is None:
            raise InvalidMove("invalid_move", "Geçersiz hamle.")
        return handler(state, seat, move)

    def _show(self, state: dict, seat: int, move) -> Outcome:
        if not self.can_show(state, seat):
            raise InvalidMove("cannot_show", "Göstergeyi yalnızca ilk turunda, elinde aynısı varsa gösterebilirsin.")
        state["shown"][seat] = True
        state["penalties"][seat] -= PENALTY
        self._event(state, seat, "show", tile=state["indicator"])
        return CONTINUE

    def _draw(self, state: dict, seat: int, move) -> Outcome:
        if state["phase"] != "draw":
            raise InvalidMove("already_drawn", "Taşını aldın, şimdi bir taş at.")
        if not state["deck"]:
            raise InvalidMove("deck_empty", "Deste bitti.")
        tile = state["deck"].pop()
        state["hands"][seat].append(tile)
        state["drawn"] = tile
        state["phase"] = "play"
        state["last"] = {"seat": seat, "action": "draw"}
        return CONTINUE

    def _take(self, state: dict, seat: int, move) -> Outcome:
        if state["phase"] != "draw":
            raise InvalidMove("already_drawn", "Taşını aldın, şimdi bir taş at.")
        left = self.left_of(seat)
        pile = state["discards"][left]
        if not pile:
            raise InvalidMove("nothing_to_take", "Yanında alınacak taş yok.")
        if state["dead_top"][left]:
            raise InvalidMove("okey_discarded", "Atılan okey yandan alınamaz.")
        tile = pile.pop()
        state["hands"][seat].append(tile)
        state["taken"] = tile
        state["drawn"] = tile
        state["phase"] = "play"
        state["last"] = {"seat": seat, "action": "take", "tile": tile}
        return CONTINUE

    def _untake(self, state: dict, seat: int, move) -> Outcome:
        tile = state["taken"]
        if tile is None or tile not in state["hands"][seat]:
            raise InvalidMove("nothing_to_return", "Geri bırakılacak yan taş yok.")
        state["hands"][seat].remove(tile)
        state["discards"][self.left_of(seat)].append(tile)
        state["taken"] = None
        state["drawn"] = None
        state["phase"] = "draw"
        state["returned"] = tile
        state["last"] = {"seat": seat, "action": "untake", "tile": tile}
        return CONTINUE

    def _new_meld(self, state: dict, seat: int, kind: str, info: dict) -> dict:
        state["meld_seq"] += 1
        meld = {"id": state["meld_seq"], "owner": seat, "kind": kind, **info}
        state["melds"].append(meld)
        return meld

    def _open(self, state: dict, seat: int, move) -> Outcome:
        if state["phase"] != "play":
            raise InvalidMove("draw_first", "Önce taş çek ya da yandan al.")
        groups = move.get("groups")
        if not isinstance(groups, list) or not groups or len(groups) > 12:
            raise InvalidMove("invalid_move", "Açılacak grup yok.")
        groups = [self._int_list(g, TOP) for g in groups]
        flat = [t for g in groups for t in g]
        hand = state["hands"][seat]
        if len(set(flat)) != len(flat) or any(t not in hand for t in flat):
            raise InvalidMove("not_in_hand", "Bu taşlar elinde değil.")
        if len(hand) - len(flat) < 1:
            raise InvalidMove("keep_one", "Elinde atacak bir taş kalmalı.")
        okey = state["okey"]
        opened = state["opened"][seat]
        need = self.open_need(state)
        pairs = all(len(g) == 2 for g in groups) and (opened == "pair" or (opened is None and len(groups) >= PAIRS_MIN))
        if opened == "pair" or (opened is None and pairs):
            if not all(is_pair(g, okey) for g in groups):
                raise InvalidMove("invalid_pair", "Her grup aynı iki taştan oluşmalı.")
            if opened is None and len(groups) < need["pair"]:
                raise InvalidMove("not_enough_pairs", f"Çifte gitmek için en az {need['pair']} çift gerekir.")
            infos = [{"tiles": list(g), "reps": [list(face(t, okey)) for t in g], "value": 0} for g in groups]
            kind_of = ["pair"] * len(groups)
            total = len(groups)
        else:
            infos = []
            for g in groups:
                info = analyze(g, okey)
                if info is None:
                    raise InvalidMove("invalid_meld", "Gruplardan biri geçerli bir per değil (seri ya da takım).")
                infos.append(info)
            kind_of = [i.pop("kind") for i in infos]
            total = sum(i["value"] for i in infos)
            if opened is None and total < need["per"]:
                raise InvalidMove("not_enough", f"Açmak için en az {need['per']} gerekir (şu an {total}).")
        if opened is None and state["taken"] is not None and state["taken"] not in flat:
            raise InvalidMove("use_taken", "Yandan aldığın taşı açılışında kullanmalısın.")
        self._take_from_hand(state, seat, flat)
        for info, kind in zip(infos, kind_of):
            self._new_meld(state, seat, kind, info)
        if opened is None:
            state["opened"][seat] = "pair" if kind_of[0] == "pair" else "per"
            state["open_value"][seat] = total
            state.setdefault("last_open", {"per": 0, "pair": 0})[state["opened"][seat]] = total
            state["opened_now"] = True
            self._event(state, seat, "open", how=state["opened"][seat], value=total)
        if state["taken"] in flat:
            state["taken"] = None
        state["last"] = {"seat": seat, "action": "open"}
        return CONTINUE

    def _attach(self, state: dict, seat: int, move) -> Outcome:
        if state["phase"] != "play":
            raise InvalidMove("draw_first", "Önce taş çek ya da yandan al.")
        if state["opened"][seat] is None:
            raise InvalidMove("not_opened", "İşlemek için önce açmalısın.")
        tile, meld_id = move.get("tile"), move.get("meld")
        hand = state["hands"][seat]
        if tile not in hand:
            raise InvalidMove("not_in_hand", "Bu taş elinde değil.")
        if len(hand) < 2:
            raise InvalidMove("keep_one", "Son taşı atarak bitirmelisin.")
        meld = next((m for m in state["melds"] if m["id"] == meld_id), None)
        if meld is None:
            raise InvalidMove("no_meld", "Böyle bir per yok.")
        result = attach_result(meld, tile, state["okey"])
        if result is None:
            raise InvalidMove("cannot_attach", "Bu taş bu pere işlenemez.")
        hand.remove(tile)
        meld.update(result)
        if state["taken"] == tile:
            state["taken"] = None
        state["last"] = {"seat": seat, "action": "attach", "tile": tile, "meld": meld_id}
        return CONTINUE

    def _discard(self, state: dict, seat: int, move) -> Outcome:
        if state["phase"] != "play":
            raise InvalidMove("draw_first", "Önce taş çek ya da yandan al.")
        tile = move.get("tile")
        hand = state["hands"][seat]
        if tile not in hand:
            raise InvalidMove("not_in_hand", "Bu taş elinde değil.")
        if state["taken"] is not None and state["taken"] in hand:
            raise InvalidMove("use_taken", "Yandan aldığın taşı bir perde kullanmalısın (ya da geri bırak).")
        okey = state["okey"]
        finishing = len(hand) == 1
        joker = is_joker(tile, okey)
        hand.remove(tile)
        state["discards"][seat].append(tile)
        state["dead_top"][seat] = joker
        if not finishing:
            if joker:
                state["penalties"][seat] += PENALTY
                self._event(state, seat, "penalty", why="okey", tile=tile)
            elif attachable(state["melds"], tile, okey):
                state["penalties"][seat] += PENALTY
                self._event(state, seat, "penalty", why="playable", tile=tile)
        state["last"] = {"seat": seat, "action": "discard", "tile": tile}
        state["turns_played"][seat] += 1
        if finishing:
            return self._finish(state, seat, okey_finish=joker)
        if not state["deck"]:
            return self._finish(state, None)
        state["turn"] = (seat + 1) % 4
        state["turn_no"] += 1
        state["phase"] = "draw"
        state["taken"] = None
        state["drawn"] = None
        state["returned"] = None
        state["opened_now"] = False
        return CONTINUE

    # ── Puan ─────────────────────────────────────────────────────────────
    def hand_value(self, hand: list[int], okey) -> int:
        return sum(PENALTY if is_joker(t, okey) else face(t, okey)[1] for t in hand)

    def _finish(self, state: dict, winner: int | None, okey_finish: bool = False) -> Outcome:
        okey = state["okey"]
        scores = list(state["penalties"])
        how = "stock"
        if winner is None:
            # Deste bitti: yalnızca elde kalan okeyler cezalı
            for seat in range(4):
                scores[seat] += PENALTY * sum(is_joker(t, okey) for t in state["hands"][seat])
        else:
            elden = state["opened_now"]          # bu turda açıp aynı turda bitirdi (eldeki her şey tek turda indi)
            multiplier = (2 if okey_finish else 1) * (2 if state["opened"][winner] == "pair" else 1)
            if elden:
                how = "elden"
                multiplier = 2 * (2 if okey_finish else 1)
                for seat in range(4):
                    scores[seat] += -PENALTY * multiplier if seat == winner else 2 * UNOPENED * (2 if okey_finish else 1)
            else:
                how = "okey" if okey_finish else ("pairs" if state["opened"][winner] == "pair" else "win")
                for seat in range(4):
                    if seat == winner:
                        scores[seat] += -PENALTY * multiplier
                    elif state["opened"][seat] is None:
                        scores[seat] += min(UNOPENED * multiplier, UNOPENED_CAP)
                    else:
                        factor = multiplier * (2 if state["opened"][seat] == "pair" else 1)
                        scores[seat] += self.hand_value(state["hands"][seat], okey) * factor
        best = min(scores)
        leaders = [s for s in range(4) if scores[s] == best]
        top = leaders[0] if len(leaders) == 1 else None
        state["result"] = {"scores": scores, "finisher": winner, "how": how, "winner": top}
        state["phase"] = "over"
        return Outcome(True, top, how if top is not None else "draw")

    # ── Süre ─────────────────────────────────────────────────────────────
    def on_timeout(self, state: dict) -> Outcome:
        """Süre doldu: tur oyuncunun yerine oynanır (çek + en işe yaramaz taşı at). Üst üste MAX_IDLE_TURNS
        kez olursa oyuncu `away` listesine yazılır; maç yöneticisi onun yerine bot oturtur."""
        seat = state["turn"]
        idle = state["idle"][seat] + 1
        rng = SECURE_RNG
        if state["taken"] is not None and state["taken"] in state["hands"][seat]:
            self._untake(state, seat, {})
        if state["phase"] == "draw":
            if not state["deck"]:
                return self._finish(state, None)
            self._draw(state, seat, {})
        outcome = self._discard(state, seat, {"tile": self.choose_discard(state, seat, rng)})
        state["idle"][seat] = idle
        if state["last"]:
            state["last"]["auto"] = True
        if idle >= MAX_IDLE_TURNS and seat not in state["away"]:
            state["away"] = [*state["away"], seat]
        return outcome

    def abandoned(self, state: dict) -> list[int]:
        return list(state.get("away", []))

    def bot_pace(self, state: dict) -> float:
        return 0.45 if state["phase"] == "play" else 1.0

    # ── Görünüm ──────────────────────────────────────────────────────────
    def view(self, state: dict, seat: int | None) -> dict:
        over = state["result"] is not None
        out = {
            "indicator": state["indicator"], "okey": state["okey"], "deck_count": len(state["deck"]),
            "turn": state["turn"], "phase": state["phase"], "turn_no": state["turn_no"],
            "hand_counts": [len(h) for h in state["hands"]],
            "discards": [{"top": pile[-1] if pile else None, "count": len(pile), "dead": state["dead_top"][i],
                          "recent": pile[-4:]} for i, pile in enumerate(state["discards"])],
            "melds": state["melds"], "opened": state["opened"], "open_value": state["open_value"],
            "penalties": state["penalties"], "shown": state["shown"], "last": state["last"],
            "events": state["events"], "result": state["result"], "away": state["away"],
        }
        if over:
            out["hands"] = state["hands"]           # el bitince herkesin eli açılır
        if seat is not None and 0 <= seat < 4:
            hand = state["hands"][seat]
            out["hand"] = list(hand)
            mine = seat == state["turn"] and not over
            out["taken"] = state["taken"] if mine else None
            out["drawn"] = state["drawn"] if mine else None
            out["opened_now"] = state["opened_now"] if mine else False
            out["can_show"] = self.can_show(state, seat)
            out["need"] = self.open_need(state)
            out["folding"] = bool(state.get("folding"))
            out["suggest"] = suggestions(hand, state["okey"]) if not over else None
        return out

    # ── Bot ──────────────────────────────────────────────────────────────
    # Kurala dayalı: (1) yan taş işine yarıyorsa alır, (2) eli en yüksek değerli perlere böler (best_partition);
    # 101'i geçiyorsa açar, açtıysa yeni perleri indirir ve işlenebilen taşları işler, (3) en işe yaramaz taşı
    # atar (işlek taş ve okey asla; tek kalan, komşusu olmayan, büyük sayılı taş önce). Kolay bot arada yanlış atar.
    def _usefulness(self, hand: list[int], tile: int, okey) -> float:
        c, n = face(tile, okey)
        score = 0.0
        for other in hand:
            if other == tile:
                continue
            if is_joker(other, okey):
                continue
            oc, on = face(other, okey)
            if oc == c and abs(on - n) == 1:
                score += 3
            elif oc == c and abs(on - n) == 2:
                score += 1.5
            elif on == n and oc != c:
                score += 2
            elif (oc, on) == (c, n):
                score += 1
        return score

    def choose_discard(self, state: dict, seat: int, rng: random.Random) -> int:
        okey = state["okey"]
        hand = state["hands"][seat]
        if len(hand) == 1:
            return hand[0]
        taken = state["taken"]
        _, groups = best_partition(hand, okey, budget=8_000)
        in_melds = {t for g in groups for t in g}
        candidates = [t for t in hand if not is_joker(t, okey) and t != taken and t not in in_melds] \
            or [t for t in hand if not is_joker(t, okey) and t != taken] or list(hand)
        level = state.get("bot_level", "normal")

        def badness(t: int) -> tuple:
            playable = attachable(state["melds"], t, okey)
            return (playable, self._usefulness(hand, t, okey) + (rng.uniform(0, 3) if level == "easy" else 0), -face(t, okey)[1])
        return min(candidates, key=badness)

    def bot_move(self, state: dict, seat: int, rng: random.Random):
        okey = state["okey"]
        hand = state["hands"][seat]
        opened = state["opened"][seat]
        if self.can_show(state, seat):
            return {"type": "show"}
        if state["phase"] == "draw":
            left = self.left_of(seat)
            pile = state["discards"][left]
            if pile and not state["dead_top"][left] and state.get("returned") is None                     and self._wants_side(state, seat, pile[-1]):
                return {"type": "take"}
            return {"type": "draw"}

        taken = state["taken"] if state["taken"] in hand else None
        need = self.open_need(state)
        pair_mode = opened == "pair" or (opened is None and len(pair_groups(hand, okey)) >= PAIRS_MIN
                                         and best_partition(hand, okey, budget=6_000)[0] < OPEN_MIN)
        if pair_mode:
            pairs = pair_groups(hand, okey)
            if opened == "pair" and pairs:
                pairs = pairs[: max(0, (len(hand) - 1) // 2)]
                if pairs and (len(hand) - 2 * len(pairs)) >= 1:
                    return {"type": "open", "groups": pairs}
            elif opened is None and len(pairs) >= need["pair"]:
                keep = pairs if len(hand) - 2 * len(pairs) >= 1 else pairs[:-1]
                if len(keep) >= need["pair"] and (taken is None or any(taken in p for p in keep)):
                    return {"type": "open", "groups": keep}
        else:
            value, groups = best_partition(hand, okey, budget=12_000)
            if groups:
                used = sum(len(g) for g in groups)
                if used >= len(hand):
                    groups = self._leave_one(groups, okey)
                    value = sum(analyze(g, okey)["value"] for g in groups) if groups else 0
                need_open = opened is None
                if groups and (not need_open or value >= need["per"]) and opened != "pair":
                    if not need_open or taken is None or any(taken in g for g in groups):
                        return {"type": "open", "groups": groups}
        if opened is not None and len(hand) > 1:
            # İşle: önce yan taş, sonra diğerleri (okeyi işlemeyiz; elde bitirmek için saklanır)
            order = ([taken] if taken is not None else []) + [t for t in hand if t != taken and not is_joker(t, okey)]
            for tile in order:
                for meld in state["melds"]:
                    if attach_result(meld, tile, okey) is not None:
                        return {"type": "attach", "tile": tile, "meld": meld["id"]}
        if taken is not None:
            return {"type": "untake"}                 # yan taş kullanılamadı: yerine bırak, desteden çek
        return {"type": "discard", "tile": self.choose_discard(state, seat, rng)}

    def _wants_side(self, state: dict, seat: int, tile: int) -> bool:
        okey = state["okey"]
        hand = state["hands"][seat]
        opened = state["opened"][seat]
        if is_joker(tile, okey):
            return False
        if opened == "per":
            if attachable(state["melds"], tile, okey) and len(hand) >= 1:
                return True
            before, _ = best_partition(hand, okey, budget=4_000)
            after, groups = best_partition([*hand, tile], okey, budget=4_000)
            return after > before and any(tile in g for g in groups) and sum(map(len, groups)) <= len(hand)
        if opened == "pair":
            return any(face(t, okey) == face(tile, okey) for t in hand) or attachable(state["melds"], tile, okey)
        value, groups = best_partition([*hand, tile], okey, budget=8_000)
        return value >= self.open_need(state)["per"] and any(tile in g for g in groups) \
            and sum(len(g) for g in groups) < len(hand) + 1

    @staticmethod
    def _leave_one(groups: list[list[int]], okey) -> list[list[int]]:
        """Bütün taşlar per oluyorsa bir taşı elde bırak (atıp bitirmek için): uzun seriden ya da 4'lü takımdan."""
        for i, g in enumerate(groups):
            if len(g) >= 4:
                for drop in (g[-1], g[0]):
                    rest = [t for t in g if t != drop]
                    if analyze(rest, okey):
                        return [*groups[:i], rest, *groups[i + 1:]]
        smallest = min(range(len(groups)), key=lambda i: analyze(groups[i], okey)["value"])
        return [g for i, g in enumerate(groups) if i != smallest]

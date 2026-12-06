"""
Kelime Yarışı (2 kişi, aynı bulmaca). Harf çarkındaki harflerle kelime kurulur; bulmacadaki kelimeyi
İLK bulan alır (kutular onun renginde açılır), harf sayısı kadar puan. Bulmacada olmayan ama sözlükte olan
kelime "bonus": bulana 1 puan (her kelime kişi başına bir kez). Bulmaca bitince ya da süre dolunca çok puanlı
kazanır; eşitlik berabere.

İKİ OYUNCU AYNI ANDA OYNAR: sıra yok (`to_move` ikisini birden döner). Süre maç boyu tektir: biri kelime
buldukça yeniden başlamaz (maç yöneticisi `turn_no` değişmedikçe süreyi uzatmaz).

BULMACA ÜRETİMİ (sunucuda, güvenli şans kaynağıyla): sık kullanılan kelimelerden 5-6 harfli bir kök seçilir;
harflerinden kurulabilen sık kelimeler bulunur; en uzundan başlayarak çapraz bulmacaya yerleştirilir
(her kelime en az bir harfte öncekilerle kesişir, yan yana yapışmaz). 5-8 kelime sığmazsa başka kök denenir.

SÖZLÜK: data/words_common.txt (bulmacaya girenler), data/words_all.txt (geçerli sayılanlar).
Kaynak Zemberek-NLP (Apache 2.0); nasıl üretildiği data/build_words.py içinde.

GİZLİLİK: Bulunmamış kelimelerin harfleri istemciye gitmez (yalnızca kutuların yeri); yoksa tarayıcıdan okunurdu.
"""
import random
from collections import Counter
from functools import lru_cache
from pathlib import Path

from app.games.base import GameEngine, InvalidMove, Outcome

DATA = Path(__file__).parent / "data"
MIN_WORDS, MAX_WORDS = 5, 8
MAX_SPAN = 9                      # bulmaca en çok 9 × 9 kare (telefona sığsın)
BONUS_POINTS = 1
GAME_SECONDS = 150

TR_UPPER = str.maketrans("abcçdefgğhıijklmnoöprsştuüvyz", "ABCÇDEFGĞHIİJKLMNOÖPRSŞTUÜVYZ")


@lru_cache(maxsize=1)
def dictionary() -> tuple[frozenset, list[str]]:
    every = frozenset((DATA / "words_all.txt").read_text(encoding="utf-8").split())
    common = sorted(set((DATA / "words_common.txt").read_text(encoding="utf-8").split()))
    return every, common


def normalize(word) -> str | None:
    """İstemciden gelen kelimeyi Türkçe küçük harfe çevirir (İ → i, I → ı)."""
    if not isinstance(word, str) or not 2 <= len(word) <= 12:
        return None
    lowered = word.strip().replace("İ", "i").replace("I", "ı").lower()
    return lowered if lowered.isalpha() else None


def can_build(word: str, letters: list[str]) -> bool:
    return not (Counter(word) - Counter(letters))


# ── Çapraz bulmaca yerleşimi ────────────────────────────────────────────────
def _fits(cells: dict, word: str, r: int, c: int, horizontal: bool) -> int | None:
    """Kelime (r, c)'den başlayarak sığar mı? Sığarsa kesişme sayısı, sığmazsa None."""
    dr, dc = (0, 1) if horizontal else (1, 0)
    if (r - dr, c - dc) in cells or (r + dr * len(word), c + dc * len(word)) in cells:
        return None                                  # baş ve son ucun ötesi boş olmalı
    crossings = 0
    for i, ch in enumerate(word):
        pos = (r + dr * i, c + dc * i)
        if pos in cells:
            if cells[pos][0] != ch or horizontal in cells[pos][1]:
                return None                          # farklı harf ya da aynı yönde üst üste binme
            crossings += 1
        else:
            # Yeni açılan kutunun yanları (diğer yönde) boş olmalı: kelimeler yan yana yapışmasın
            side = [(pos[0] + dc, pos[1] + dr), (pos[0] - dc, pos[1] - dr)]
            if any(s in cells for s in side):
                return None
    return crossings or None


def _span(cells: dict, extra: list) -> tuple[int, int]:
    rows = [p[0] for p in cells] + [p[0] for p in extra]
    cols = [p[1] for p in cells] + [p[1] for p in extra]
    return max(rows) - min(rows) + 1, max(cols) - min(cols) + 1


def layout(words: list[str], rng: random.Random) -> list[dict] | None:
    """Kelimeleri çapraz bulmacaya yerleştirir. Dönüş: [{word, row, col, dir}] (köşe 0,0'a kaydırılmış)."""
    cells: dict = {}                                 # (satır, sütun) → (harf, {o kutudan geçen yönler})
    placed = []
    first = words[0]
    for i, ch in enumerate(first):
        cells[(0, i)] = (ch, {True})
    placed.append({"word": first, "row": 0, "col": 0, "dir": "h"})
    for word in words[1:]:
        if len(placed) >= MAX_WORDS:
            break
        options = []
        for (r, c), (ch, _) in list(cells.items()):
            for i, letter in enumerate(word):
                if letter != ch:
                    continue
                for horizontal in (True, False):
                    sr, sc = (r, c - i) if horizontal else (r - i, c)
                    crossings = _fits(cells, word, sr, sc, horizontal)
                    if crossings is None:
                        continue
                    new = [(sr + (0 if horizontal else k), sc + (k if horizontal else 0)) for k in range(len(word))]
                    h, w = _span(cells, new)
                    if h > MAX_SPAN or w > MAX_SPAN:
                        continue
                    options.append((crossings * 3 - (h + w) * 0.4 + rng.random(), sr, sc, horizontal))
        if not options:
            continue
        _, sr, sc, horizontal = max(options)
        for k, ch in enumerate(word):
            pos = (sr + (0 if horizontal else k), sc + (k if horizontal else 0))
            cells[pos] = (ch, {horizontal} | (cells[pos][1] if pos in cells else set()))
        placed.append({"word": word, "row": sr, "col": sc, "dir": "h" if horizontal else "v"})
    if len(placed) < MIN_WORDS:
        return None
    top = min(p[0] for p in cells)
    left = min(p[1] for p in cells)
    for p in placed:
        p["row"] -= top
        p["col"] -= left
    return placed


def make_puzzle(rng: random.Random) -> dict:
    _, common = dictionary()
    bases = [w for w in common if len(w) in (5, 6)]
    for _ in range(400):
        base = rng.choice(bases)
        subs = [w for w in common if len(w) >= 3 and can_build(w, list(base))]
        if len(subs) < MIN_WORDS:
            continue
        rng.shuffle(subs)
        subs.sort(key=len, reverse=True)             # uzunlar önce (aynı boydakiler karışık sırada)
        placed = layout(subs, rng)
        if placed:
            letters = list(base)
            rng.shuffle(letters)
            return {"letters": letters, "words": placed}
    raise RuntimeError("bulmaca üretilemedi")        # pratikte olmaz: yüzlerce uygun kök var


class WordConnect(GameEngine):
    name = "wordconnect"
    title = "Kelime Yarışı"
    players = 2
    move_seconds = GAME_SECONDS

    def new_state(self, rng: random.Random) -> dict:
        puzzle = make_puzzle(rng)
        return {
            "letters": puzzle["letters"],
            "words": [{**w, "by": None} for w in puzzle["words"]],
            "scores": [0, 0], "bonus": [[], []], "turn_no": 0,
            "event_no": 0, "events": [], "result": None, "bot_level": "normal",
        }

    def to_move(self, state: dict) -> list[int]:
        return [] if state["result"] else [0, 1]

    def _event(self, state: dict, seat: int, kind: str, **extra) -> None:
        state["event_no"] += 1
        state["events"] = [*state["events"], {"no": state["event_no"], "seat": seat, "kind": kind, **extra}][-12:]

    def apply(self, state: dict, seat: int, move, rng: random.Random | None = None) -> Outcome:
        if state["result"]:
            raise InvalidMove("finished", "Oyun bitti.")
        word = normalize(move.get("word") if isinstance(move, dict) else None)
        if not word or len(word) < 3:
            raise InvalidMove("too_short", "En az 3 harfli bir kelime kur.")
        if not can_build(word, state["letters"]):
            raise InvalidMove("bad_letters", "Bu harflerle kurulamaz.")
        target = next((w for w in state["words"] if w["word"] == word), None)
        if target is not None:
            if target["by"] is not None:
                raise InvalidMove("taken" if target["by"] != seat else "already",
                                  "Rakibin bunu senden önce buldu." if target["by"] != seat else "Bunu zaten buldun.")
            target["by"] = seat
            state["scores"][seat] += len(word)
            self._event(state, seat, "found", word=word, points=len(word))
            if all(w["by"] is not None for w in state["words"]):
                return self._finish(state)
            return Outcome()
        every, _ = dictionary()
        if word not in every:
            raise InvalidMove("not_a_word", "Böyle bir kelime yok.")
        if word in state["bonus"][seat]:
            raise InvalidMove("already", "Bu bonus kelimeyi zaten buldun.")
        state["bonus"][seat] = [*state["bonus"][seat], word]
        state["scores"][seat] += BONUS_POINTS
        self._event(state, seat, "bonus", word=word, points=BONUS_POINTS)
        return Outcome()

    def _finish(self, state: dict) -> Outcome:
        a, b = state["scores"]
        winner = None if a == b else (0 if a > b else 1)
        state["result"] = {"scores": list(state["scores"]), "winner": winner,
                           "solution": [w["word"] for w in state["words"]]}
        return Outcome(True, winner, "win" if winner is not None else "draw")

    def on_timeout(self, state: dict) -> Outcome:
        """Süre doldu: kim önde ise kazanır (bulunamayan kelimeler sonuçta gösterilir)."""
        return self._finish(state)

    # Bot düşünme süresi: maç yöneticisinin süresi (0.7-1.8 sn) × bu çarpan → kolay ~16, orta ~11, zor ~7 sn'de bir kelime
    BOT_PACE = {"easy": 13.0, "normal": 9.0, "hard": 5.5}

    def bot_pace(self, state: dict) -> float:
        return self.BOT_PACE.get(state.get("bot_level"), 9.0)

    def bot_move(self, state: dict, seat: int, rng: random.Random):
        open_words = [w["word"] for w in state["words"] if w["by"] is None]
        # Kısa kelimeyi bulmak daha kolay: kısa olanlar daha çok seçilir
        weights = [1 / len(w) ** 2 for w in open_words]
        return {"word": rng.choices(open_words, weights=weights)[0]}

    def view(self, state: dict, seat: int | None) -> dict:
        over = state["result"] is not None
        words = []
        for w in state["words"]:
            shown = w["by"] is not None or over
            words.append({"row": w["row"], "col": w["col"], "dir": w["dir"], "length": len(w["word"]),
                          "by": w["by"], "word": w["word"] if shown else None})
        return {
            "letters": state["letters"], "words": words, "scores": state["scores"],
            "bonus_counts": [len(b) for b in state["bonus"]],
            "my_bonus": list(state["bonus"][seat]) if seat in (0, 1) else [],
            "events": state["events"], "result": state["result"], "turn_no": state["turn_no"],
        }

"""
İhaleli Batak (tekli, 4 kişi). Herkes kendi için oynar.

KARTLAR: 52 kart, numarası 0..51. Renk = numara // 13 (0 maça ♠, 1 kupa ♥, 2 karo ♦, 3 sinek ♣),
değer = numara % 13 + 2 (2..14; 11 vale, 12 kız, 13 papaz, 14 as). İstemci de aynı formülle okur.

EL AKIŞI:
  1) Dağıtım: herkese 13 kart (karıştırmayı sunucu yapar, güvenli şans kaynağıyla).
  2) İhale: dağıtanın sağındakinden başlar, sırayla en az 5, en çok 13 ya da "pas". Pas diyen bir daha
     giremez. Yalnızca bir kişi kalınca ihale onundur. Herkes pas derse dağıtan 5'ten almak zorundadır.
  3) Koz: ihaleyi alan kozu seçer ve ilk kartı o atar.
  4) Oyun (13 el). Kurallar:
     - Yerdeki rengi (ilk atılan kartın rengi) tutmak zorunludur; tutarken masadakinden büyük atabiliyorsan
       büyük atmak zorundasın (el kozlanmışsa renkten büyük atma zorunluluğu kalkar).
     - O renk yoksa koz atmak zorunludur; masada koz varsa onu geçebiliyorsan geçmek zorundasın.
     - Renk de koz da yoksa istediğini atarsın.
     - Koz "kırılmadan" (biri renk tutamayıp koz atmadan) kozla el açılamaz; elinde yalnızca koz varsa açılır.
     - Eli en büyük koz, koz yoksa yerdeki rengin en büyüğü alır; eli alan yeni eli açar.
PUAN: İhaleci ihalesini tuttursa aldığı el kadar artı, tutturamazsa ihale kadar eksi ("batar").
  Diğerleri aldıkları el kadar artı; hiç el alamayan ihale kadar eksi yazar (batak).
MAÇ: Lobide seçilen el sayısı oynanır (kısa 3 / uzun 7); en çok puanı olan kazanır (eşitlik berabere).
"""
import random

from app.games.base import CONTINUE, SECURE_RNG, GameEngine, InvalidMove, Outcome

SUITS = 4
MIN_BID, MAX_BID = 5, 13
SHORT_HANDS, LONG_HANDS = 3, 7
MAX_IDLE_TURNS = 3


def suit_of(card: int) -> int:
    return card // 13


def rank_of(card: int) -> int:
    return card % 13 + 2


def trick_winner(trick: list[dict], trump: int) -> int:
    """Eli kim aldı (trick: [{seat, card}, ...], ilk kart yerdeki renk)."""
    lead = suit_of(trick[0]["card"])
    trumps = [t for t in trick if suit_of(t["card"]) == trump]
    pool = trumps or [t for t in trick if suit_of(t["card"]) == lead]
    return max(pool, key=lambda t: rank_of(t["card"]))["seat"]


def legal_cards(hand: list[int], trick: list[dict], trump: int | None, trump_broken: bool) -> list[int]:
    """Batak kurallarına göre atılabilecek kartlar."""
    if not trick:
        if trump is None or trump_broken:
            return list(hand)
        non_trump = [c for c in hand if suit_of(c) != trump]
        return non_trump or list(hand)
    lead = suit_of(trick[0]["card"])
    same = [c for c in hand if suit_of(c) == lead]
    trumped = lead != trump and any(suit_of(t["card"]) == trump for t in trick)
    if same:
        if trumped:
            return same
        best = max(rank_of(t["card"]) for t in trick if suit_of(t["card"]) == lead)
        higher = [c for c in same if rank_of(c) > best]
        return higher or same
    trumps = [c for c in hand if suit_of(c) == trump]
    if trumps:
        on_table = [rank_of(t["card"]) for t in trick if suit_of(t["card"]) == trump]
        if on_table:
            higher = [c for c in trumps if rank_of(c) > max(on_table)]
            return higher or trumps
        return trumps
    return list(hand)


class Batak(GameEngine):
    name = "batak"
    title = "Batak"
    players = 4
    move_seconds = 20
    options = {"long": False}            # True: 7 el, False: 3 el

    def new_state(self, rng: random.Random) -> dict:
        state = {
            "dealer": 3, "hand_no": 0, "hands_total": SHORT_HANDS, "scores": [0] * 4,
            "idle": [0] * 4, "away": [], "bot_level": "normal", "turn_no": 0,
            "event_no": 0, "events": [], "history": [], "result": None, "last_trick": None,
        }
        self._deal(state, rng)
        return state

    def setup(self, state: dict, seats: int) -> None:
        state["hands_total"] = LONG_HANDS if state.get("long") else SHORT_HANDS

    # ── Dağıtım ──────────────────────────────────────────────────────────
    def _deal(self, state: dict, rng: random.Random) -> None:
        deck = list(range(52))
        rng.shuffle(deck)
        state["hands"] = [sorted(deck[i * 13:(i + 1) * 13], key=lambda c: (suit_of(c), rank_of(c))) for i in range(4)]
        state["dealer"] = (state["dealer"] + 1) % 4
        state["hand_no"] += 1
        state.update(
            phase="bid", turn=(state["dealer"] + 1) % 4, bids=[None] * 4, passed=[False] * 4,
            high_bid=0, bidder=None, trump=None, trump_broken=False, trick=[], tricks=[0] * 4, played=[],
        )
        state["turn_no"] += 1
        self._event(state, state["dealer"], "deal", hand=state["hand_no"])

    def to_move(self, state: dict) -> list[int]:
        return [] if state["result"] else [state["turn"]]

    def _event(self, state: dict, seat: int, kind: str, **extra) -> None:
        state["event_no"] = state.get("event_no", 0) + 1
        state["events"] = [*state["events"], {"no": state["event_no"], "seat": seat, "kind": kind, **extra}][-16:]

    # ── Hamle ────────────────────────────────────────────────────────────
    def apply(self, state: dict, seat: int, move, rng: random.Random | None = None) -> Outcome:
        rng = rng or SECURE_RNG
        if state["result"]:
            raise InvalidMove("finished", "Oyun bitti.")
        if seat != state["turn"]:
            raise InvalidMove("not_your_turn", "Sıra sende değil.")
        if not isinstance(move, dict):
            raise InvalidMove("invalid_move", "Geçersiz hamle.")
        kind = move.get("type")
        if state["phase"] == "bid" and kind == "bid":
            outcome = self._bid(state, seat, move.get("value"))
        elif state["phase"] == "trump" and kind == "trump":
            outcome = self._trump(state, seat, move.get("suit"))
        elif state["phase"] == "play" and kind == "play":
            outcome = self._play(state, seat, move.get("card"), rng)
        else:
            raise InvalidMove("wrong_phase", "Şu an bu hamle yapılamaz.")
        state["idle"][seat] = 0
        return outcome

    @staticmethod
    def _int(value) -> int | None:
        return value if isinstance(value, int) and not isinstance(value, bool) else None

    def _bid(self, state: dict, seat: int, value) -> Outcome:
        value = self._int(value)
        if value is None:
            raise InvalidMove("invalid_bid", "Geçersiz ihale.")
        if value != 0 and not (max(MIN_BID, state["high_bid"] + 1) <= value <= MAX_BID):
            raise InvalidMove("invalid_bid", f"İhale en az {max(MIN_BID, state['high_bid'] + 1)} olmalı.")
        state["bids"][seat] = value
        if value == 0:
            state["passed"][seat] = True
            self._event(state, seat, "pass")
        else:
            state["high_bid"], state["bidder"] = value, seat
            self._event(state, seat, "bid", value=value)
        active = [s for s in range(4) if not state["passed"][s]]
        if state["bidder"] is not None and (active == [state["bidder"]] or state["high_bid"] == MAX_BID):
            return self._bidding_done(state)
        if not active:
            # Herkes pas dedi: dağıtan 5'ten almak zorunda
            state["bidder"], state["high_bid"] = state["dealer"], MIN_BID
            state["bids"][state["dealer"]] = MIN_BID
            self._event(state, state["dealer"], "forced", value=MIN_BID)
            return self._bidding_done(state)
        nxt = (seat + 1) % 4
        while state["passed"][nxt]:
            nxt = (nxt + 1) % 4
        state["turn"] = nxt
        state["turn_no"] += 1
        return CONTINUE

    def _bidding_done(self, state: dict) -> Outcome:
        state["phase"] = "trump"
        state["turn"] = state["bidder"]
        state["turn_no"] += 1
        return CONTINUE

    def _trump(self, state: dict, seat: int, suit) -> Outcome:
        suit = self._int(suit)
        if suit is None or not 0 <= suit < SUITS:
            raise InvalidMove("invalid_trump", "Geçersiz koz.")
        state["trump"] = suit
        state["phase"] = "play"
        state["turn_no"] += 1
        self._event(state, seat, "trump", suit=suit)
        return CONTINUE

    def legal(self, state: dict, seat: int) -> list[int]:
        return legal_cards(state["hands"][seat], state["trick"], state["trump"], state["trump_broken"])

    def _play(self, state: dict, seat: int, card, rng: random.Random) -> Outcome:
        card = self._int(card)
        if card is None or card not in self.legal(state, seat):
            raise InvalidMove("illegal_card", "Bu kart şu an atılamaz.")
        state["hands"][seat].remove(card)
        if state["trick"] and suit_of(card) == state["trump"] and suit_of(state["trick"][0]["card"]) != state["trump"]:
            state["trump_broken"] = True
        if not state["trick"] and suit_of(card) == state["trump"]:
            state["trump_broken"] = True
        state["trick"].append({"seat": seat, "card": card})
        state["played"].append(card)
        state["turn_no"] += 1
        if len(state["trick"]) < 4:
            state["turn"] = (seat + 1) % 4
            return CONTINUE
        winner = trick_winner(state["trick"], state["trump"])
        state["tricks"][winner] += 1
        state["last_trick"] = {"cards": state["trick"], "winner": winner, "no": sum(state["tricks"])}
        state["trick"] = []
        state["turn"] = winner
        if sum(state["tricks"]) == 13:
            return self._score_hand(state, rng)
        return CONTINUE

    def _score_hand(self, state: dict, rng: random.Random) -> Outcome:
        bid, bidder = state["high_bid"], state["bidder"]
        gains = []
        for s in range(4):
            taken = state["tricks"][s]
            if s == bidder:
                gains.append(taken if taken >= bid else -bid)
            else:
                gains.append(taken if taken else -bid)
        state["scores"] = [a + b for a, b in zip(state["scores"], gains, strict=True)]
        summary = {"hand": state["hand_no"], "bidder": bidder, "bid": bid, "trump": state["trump"],
                   "tricks": list(state["tricks"]), "gains": gains, "made": state["tricks"][bidder] >= bid}
        state["history"] = [*state["history"], summary]
        self._event(state, bidder, "hand_over", made=summary["made"])
        if state["hand_no"] >= state["hands_total"]:
            best = max(state["scores"])
            leaders = [s for s in range(4) if state["scores"][s] == best]
            winner = leaders[0] if len(leaders) == 1 else None
            state["result"] = {"scores": list(state["scores"]), "winner": winner}
            state["phase"] = "over"
            return Outcome(True, winner, "win" if winner is not None else "draw")
        self._deal(state, rng)
        return CONTINUE

    # ── Süre ─────────────────────────────────────────────────────────────
    def on_timeout(self, state: dict) -> Outcome:
        """Süre doldu: oyuncunun yerine oynanır (ihalede pas, kozda en uzun renk, oyunda botun kartı).
        Üst üste MAX_IDLE_TURNS kez olursa `away`: maç yöneticisi yerine bot oturtur."""
        seat = state["turn"]
        idle = state["idle"][seat] + 1
        move = {"type": "bid", "value": 0} if state["phase"] == "bid" else self.bot_move(state, seat, SECURE_RNG)
        outcome = self.apply(state, seat, move, SECURE_RNG)
        if not outcome.finished:
            state["idle"][seat] = idle
            if idle >= MAX_IDLE_TURNS and seat not in state["away"]:
                state["away"] = [*state["away"], seat]
        state["auto"] = {"seat": seat, "no": state["turn_no"]}
        return outcome

    def abandoned(self, state: dict) -> list[int]:
        return list(state.get("away", []))

    def bot_pace(self, state: dict) -> float:
        return 0.7 if state["phase"] == "play" else 1.0

    # ── Görünüm ──────────────────────────────────────────────────────────
    def view(self, state: dict, seat: int | None) -> dict:
        keys = ("dealer", "hand_no", "hands_total", "scores", "phase", "turn", "turn_no", "bids", "passed", "high_bid",
                "bidder", "trump", "trump_broken", "trick", "tricks", "last_trick", "history", "events", "result", "away")
        out = {k: state[k] for k in keys}
        out["hand_counts"] = [len(h) for h in state["hands"]]
        out["auto"] = state.get("auto")
        if seat is not None and 0 <= seat < 4:
            out["hand"] = list(state["hands"][seat])
            out["legal"] = self.legal(state, seat) if state["phase"] == "play" and seat == state["turn"] and not state["result"] else []
            out["min_bid"] = max(MIN_BID, state["high_bid"] + 1)
        return out

    # ── Bot ──────────────────────────────────────────────────────────────
    # İhale: elin kaç el alacağı tahmin edilir (as 1, papaz 0.8, kız 0.45; kozlanacak uzun renk her fazla
    # kartı için 0.85). Tahmin bir sonraki ihaleyi karşılıyorsa yükseltir. Koz: en uzun ve en güçlü renk.
    # Oyun: elde kalan en büyük kartı (kimsede daha büyüğü kalmamış) varsa onunla açar, yoksa en uzun
    # rengin küçüğüyle; eli alabiliyorsa (son oynayan değilse) alabildiği en küçükle, alamıyorsa en küçükle.
    BOT_NOISE = {"easy": 1.6, "normal": 0.6, "hard": 0.0}

    @staticmethod
    def estimate(hand: list[int], trump: int | None = None) -> float:
        total = 0.0
        best_long = 0.0
        for suit in range(SUITS):
            cards = [rank_of(c) for c in hand if suit_of(c) == suit]
            n = len(cards)
            total += (14 in cards) + 0.8 * (13 in cards and n >= 2) + 0.45 * (12 in cards and n >= 3)
            long_bonus = max(0, n - 4) * 0.85 + (0.4 * sum(r >= 11 for r in cards) if n >= 4 else 0)
            if trump is None:
                best_long = max(best_long, long_bonus)
            elif suit == trump:
                best_long = long_bonus
        return total + best_long

    @staticmethod
    def best_suit(hand: list[int]) -> int:
        def strength(suit):
            cards = [rank_of(c) for c in hand if suit_of(c) == suit]
            return len(cards) * 2 + sum(max(0, r - 9) for r in cards) * 0.5
        return max(range(SUITS), key=strength)

    def bot_move(self, state: dict, seat: int, rng: random.Random):
        hand = state["hands"][seat]
        if state["phase"] == "bid":
            noise = self.BOT_NOISE.get(state.get("bot_level"), 0.6)
            guess = self.estimate(hand) + rng.uniform(-noise, noise)
            need = max(MIN_BID, state["high_bid"] + 1)
            return {"type": "bid", "value": need if guess >= need and need <= MAX_BID else 0}
        if state["phase"] == "trump":
            return {"type": "trump", "suit": self.best_suit(hand)}
        legal = self.legal(state, seat)
        trump = state["trump"]
        trick = state["trick"]
        if not trick:
            played = set(state["played"])
            # Kimsede daha büyüğü kalmayan kart (renkte en büyük kalan) varsa onunla aç
            for card in sorted(legal, key=rank_of, reverse=True):
                higher = [c for c in range(suit_of(card) * 13, suit_of(card) * 13 + 13)
                          if rank_of(c) > rank_of(card) and c not in played and c not in hand]
                if not higher and suit_of(card) != trump:
                    return {"type": "play", "card": card}
            counts = {s: sum(suit_of(c) == s for c in legal) for s in range(SUITS)}
            longest = max((c for c in legal), key=lambda c: (counts[suit_of(c)], -rank_of(c)))
            low = min((c for c in legal if suit_of(c) == suit_of(longest)), key=rank_of)
            return {"type": "play", "card": low}
        winners = [c for c in legal if trick_winner([*trick, {"seat": seat, "card": c}], trump) == seat]
        if winners:
            # En küçük kazanan kart (sonuncu değilsek biraz daha güvenli: en büyük kazananla)
            last = len(trick) == 3
            pick = min(winners, key=lambda c: (suit_of(c) == trump, rank_of(c))) if last \
                else max(winners, key=lambda c: (suit_of(c) != trump, rank_of(c)))
            return {"type": "play", "card": pick}
        return {"type": "play", "card": min(legal, key=lambda c: (suit_of(c) == trump, rank_of(c)))}

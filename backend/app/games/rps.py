"""
Taş-Kağıt-Makas: iki oyuncu aynı anda seçer, üç turdan ikisini alan kazanır.

GİZLİLİK: Seçim, iki oyuncu da seçene kadar rakibe gösterilmez (`view`); yoksa ikinci seçen rakibin
seçimini görüp kazanırdı.
"""
import random

from app.games.base import CONTINUE, GameEngine, InvalidMove, Outcome

CHOICES = ("rock", "paper", "scissors")
BEATS = {"rock": "scissors", "paper": "rock", "scissors": "paper"}   # anahtar, değeri yener
WINS_NEEDED = 2
MAX_ROUNDS = 9                     # sürekli berabere kalırsa oyun sonsuza gitmesin


class RockPaperScissors(GameEngine):
    name = "rps"
    title = "Taş Kağıt Makas"
    players = 2
    move_seconds = 20

    def new_state(self, rng: random.Random) -> dict:
        return {"scores": [0, 0], "choices": [None, None], "last_round": None, "round": 1}

    def to_move(self, state: dict) -> list[int]:
        return [i for i, choice in enumerate(state["choices"]) if choice is None]

    def apply(self, state: dict, seat: int, move, rng: random.Random | None = None) -> Outcome:
        if move not in CHOICES:
            raise InvalidMove("invalid_move", "Geçersiz seçim.")
        if state["choices"][seat] is not None:
            raise InvalidMove("already_chosen", "Bu turda seçimini yaptın.")
        state["choices"][seat] = move
        if None in state["choices"]:
            return CONTINUE
        first, second = state["choices"]
        round_winner = None if first == second else (0 if BEATS[first] == second else 1)
        if round_winner is not None:
            state["scores"][round_winner] += 1
        state["last_round"] = {"choices": [first, second], "winner": round_winner}
        state["choices"] = [None, None]
        state["round"] += 1
        best = max(state["scores"])
        if best >= WINS_NEEDED:
            return Outcome(True, state["scores"].index(best), "win")
        if state["round"] > MAX_ROUNDS:
            a, b = state["scores"]
            return Outcome(True, None if a == b else (0 if a > b else 1), "draw" if a == b else "win")
        return CONTINUE

    def on_timeout(self, state: dict) -> Outcome:
        missing = self.to_move(state)
        # İkisi de seçmediyse berabere; biri seçmediyse o kaybeder
        return Outcome(True, None if len(missing) == 2 else 1 - missing[0], "forfeit")

    def view(self, state: dict, seat: int | None) -> dict:
        out = {k: v for k, v in state.items() if k != "choices"}
        out["chosen"] = [c is not None for c in state["choices"]]
        # Oyuncu kendi seçimini görür, rakibinkini görmez
        out["my_choice"] = state["choices"][seat] if seat is not None else None
        return out

    def bot_move(self, state: dict, seat: int, rng: random.Random) -> str:
        return rng.choice(CHOICES)

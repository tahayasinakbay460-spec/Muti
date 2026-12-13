"""
Ludo: çıkış, yeme, güvenli kare, bitişe tam sayı, üç 6, sıra geçme, bot-bot maç, iki kişilik masa.
Ayrıca bütün oyun motorlarının yalnızca güvenli şans kaynağını kullandığı denetlenir.
"""
import pathlib
import random
import re

import pytest

from app.games import ENGINES, InvalidMove
from app.games.ludo import FINISH, SAFE_SQUARES, Ludo, square_of
from app.realtime.play import play
from tests.test_api import new_guest, receive_until, wait_until_registered
from tests.test_play import token_of

engine = Ludo()


class Dice(random.Random):
    """Sırayla verilen zarları atan sahte zar (testte sonucu biz seçeriz)."""

    def __init__(self, *rolls: int):
        super().__init__(0)
        self.rolls = list(rolls)

    def randint(self, a, b):
        return self.rolls.pop(0)


def board(seats: int = 4, **extra) -> dict:
    state = engine.new_state(random.Random(0))
    engine.setup(state, seats)
    state.update(extra)
    return state


def test_piece_leaves_home_only_with_six():
    state = board()
    engine.apply(state, 0, "roll", Dice(3))
    assert state["turn"] == 1 and state["pieces"][0] == [-1] * 4          # oynanacak taş yok: sıra geçti
    state = board()
    engine.apply(state, 0, "roll", Dice(6))
    # Sunucu taşı kendisi oynatmaz: oyuncu seçer; 6 attığı için yine atar
    assert state["phase"] == "move" and state["pieces"][0] == [-1] * 4
    engine.apply(state, 0, {"piece": 2})
    assert state["pieces"][0].count(0) == 1 and state["turn"] == 0 and state["phase"] == "roll"


def test_choose_piece_and_capture_sends_home_with_extra_roll():
    state = board()
    state["pieces"][0] = [5, 10, -1, -1]
    # Sarı (renk 1) taşı gerçek kare 14'te (sarının 1. adımı, güvenli değil); yeşilin 10. adımdaki taşı 4 ile oraya gelir
    state["pieces"][1] = [1, -1, -1, -1]
    engine.apply(state, 0, "roll", Dice(4))
    assert state["phase"] == "move"
    with pytest.raises(InvalidMove):
        engine.apply(state, 1, {"piece": 0})                               # sıra onda değil
    with pytest.raises(InvalidMove):
        engine.apply(state, 0, {"piece": 2})                               # evdeki taş 4 ile çıkmaz
    engine.apply(state, 0, {"piece": 1})
    assert state["pieces"][0][1] == 14 and state["pieces"][1][0] == -1   # yendi
    assert state["turn"] == 0 and state["phase"] == "roll"                # yiyen yine atar
    assert state["last"]["captured"] == [[1, 0]]


def test_no_capture_on_safe_square():
    state = board()
    state["pieces"][0] = [5, 9, -1, -1]
    state["pieces"][1] = [-1, -1, -1, -1]
    star = square_of(0, 8)
    assert star in SAFE_SQUARES
    # Mavi (renk 2) taşını yeşilin 8. adım karesine koy: kare 8 = mavinin (8 - 26) % 52 = 34. adımı
    state["pieces"][2] = [34, -1, -1, -1]
    assert square_of(2, 34) == star
    engine.apply(state, 0, "roll", Dice(3))
    engine.apply(state, 0, {"piece": 0})
    assert state["pieces"][0][0] == 8 and state["pieces"][2][0] == 34    # güvenli karede yeme yok


def test_exact_roll_to_finish_and_extra_turn():
    state = board()
    state["pieces"][0] = [54, FINISH, FINISH, FINISH]
    engine.apply(state, 0, "roll", Dice(5))                                # 59 olur: oynanmaz, sıra geçer
    assert state["pieces"][0][0] == 54 and state["turn"] == 1
    state = board(turn=0)
    state["pieces"][0] = [54, 30, FINISH, FINISH]
    engine.apply(state, 0, "roll", Dice(2))
    engine.apply(state, 0, {"piece": 0})
    assert state["pieces"][0][0] == FINISH and state["turn"] == 0          # bitiren yine atar


def test_last_piece_home_wins():
    state = board()
    state["pieces"][0] = [53, FINISH, FINISH, FINISH]
    assert not engine.apply(state, 0, "roll", Dice(3)).finished           # tek taş kalsa da oyuncu oynatır
    assert state["phase"] == "move" and state["pieces"][0][0] == 53
    outcome = engine.apply(state, 0, {"piece": 0})
    assert outcome.finished and outcome.winner == 0
    assert state["result"]["winner"] == 0


def test_third_six_burns():
    state = board()
    state["pieces"][0] = [10, 20, -1, -1]
    engine.apply(state, 0, "roll", Dice(6))
    engine.apply(state, 0, {"piece": 0})
    engine.apply(state, 0, "roll", Dice(6))
    engine.apply(state, 0, {"piece": 0})
    engine.apply(state, 0, "roll", Dice(6))
    assert state["turn"] == 1 and state["pieces"][0][:2] == [22, 20]       # üçüncü 6 oynanmadı


def test_duo_table_uses_opposite_colors():
    state = board(2)
    assert state["colors"] == [0, 2] and len(state["pieces"]) == 2
    engine.apply(state, 0, "roll", Dice(2))
    assert state["turn"] == 1
    engine.apply(state, 1, "roll", Dice(2))
    assert state["turn"] == 0


def test_timeout_only_passes_turn_then_marks_away():
    state = board()
    state["pieces"][0] = [5, 10, -1, -1]
    engine.apply(state, 0, "roll", Dice(4))
    engine.on_timeout(state)
    assert state["pieces"][0] == [5, 10, -1, -1] and state["turn"] == 1 and state["phase"] == "roll"
    assert engine.abandoned(state) == []
    for _ in range(2):
        state["turn"] = 0
        state["phase"] = "roll"
        engine.on_timeout(state)
    assert 0 in engine.abandoned(state)


def test_bot_vs_bot_finishes():
    rng = random.Random(7)
    for level in ("easy", "normal", "hard"):
        state = board(bot_level=level)
        for _ in range(5000):
            seat = engine.to_move(state)[0]
            if engine.apply(state, seat, engine.bot_move(state, seat, rng), rng).finished:
                break
        assert state["result"] is not None
        assert all(step <= FINISH for pieces in state["pieces"] for step in pieces)


def test_view_lists_legal_pieces_for_mover_only():
    state = board()
    state["pieces"][0] = [5, 10, -1, -1]
    engine.apply(state, 0, "roll", Dice(2))
    assert engine.view(state, 0)["legal"] == [0, 1]
    assert engine.view(state, 1)["legal"] == []


def test_engines_use_only_secure_randomness():
    """Oyun motorları sıradan (tahmin edilebilir) random kullanmaz: şans yalnızca SECURE_RNG'den."""
    folder = pathlib.Path(__file__).resolve().parents[1] / "app" / "games"
    weak = re.compile(r"random\.(Random\(|random\(|randint\(|choice\(|shuffle\(|uniform\(|sample\(|randrange\()")
    for path in folder.rglob("*.py"):
        assert not weak.search(path.read_text(encoding="utf-8")), path.name
    assert "ludo" in ENGINES


@pytest.fixture
def fast_tables(client):
    def configure():
        play.reset()
        play.bot_think = (0.01, 0.02)
        play.group_fill = 0.3
    client.portal.call(configure)
    yield
    client.portal.call(play.reset)


def test_duo_option_matches_two_players(client, fast_tables):
    a, b = new_guest(client), new_guest(client)
    with client.websocket_connect(f"/ws/me?token={token_of(a)}") as sa, \
            client.websocket_connect(f"/ws/me?token={token_of(b)}") as sb:
        wait_until_registered(sa)
        wait_until_registered(sb)
        sa.send_json({"event": "play:queue", "payload": {"game": "ludo", "options": {"duo": True}}})
        assert receive_until(sa, "play:queued")["need"] == 2
        sb.send_json({"event": "play:queue", "payload": {"game": "ludo", "options": {"duo": True}}})
        started = receive_until(sa, "play:state")
        assert len(started["players"]) == 2 and not any(p.get("is_bot") for p in started["players"])
        assert started["state"]["colors"] == [0, 2]


def test_bot_mode_fills_four_seats(client, fast_tables):
    a = new_guest(client)
    with client.websocket_connect(f"/ws/me?token={token_of(a)}") as sa:
        wait_until_registered(sa)
        sa.send_json({"event": "play:queue", "payload": {"game": "ludo", "mode": "bot"}})
        started = receive_until(sa, "play:state")
        assert len(started["players"]) == 4 and sum(p.get("is_bot", False) for p in started["players"]) == 3

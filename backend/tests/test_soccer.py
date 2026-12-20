"""
Parmak Futbolu: fizik (gol, kenar, direk), kurallar (sıra, gol sonrası diziliş, kazanan, vuruş sınırı, süre)
ve bota karşı maçın WebSocket üzerinden başlaması.
"""
import math
import random

import pytest

from app.games import ENGINES, InvalidMove
from app.games.soccer import GOALS_TO_WIN, MAX_TURNS, kickoff
from app.games.soccer_physics import BALL, GOAL_DEPTH, GOAL_L, GOAL_R, H, RB, RP, W, simulate
from tests.test_api import new_guest, receive_until
from tests.test_play import token_of, wait_until_registered

ENGINE = ENGINES["soccer"]


def clear_field() -> list:
    """Bütün pullar kenarda, ortada yalnızca top: tek bir pulla denemek için."""
    bodies = [[70 if i < 5 else W - 70, 160 + (i % 5) * 145 + (0 if i < 5 else 760)] for i in range(10)]
    return [*bodies, [W / 2, H / 2]]


def test_straight_shot_scores_in_the_top_goal():
    bodies = clear_field()
    bodies[0] = [W / 2, H / 2 + 200]               # topun tam arkasında, yukarı vuracak
    sim = simulate(bodies, 0, 5200, -math.pi / 2)
    assert sim["goal"] == "top" and sim["touched"]
    assert any(e[1] == "kick" for e in sim["events"]) and any(e[1] == "goal" for e in sim["events"])
    assert len(sim["frames"]) == len(sim["times"]) and sim["times"] == sorted(sim["times"])


def test_ball_settles_inside_the_net_after_a_goal():
    bodies = clear_field()
    bodies[0] = [W / 2, H / 2 + 200]
    sim = simulate(bodies, 0, 3900, -math.pi / 2)
    assert sim["goal"] == "top"
    goal_frame = next(e[0] for e in sim["events"] if e[1] == "goal")
    assert len(sim["frames"]) > goal_frame + 5                  # gol anında donmaz, ağa giriş oynatılır
    for frame in sim["frames"][goal_frame:]:
        x, y = frame[BALL * 2], frame[BALL * 2 + 1]
        assert GOAL_L + RB <= x <= GOAL_R - RB and -(GOAL_DEPTH - RB) <= y <= -RB


def test_wide_shot_bounces_off_the_wall_and_no_goal():
    bodies = clear_field()
    bodies[0] = [189, H / 2 + 200]
    bodies[BALL] = [189, H / 2]
    sim = simulate(bodies, 0, 5200, -math.pi / 2)
    assert sim["goal"] is None
    assert any(e[1] == "wall" for e in sim["events"])
    x, y = sim["bodies"][BALL]
    assert RB - 0.1 <= x <= W - RB + 0.1 and RB - 0.1 <= y <= H - RB + 0.1


def test_pieces_cannot_enter_the_goal():
    bodies = clear_field()
    bodies[BALL] = [80, 80]
    bodies[0] = [W / 2, 300]
    sim = simulate(bodies, 0, 5200, -math.pi / 2)
    assert sim["goal"] is None and sim["bodies"][0][1] >= RP - 0.1
    assert GOAL_L < sim["bodies"][0][0] < GOAL_R


def test_turns_goals_and_reset():
    state = ENGINE.new_state(random.Random(1))
    state["turn"] = 0
    with pytest.raises(InvalidMove):
        ENGINE.apply(state, 1, {"piece": 0, "angle": 0, "power": 1})
    for bad in ({"piece": 5, "angle": 0, "power": 1}, {"piece": True, "angle": 0, "power": 1}, {"piece": 0, "angle": "x"}, "x"):
        with pytest.raises(InvalidMove):
            ENGINE.apply(state, 0, bad)
    # Gol: topu orta saha pulunun önüne koy, dümdüz yukarı vur
    state["bodies"] = clear_field()
    state["bodies"][3] = [W / 2, H / 2 + 200]
    outcome = ENGINE.apply(state, 0, {"piece": 3, "angle": -math.pi / 2, "power": 1})
    assert not outcome.finished and state["score"] == [1, 0] and state["shot"]["goal"] == 0
    assert state["bodies"] == kickoff() and state["turn"] == 1          # golü yiyen başlar
    assert ENGINE.extra_seconds(state) > state["shot"]["seconds"]
    view = ENGINE.view(state, 1)
    assert view["field"]["w"] == W and view["goals_to_win"] == GOALS_TO_WIN


def test_own_goal_counts_for_the_rival_and_win():
    state = ENGINE.new_state(random.Random(2))
    state["turn"], state["score"] = 0, [0, GOALS_TO_WIN - 1]
    state["bodies"] = clear_field()
    state["bodies"][1] = [W / 2, H / 2 - 200]       # topun üstünde, aşağı (kendi kalesine) vuracak
    outcome = ENGINE.apply(state, 0, {"piece": 1, "angle": math.pi / 2, "power": 1})
    assert outcome.finished and outcome.winner == 1 and state["shot"]["own_goal"]
    assert ENGINE.to_move(state) == []


def test_turn_limit_and_timeouts():
    state = ENGINE.new_state(random.Random(3))
    state["turn"], state["shot_no"], state["score"] = 0, MAX_TURNS - 1, [1, 1]
    outcome = ENGINE.apply(state, 0, {"piece": 0, "angle": 0, "power": 0.05})
    assert outcome.finished and outcome.winner is None and outcome.reason == "draw"
    state = ENGINE.new_state(random.Random(4))
    state["turn"] = 0
    assert not ENGINE.on_timeout(state).finished and state["turn"] == 1
    for _ in range(3):                         # sıra iki oyuncu arasında gidip gelir; 0. oyuncu 3. kez kaçırınca biter
        ENGINE.on_timeout(state)
    final = ENGINE.on_timeout(state)
    assert final.finished and final.reason == "forfeit"


def test_bots_play_a_whole_match():
    rng = random.Random(7)
    state = ENGINE.new_state(rng)
    for _ in range(MAX_TURNS + 1):
        if ENGINE.to_move(state) == []:
            break
        seat = state["turn"]
        ENGINE.apply(state, seat, ENGINE.bot_move(state, seat, rng))
    assert state["result"] is not None


def test_bot_match_starts_over_websocket(client):
    guest = new_guest(client)
    with client.websocket_connect(f"/ws/me?token={token_of(guest)}") as ws:
        wait_until_registered(ws)
        ws.send_json({"event": "play:queue", "payload": {"game": "soccer", "mode": "bot"}})
        match = receive_until(ws, "play:state")
        assert match["game"] == "soccer" and match["status"] == "playing"
        assert len(match["state"]["bodies"]) == 11 and match["players"][1 - match["me"]]["is_bot"]

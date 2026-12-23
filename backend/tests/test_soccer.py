"""
Parmak Futbolu: fizik (gol, kenar, direk), kurallar (sıra, gol sonrası diziliş, kazanan, vuruş sınırı, süre)
ve bota karşı maçın WebSocket üzerinden başlaması.
"""
import json
import math
import random
import re
from pathlib import Path

import pytest

from app.games import ENGINES, InvalidMove
from app.games.soccer import GOALS_TO_WIN, MAX_TURNS, kickoff
from app.games.soccer_formations import PRESETS, clean_formation, place
from app.games.soccer_physics import BALL, GOAL_DEPTH, GOAL_L, GOAL_R, H, RB, RP, W, shot_speed, simulate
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
    state["bodies"], state["kickoff"] = clear_field(), False
    state["bodies"][3] = [W / 2, H / 2 + 200]
    outcome = ENGINE.apply(state, 0, {"piece": 3, "angle": -math.pi / 2, "power": 1})
    assert not outcome.finished and state["score"] == [1, 0] and state["shot"]["goal"] == 0
    assert state["bodies"] == kickoff(state["formations"]) and state["turn"] == 1          # golü yiyen başlar
    assert state["kickoff"]                                   # yeni santra: kaleler yine kapalı
    assert ENGINE.extra_seconds(state) > state["shot"]["seconds"]
    view = ENGINE.view(state, 1)
    assert view["field"]["w"] == W and view["goals_to_win"] == GOALS_TO_WIN


def test_own_goal_counts_for_the_rival_and_win():
    state = ENGINE.new_state(random.Random(2))
    state["turn"], state["score"] = 0, [0, GOALS_TO_WIN - 1]
    state["bodies"], state["kickoff"] = clear_field(), False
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


# ── Diziliş ──────────────────────────────────────────────────────────────────
MINE = [[500, 80], [100, 200], [900, 200], [300, 500], [700, 500]]


def test_presets_are_valid_and_match_the_frontend():
    for spots in PRESETS.values():
        clean_formation([list(s) for s in spots])
    source = (Path(__file__).parents[2] / "frontend/js/games/soccer-formation.js").read_text(encoding="utf-8")
    found = {key: json.loads(spots) for key, spots in re.findall(r"id: '(\w+)'.*?spots: (\[\[.*?\]\])", source)}
    assert found == {key: [list(s) for s in spots] for key, spots in PRESETS.items()}


@pytest.mark.parametrize("bad", [
    None, "box", MINE[:4], [*MINE[:4], [700]], [*MINE[:4], [700, "5"]], [*MINE[:4], [True, 500]],
    [*MINE[:4], [math.nan, 500]], [*MINE[:4], [700, 1200]], [*MINE[:4], [10, 500]],      # rakip yarı, saha dışı
    [*MINE[:4], [310, 510]], [*MINE[:4], [500, 700]],                                    # üst üste, topun dibinde
    [[300, 100], [500, 100], [700, 100], [300, 500], [700, 500]],                        # kaleye duvar
])
def test_bad_formations_are_rejected(bad):
    with pytest.raises(InvalidMove):
        clean_formation(bad)
    state = ENGINE.new_state(random.Random(5))
    before = [list(b) for b in state["bodies"]]
    ENGINE.prepare(state, 0, bad)                   # maç başında bozuk diziliş yok sayılır, maç yine başlar
    assert state["bodies"] == before


def test_formation_change_waits_for_the_next_kickoff_and_stays_hidden():
    state = ENGINE.new_state(random.Random(6))
    ENGINE.prepare(state, 0, MINE)
    assert state["bodies"][:5] == place(MINE, 0)
    state["turn"] = 0
    before = [list(b) for b in state["bodies"]]
    ENGINE.apply(state, 1, {"formation": MINE})     # sırası olmayan da değiştirebilir
    assert state["turn"] == 0 and state["shot_no"] == 0 and state["bodies"] == before
    assert "formations" not in ENGINE.view(state, 0)
    state["bodies"], state["kickoff"] = clear_field(), False
    state["bodies"][3] = [W / 2, H / 2 + 200]
    ENGINE.apply(state, 0, {"piece": 3, "angle": -math.pi / 2, "power": 1})
    assert state["score"] == [1, 0] and state["bodies"][5:10] == place(MINE, 1)


def test_goals_are_closed_for_the_kickoff_shot_only():
    """Şikâyet: "direkt gol oluyor". Ortadaki ikiliden topa dümdüz vuruş iki savunmacıdan sekip hep giriyordu."""
    box = [list(s) for s in PRESETS["box"]]
    bodies = kickoff([box, box])
    angle = math.atan2(H / 2 - bodies[1][1], W / 2 - bodies[1][0])
    assert simulate(bodies, 1, shot_speed(1.0), angle)["goal"] == "top"            # kale açık olsaydı gol
    state = ENGINE.new_state(random.Random(8))
    state["formations"], state["bodies"], state["turn"] = [box, box], bodies, 0
    ENGINE.apply(state, 0, {"piece": 1, "angle": angle, "power": 1})
    assert state["score"] == [0, 0] and state["shot"]["kickoff"] and not state["kickoff"]
    assert all(RB - 0.1 <= frame[BALL * 2 + 1] <= H - RB + 0.1 for frame in state["shot"]["frames"][-1:])


def test_formation_comes_with_the_queue_and_changes_mid_match(client):
    guest = new_guest(client)
    with client.websocket_connect(f"/ws/me?token={token_of(guest)}") as ws:
        wait_until_registered(ws)
        ws.send_json({"event": "play:queue", "payload": {"game": "soccer", "mode": "bot", "setup": MINE}})
        match = receive_until(ws, "play:state")
        me = match["me"]
        assert match["state"]["bodies"][me * 5:me * 5 + 5] == place(MINE, me)
        ws.send_json({"event": "play:move", "payload": {"move": {"formation": MINE[:3]}}})
        assert receive_until(ws, "play:error")["code"] == "bad_formation"

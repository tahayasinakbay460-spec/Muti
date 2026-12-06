"""
8 Top Bilardo: diziliş, fizik (toplar masadan çıkmaz, durur), faul + top elde, grup alma,
erken 8 = kayıp, grubunu bitirip 8 = kazanç, süre, bot-bot maç, hızlı oyun eşleşmesi.
"""
import math
import random

import pytest

from app.games import ENGINES, InvalidMove
from app.games.billiards import HEAD_X, Billiards, free_spot, rack
from app.games.billiards_physics import H, R, W, simulate
from app.realtime.play import play
from tests.test_api import new_guest, receive_until, wait_until_registered
from tests.test_play import token_of

engine = Billiards()


def table(**balls):
    """Yalnızca verilen toplar masada: table(b0=(x, y), b1=(x, y), ...)."""
    out = [None] * 16
    for name, pos in balls.items():
        out[int(name[1:])] = [float(pos[0]), float(pos[1])]
    return out


def state_with(balls, phase="play", groups=(None, None), turn=0):
    state = engine.new_state(random.Random(1))
    state.update(balls=balls, phase=phase, groups=list(groups), turn=turn, ball_in_hand=False, kitchen=False)
    return state


def aim(state, a, b):
    pa, pb = state["balls"][a], state["balls"][b]
    return math.atan2(pb[1] - pa[1], pb[0] - pa[0])


def test_rack_has_all_balls_without_overlap():
    balls = rack(random.Random(3))
    assert all(b is not None for b in balls)
    for i in range(16):
        for j in range(i + 1, 16):
            assert math.dist(balls[i], balls[j]) >= 2 * R
    third_row_middle = sorted(range(1, 16), key=lambda b: (balls[b][0], balls[b][1]))[4]
    assert third_row_middle == 8


def test_break_physics_stays_on_table_and_stops():
    balls = rack(random.Random(4))
    sim = simulate(balls, 7600, 0.0)
    assert sim["first_hit"] is not None and sim["frames"]
    for b in sim["balls"]:
        if b is not None:
            assert R - 1 <= b[0] <= W - R + 1 and R - 1 <= b[1] <= H - R + 1
    assert sim["seconds"] < 16
    # Kare biçimi: 16 top × (x, y)
    assert all(len(f) == 32 for f in sim["frames"])


def test_straight_shot_pockets_and_shooter_continues():
    state = state_with(table(b0=(W - 600, H - 300), b3=(W - 300, H - 150), b9=(400, 400)))
    angle = math.atan2(H - (H - 150), W - (W - 300))       # 3 numara köşe cebi doğrultusunda
    cue = state["balls"][0]
    state["balls"][0] = [W - 300 - math.cos(angle) * 300, H - 150 - math.sin(angle) * 300]
    assert cue
    engine.apply(state, 0, {"angle": angle, "power": 0.4})
    assert 3 in state["shot"]["pocketed"]
    assert state["groups"] == ["solid", "stripe"] and state["turn"] == 0


def test_scratch_is_foul_and_gives_ball_in_hand():
    state = state_with(table(b0=(200, 200), b1=(1200, 600), b9=(1500, 900)))
    engine.apply(state, 0, {"angle": math.atan2(-200, -200), "power": 0.5})
    assert state["shot"]["foul"] == "Beyaz top cebe girdi"
    assert state["turn"] == 1 and state["ball_in_hand"] and state["balls"][0] is None
    with pytest.raises(InvalidMove):
        engine.apply(state, 1, {"angle": 0, "power": 0.5})              # beyaz yerine konmadan vurulmaz
    with pytest.raises(InvalidMove):
        engine.apply(state, 1, {"angle": 0, "power": 0.5, "cue": [1200, 600]})   # topun üstüne konmaz
    engine.apply(state, 1, {"angle": 0, "power": 0.3, "cue": [600, 600]})
    assert state["balls"][0] is not None


def test_wrong_ball_first_is_foul():
    state = state_with(table(b0=(600, 635), b9=(1000, 635), b1=(1800, 300)), groups=("solid", "stripe"))
    engine.apply(state, 0, {"angle": 0.0, "power": 0.3})
    assert state["shot"]["foul"] and state["turn"] == 1 and state["ball_in_hand"]


def test_no_contact_is_foul():
    state = state_with(table(b0=(600, 635), b1=(1800, 300)))
    engine.apply(state, 0, {"angle": math.pi / 2, "power": 0.05})
    assert state["shot"]["foul"] == "Hiçbir topa değmedin"


def test_early_eight_loses_and_eight_after_group_wins():
    early = state_with(table(b0=(W - 600, H - 300), b8=(W - 300, H - 150), b1=(400, 400)), groups=("solid", "stripe"))
    angle = math.atan2(150, 300)
    early["balls"][0] = [W - 300 - math.cos(angle) * 300, H - 150 - math.sin(angle) * 300]
    outcome = engine.apply(early, 0, {"angle": angle, "power": 0.4})
    assert outcome.finished and outcome.winner == 1
    win = state_with(table(b0=(0, 0), b8=(W - 300, H - 150), b9=(400, 400)), groups=("solid", "stripe"))
    win["balls"][0] = [W - 300 - math.cos(angle) * 300, H - 150 - math.sin(angle) * 300]
    outcome = engine.apply(win, 0, {"angle": angle, "power": 0.4})
    assert outcome.finished and outcome.winner == 0


def test_break_eight_is_respotted():
    state = state_with(table(b0=(W - 600, H - 300), b8=(W - 300, H - 150), b1=(400, 400)), phase="break")
    angle = math.atan2(150, 300)
    state["balls"][0] = [W - 300 - math.cos(angle) * 300, H - 150 - math.sin(angle) * 300]
    outcome = engine.apply(state, 0, {"angle": angle, "power": 0.4})
    assert not outcome.finished and state["balls"][8] is not None


def test_break_placement_must_be_behind_head_string():
    state = engine.new_state(random.Random(2))
    with pytest.raises(InvalidMove):
        engine.apply(state, 0, {"angle": 0, "power": 1, "cue": [HEAD_X + 200, H / 2]})
    with pytest.raises(InvalidMove):
        engine.apply(state, 1, {"angle": 0, "power": 1})
    with pytest.raises(InvalidMove):
        engine.apply(state, 0, {"angle": "x", "power": 1})
    engine.apply(state, 0, {"angle": 0, "power": 1, "cue": [HEAD_X - 50, H / 2]})
    assert state["phase"] == "play" and state["shot"]["frames"]


def test_free_spot_rules():
    balls = table(b1=(500, 500))
    assert not free_spot(balls, 510, 500, False)
    assert not free_spot(balls, 5, 500, False)
    assert free_spot(balls, 900, 500, False)
    assert not free_spot(balls, 900, 500, True)


def test_timeouts_pass_turn_then_forfeit():
    state = engine.new_state(random.Random(5))
    for _ in range(2):
        state["turn"] = 0
        outcome = engine.on_timeout(state)
        assert not outcome.finished and state["turn"] == 1 and state["ball_in_hand"]
    state["turn"] = 0
    outcome = engine.on_timeout(state)
    assert outcome.finished and outcome.winner == 1
    assert engine.extra_seconds(engine.new_state(random.Random(1))) == 0


@pytest.mark.parametrize("level", ["easy", "normal", "hard"])
def test_bot_vs_bot_finishes(level):
    rng = random.Random(7)
    state = engine.new_state(rng)
    state["bot_level"] = level
    for _ in range(400):
        seat = state["turn"]
        outcome = engine.apply(state, seat, engine.bot_move(state, seat, rng), rng)
        if outcome.finished:
            break
    assert state["result"] is not None
    assert engine.extra_seconds(state) > 0 and engine.bot_pace(state) > 1
    view = engine.view(state, 0)
    assert view["table"]["w"] == W and "billiards" in ENGINES


@pytest.fixture
def fast(client):
    def configure():
        play.reset()
        play.bot_think = (0.01, 0.02)
    client.portal.call(configure)
    yield
    client.portal.call(play.reset)


def test_quick_play_against_bot(client, fast):
    user = new_guest(client)
    with client.websocket_connect(f"/ws/me?token={token_of(user)}") as ws:
        wait_until_registered(ws)
        ws.send_json({"event": "play:queue", "payload": {"game": "billiards", "mode": "bot"}})
        state = receive_until(ws, "play:state")
        assert state["state"]["phase"] == "break"
        me = state["me"]
        if state["state"]["turn"] == me:
            ws.send_json({"event": "play:move", "payload": {"move": {"angle": 0, "power": 0.9, "cue": [HEAD_X - 40, H / 2]}}})
        nxt = receive_until(ws, "play:state")
        assert nxt["state"]["shot_no"] >= 1

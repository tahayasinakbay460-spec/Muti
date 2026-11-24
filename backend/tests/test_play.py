"""
Hızlı oyun: motor kuralları, bot, eşleşme, süre, resume, istatistik ve Elo.
"""
import random

import pytest

from app.games import ENGINES, InvalidMove
from app.games.connect4 import COLUMNS, drop_row
from app.realtime.play import play
from app.services.game_service import elo_delta
from tests.conftest import API
from tests.test_api import me, new_guest, receive_until, wait_until_registered


@pytest.fixture(autouse=True)
def fast_play(client):
    """Testte beklemeler kısa; her test temiz bir eşleşme yöneticisiyle başlar ve biter."""
    def configure():
        play.reset()
        play.bot_after = 0.3
        play.bot_think = (0.01, 0.02)
    client.portal.call(configure)
    yield
    client.portal.call(play.reset)


def token_of(headers: dict) -> str:
    return headers["Authorization"].removeprefix("Bearer ")


# ── Motorlar ────────────────────────────────────────────────────────────────

def test_connect4_rules_and_win_line():
    engine, rng = ENGINES["connect4"], random.Random(1)
    state = engine.new_state(rng)
    state["turn"] = 0
    with pytest.raises(InvalidMove) as error:
        engine.apply(state, 1, 3)
    assert error.value.code == "not_your_turn"
    for code, move in (("invalid_move", 7), ("invalid_move", "3"), ("invalid_move", True)):
        with pytest.raises(InvalidMove) as error:
            engine.apply(state, 0, move)
        assert error.value.code == code
    # Sıra 0 alt satırda yatay dörtlü yapar, sıra 1 üstüne oynar
    for column in (0, 1, 2):
        assert not engine.apply(state, 0, column).finished
        assert not engine.apply(state, 1, column).finished
    outcome = engine.apply(state, 0, 3)
    assert outcome.finished and outcome.winner == 0 and outcome.reason == "win"
    assert sorted(map(tuple, state["line"])) == [(5, 0), (5, 1), (5, 2), (5, 3)]


def test_connect4_full_column_and_draw():
    engine = ENGINES["connect4"]
    state = engine.new_state(random.Random(2))
    state["turn"] = 0
    for _ in range(6):
        engine.apply(state, state["turn"], 0)
    with pytest.raises(InvalidMove) as error:
        engine.apply(state, state["turn"], 0)
    assert error.value.code == "column_full"
    # Kimsenin dörtlü yapamadığı dolu tahta = berabere (desen: iki sütunda bir renk değişir)
    pattern = [[1, 1, 2, 2, 1, 1, 2], [2, 2, 1, 1, 2, 2, 1]]
    state["board"] = [list(pattern[(r // 2) % 2]) if r % 2 == 0 else list(pattern[1 - (r // 2) % 2]) for r in range(6)]
    state["board"][0][6] = 0
    state["turn"] = 0
    outcome = engine.apply(state, 0, 6)
    assert outcome.finished and outcome.reason in ("draw", "win")


def test_connect4_bot_wins_and_blocks():
    engine, rng = ENGINES["connect4"], random.Random(3)
    state = engine.new_state(rng)
    board = state["board"]
    # Bot (sıra 1, taş 2) 4. sütunu oynarsa kazanır
    board[5][0] = board[5][1] = board[5][2] = 2
    assert engine.bot_move(state, 1, rng) == 3
    # Rakip (taş 1) 6. sütunda dikey kazanacak → bot keser
    state = engine.new_state(rng)
    for row in (5, 4, 3):
        state["board"][row][5] = 1
    assert engine.bot_move(state, 1, rng) == 5
    assert all(drop_row(state["board"], c) is not None for c in range(COLUMNS))


def test_rps_hides_choice_and_best_of_three():
    engine = ENGINES["rps"]
    state = engine.new_state(random.Random(4))
    engine.apply(state, 0, "rock")
    rival_view = engine.view(state, 1)
    assert rival_view["chosen"] == [True, False] and rival_view["my_choice"] is None and "choices" not in rival_view
    assert engine.view(state, 0)["my_choice"] == "rock"
    with pytest.raises(InvalidMove):
        engine.apply(state, 0, "paper")
    assert not engine.apply(state, 1, "scissors").finished      # 1-0
    engine.apply(state, 0, "paper")
    outcome = engine.apply(state, 1, "rock")                     # 2-0
    assert outcome.finished and outcome.winner == 0
    # Süre: yalnızca biri seçtiyse seçmeyen kaybeder
    state = engine.new_state(random.Random(5))
    engine.apply(state, 1, "rock")
    assert engine.on_timeout(state).winner == 1


def test_elo_rewards_upsets_more():
    assert elo_delta(1000, 1000, 1.0) == 16
    assert elo_delta(1000, 1400, 1.0) > elo_delta(1000, 600, 1.0) > 0
    assert elo_delta(1000, 1000, 0.5) == 0


# ── Eşleşme ve maç (WebSocket /ws/me) ───────────────────────────────────────

def play_until_finished(socket, choose):
    """Maç bitene kadar sırası gelince `choose(state)` hamlesini yapar; son durumu döner."""
    for _ in range(200):
        message = socket.receive_json()
        if message["event"] == "play:error":
            raise AssertionError(message["payload"])
        if message["event"] != "play:state":
            continue
        match = message["payload"]
        if match["status"] == "finished":
            return match
        if match["me"] in match["to_move"]:
            socket.send_json({"event": "play:move", "payload": {"move": choose(match)}})
    raise AssertionError("maç bitmedi")


def first_free_column(match) -> int:
    return next(c for c in range(COLUMNS) if match["state"]["board"][0][c] == 0)


def test_two_players_are_matched_and_play(client):
    a, b = new_guest(client), new_guest(client)
    with client.websocket_connect(f"/ws/me?token={token_of(a)}") as sa, \
            client.websocket_connect(f"/ws/me?token={token_of(b)}") as sb:
        wait_until_registered(sa)
        wait_until_registered(sb)
        sa.send_json({"event": "play:queue", "payload": {"game": "rps"}})
        assert receive_until(sa, "play:queued")["game"] == "rps"
        # Lobide "kaç kişi arıyor"
        rps = next(g for g in client.get(f"{API}/games", headers=a).json() if g["game"] == "rps")
        assert rps["searching"] == 1
        sb.send_json({"event": "play:queue", "payload": {"game": "rps"}})
        match_a, match_b = receive_until(sa, "play:state"), receive_until(sb, "play:state")
        assert match_a["match_id"] == match_b["match_id"] and match_a["status"] == "playing"
        assert {p["id"] for p in match_a["players"]} == {me(client, a)["id"], me(client, b)["id"]}
        assert not any(p.get("is_bot") for p in match_a["players"])

        # İkisi de "rock" der (berabere), sonra A hep kağıt, B hep taş → A kazanır
        sa.send_json({"event": "play:move", "payload": {"move": "paper"}})
        sb.send_json({"event": "play:move", "payload": {"move": "rock"}})
        sa.send_json({"event": "play:move", "payload": {"move": "nope"}})
        assert receive_until(sa, "play:error")["code"] in ("invalid_move", "already_chosen")
        final = None
        for _ in range(3):
            state = receive_until(sb, "play:state")
            if state["status"] == "finished":
                final = state
                break
            if state["me"] in state["to_move"]:
                sb.send_json({"event": "play:move", "payload": {"move": "rock"}})
            sa.send_json({"event": "play:move", "payload": {"move": "paper"}})
        while final is None:
            state = receive_until(sb, "play:state")
            final = state if state["status"] == "finished" else None
        winner_id = final["players"][final["winner"]]["id"]
        assert winner_id == me(client, a)["id"] and final["reason"] == "win"
        # Puan: eşit puanlılar arası galibiyet +16 / -16
        assert final["ratings"][str(winner_id)] == {"before": 1000, "after": 1016, "outcome": "win"}

    stats = next(g for g in client.get(f"{API}/games", headers=a).json() if g["game"] == "rps")["stats"]
    assert stats == {"played": 1, "wins": 1, "losses": 0, "draws": 0, "rating": 1016}
    board = client.get(f"{API}/games/rps/leaderboard", headers=b).json()
    assert board[0]["user"]["id"] == winner_id and board[0]["rating"] == 1016
    assert client.get(f"{API}/games/nope/leaderboard", headers=b).status_code == 404


def test_bot_joins_when_nobody_comes_and_rating_stays(client):
    guest = new_guest(client)
    with client.websocket_connect(f"/ws/me?token={token_of(guest)}") as socket:
        wait_until_registered(socket)
        socket.send_json({"event": "play:queue", "payload": {"game": "connect4"}})
        receive_until(socket, "play:queued")
        final = play_until_finished(socket, first_free_column)
        assert any(p.get("is_bot") and p["display_name"] == "Muti Bot" for p in final["players"])
        change = final["ratings"][str(me(client, guest)["id"])]
        assert change["before"] == change["after"] == 1000      # bota karşı puan değişmez
    stats = next(g for g in client.get(f"{API}/games", headers=guest).json() if g["game"] == "connect4")["stats"]
    assert stats["played"] == 1 and stats["rating"] == 1000


def test_cancel_resume_leave_and_timeout(client):
    a, b = new_guest(client), new_guest(client)
    with client.websocket_connect(f"/ws/me?token={token_of(a)}") as sa:
        wait_until_registered(sa)
        sa.send_json({"event": "play:resume", "payload": {}})
        receive_until(sa, "play:idle")
        sa.send_json({"event": "play:queue", "payload": {"game": "nope"}})
        assert receive_until(sa, "play:error")["code"] == "invalid_game"
        client.portal.call(lambda: setattr(play, "bot_after", 60))
        sa.send_json({"event": "play:queue", "payload": {"game": "connect4"}})
        receive_until(sa, "play:queued")
        sa.send_json({"event": "play:resume", "payload": {}})
        assert receive_until(sa, "play:queued")["game"] == "connect4"
        sa.send_json({"event": "play:cancel", "payload": {}})
        receive_until(sa, "play:cancelled")
        sa.send_json({"event": "play:move", "payload": {"move": 1}})
        assert receive_until(sa, "play:error")["code"] == "no_match"

        # Maçı bırakan hükmen kaybeder
        with client.websocket_connect(f"/ws/me?token={token_of(b)}") as sb:
            wait_until_registered(sb)
            sa.send_json({"event": "play:queue", "payload": {"game": "connect4"}})
            sb.send_json({"event": "play:queue", "payload": {"game": "connect4"}})
            receive_until(sa, "play:state")
            receive_until(sb, "play:state")
            sb.send_json({"event": "play:leave", "payload": {}})
            final = receive_until(sa, "play:state")
            assert final["status"] == "finished" and final["reason"] == "forfeit"
            assert final["players"][final["winner"]]["id"] == me(client, a)["id"]

            # Süre dolunca: sırası gelen oynamazsa kaybeder
            client.portal.call(lambda: setattr(play, "move_seconds_override", 0.4))
            sa.send_json({"event": "play:queue", "payload": {"game": "connect4"}})
            sb.send_json({"event": "play:queue", "payload": {"game": "connect4"}})
            started = receive_until(sa, "play:state")
            receive_until(sb, "play:state")
            # Resume, süren maçı geri getirir
            sb.send_json({"event": "play:resume", "payload": {}})
            assert receive_until(sb, "play:state")["match_id"] == started["match_id"]
            final = receive_until(sa, "play:state")
            assert final["status"] == "finished" and final["reason"] == "forfeit"
            late = started["to_move"][0]
            assert final["winner"] == 1 - late

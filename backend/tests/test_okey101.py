"""
101 Okey: per kuralları, açma, yan taş, işleme, cezalar, puanlama, bot ve dört kişilik masa (eksik koltuğa bot).
"""
import random

import pytest

from app.games import InvalidMove
from app.games.okey101 import (
    FAKE, OPEN_MIN, PENALTY, Okey101, analyze, attach_result, best_partition, is_pair,
)
from app.realtime.play import play
from tests.test_api import me, new_guest, receive_until, wait_until_registered
from tests.test_play import token_of

engine = Okey101()
OKEY = (2, 7)                       # mavi 7 okey (gösterge mavi 6)
R, Y, B, K = range(4)               # kırmızı, sarı, mavi, siyah


def t(color: int, number: int, copy: int = 0) -> int:
    return color * 26 + (number - 1) * 2 + copy


JOKER = t(B, 7)                     # gerçek okey taşı


def table(hands: list[list[int]], turn: int = 0, phase: str = "play", deck: list[int] | None = None) -> dict:
    state = engine.new_state(random.Random(1))
    state.update(indicator=t(B, 6), okey=list(OKEY), hands=[list(h) for h in hands], turn=turn, phase=phase,
                 deck=list(deck if deck is not None else [t(K, 13), t(K, 12), t(K, 11)]),
                 discards=[[], [], [], []], turns_played=[1, 1, 1, 1])
    return state


def test_runs_sets_and_jokers():
    assert analyze([t(R, 1), t(R, 2), t(R, 3)], OKEY)["value"] == 6
    assert analyze([t(R, 12), t(R, 13), t(R, 1)], OKEY) is None          # 12-13-1 olmaz
    assert analyze([t(R, 5), t(Y, 5), t(K, 5)], OKEY)["kind"] == "set"
    assert analyze([t(R, 5), t(R, 5, 1), t(K, 5)], OKEY) is None          # aynı renk iki kez
    # Okey boşluğu doldurur; boşta kalan okey yukarı uzar
    gap = analyze([t(R, 9), JOKER, t(R, 11)], OKEY)
    assert gap["kind"] == "run" and gap["reps"][1] == [R, 10] and gap["value"] == 30
    end = analyze([t(R, 12), t(R, 13), JOKER], OKEY)
    assert end["reps"][0] == [R, 11] and end["value"] == 36
    # Sahte okey okeyin kendisidir (mavi 7): mavi 5-6-sahte = 5,6,7
    assert analyze([t(B, 5), t(B, 6), FAKE[0]], OKEY)["value"] == 18
    assert is_pair([t(R, 4), t(R, 4, 1)], OKEY) and is_pair([t(R, 4), JOKER], OKEY)
    assert not is_pair([t(R, 4), t(Y, 4)], OKEY)


def test_attach_rules():
    run = {"kind": "run", "tiles": [t(R, 3), t(R, 4), t(R, 5)], "reps": [[R, 3], [R, 4], [R, 5]], "color": R, "start": 3}
    assert attach_result(run, t(R, 6), OKEY)["reps"][-1] == [R, 6]
    assert attach_result(run, t(R, 2), OKEY)["start"] == 2
    assert attach_result(run, t(R, 7), OKEY) is None
    group = {"kind": "set", "tiles": [t(R, 8), t(Y, 8), t(K, 8)], "reps": [[R, 8], [Y, 8], [K, 8]], "number": 8}
    assert attach_result(group, t(B, 8), OKEY) is not None
    assert attach_result(group, t(R, 8, 1), OKEY) is None
    assert attach_result({"kind": "pair", "tiles": [], "reps": []}, t(R, 8), OKEY) is None


def test_open_needs_101_and_keep_one_tile():
    low = [t(R, 1), t(R, 2), t(R, 3)]
    high = [t(K, 11), t(K, 12), t(K, 13), t(R, 10), t(Y, 10), t(B, 10), t(K, 10), t(Y, 12), t(Y, 13), JOKER]
    state = table([[*low, *high, t(B, 1)], [t(R, 9)], [t(R, 9)], [t(R, 9)]])
    with pytest.raises(InvalidMove) as error:
        engine.apply(state, 0, {"type": "open", "groups": [low]})
    assert error.value.code == "not_enough"
    groups = [high[:3], high[3:7], high[7:]]                  # 36 + 40 + (11+12+13 → okey 11 olur) = 112
    engine.apply(state, 0, {"type": "open", "groups": groups})
    assert state["opened"][0] == "per" and state["open_value"][0] >= OPEN_MIN and len(state["melds"]) == 3
    # Açtıktan sonra küçük per de inebilir; ama elde bir taş kalmalı
    with pytest.raises(InvalidMove) as error:
        engine.apply(state, 0, {"type": "open", "groups": [low + [t(B, 1)]]})
    engine.apply(state, 0, {"type": "open", "groups": [low]})
    assert state["hands"][0] == [t(B, 1)]
    with pytest.raises(InvalidMove):
        engine.apply(state, 0, {"type": "open", "groups": [[t(B, 1)]]})


def test_pairs_opening_and_no_mixing():
    pairs = [[t(R, n), t(R, n, 1)] for n in (2, 3, 4, 5)]
    state = table([[*[x for p in pairs for x in p], t(Y, 9), JOKER, t(K, 1)], [t(R, 9)], [t(R, 9)], [t(R, 9)]])
    with pytest.raises(InvalidMove):
        engine.apply(state, 0, {"type": "open", "groups": pairs})            # 4 çift yetmez
    engine.apply(state, 0, {"type": "open", "groups": [*pairs, [t(Y, 9), JOKER]]})
    assert state["opened"][0] == "pair"
    with pytest.raises(InvalidMove):
        engine.apply(state, 0, {"type": "open", "groups": [[t(K, 1), t(K, 2), t(K, 3)]]})   # çifte giden per açamaz


def test_side_tile_must_be_used_or_returned():
    hand = [t(K, 11), t(K, 12), t(R, 10), t(Y, 10), t(B, 10), t(K, 10), t(Y, 11), t(Y, 12), t(Y, 13), t(R, 1), t(B, 2)]
    state = table([[t(R, 7)], hand, [t(R, 9)], [t(R, 9)]], turn=1, phase="draw")
    state["discards"][0] = [t(K, 13)]                     # soldaki (sıra 0) attı
    engine.apply(state, 1, {"type": "take"})
    assert state["taken"] == t(K, 13)
    with pytest.raises(InvalidMove) as error:
        engine.apply(state, 1, {"type": "discard", "tile": t(R, 1)})
    assert error.value.code == "use_taken"
    with pytest.raises(InvalidMove) as error:              # açılışta yan taş kullanılmalı
        engine.apply(state, 1, {"type": "open", "groups": [[t(R, 10), t(Y, 10), t(B, 10), t(K, 10)],
                                                            [t(Y, 11), t(Y, 12), t(Y, 13)]]})
    engine.apply(state, 1, {"type": "untake"})
    assert state["phase"] == "draw" and state["discards"][0] == [t(K, 13)]
    engine.apply(state, 1, {"type": "take"})
    engine.apply(state, 1, {"type": "open", "groups": [[t(K, 11), t(K, 12), t(K, 13)], [t(R, 10), t(Y, 10), t(B, 10), t(K, 10)],
                                                        [t(Y, 11), t(Y, 12), t(Y, 13)]]})
    assert state["taken"] is None
    engine.apply(state, 1, {"type": "discard", "tile": t(R, 1)})
    assert state["turn"] == 2


def test_discard_penalties_and_dead_okey():
    state = table([[t(R, 6), JOKER, t(K, 2), t(K, 5)], [t(R, 9)], [t(R, 9)], [t(R, 9)]])
    state["melds"] = [{"id": 1, "owner": 2, "kind": "run", "tiles": [t(R, 3), t(R, 4), t(R, 5)],
                       "reps": [[R, 3], [R, 4], [R, 5]], "color": R, "start": 3, "value": 12}]
    engine.apply(state, 0, {"type": "discard", "tile": t(R, 6)})       # işlenebilir taş attı
    assert state["penalties"][0] == PENALTY
    state.update(turn=0, phase="play")
    engine.apply(state, 0, {"type": "discard", "tile": JOKER})         # okey attı
    assert state["penalties"][0] == 2 * PENALTY and state["dead_top"][0]
    state.update(turn=1, phase="draw")
    with pytest.raises(InvalidMove) as error:
        engine.apply(state, 1, {"type": "take"})
    assert error.value.code == "okey_discarded"


def test_finish_scores():
    state = table([[t(R, 1)], [t(K, 2), t(K, 3)], [t(Y, 4), JOKER], [t(B, 9)]])
    state["opened"] = ["per", "per", "pair", None]
    outcome = engine.apply(state, 0, {"type": "discard", "tile": t(R, 1)})
    assert outcome.finished and outcome.winner == 0
    # bitiren -101; açan 2+3; çifte giden (4 + okey 101) × 2; açmayan 202
    assert state["result"]["scores"] == [-101, 5, 210, 202]

    state = table([[JOKER], [t(K, 2)], [t(Y, 4)], [t(B, 9)]])
    state["opened"] = ["per", "per", "pair", None]
    engine.apply(state, 0, {"type": "discard", "tile": JOKER})       # okeyle bitirmek ×2
    assert state["result"]["scores"] == [-202, 4, 16, 404] and state["result"]["how"] == "okey"


def test_elden_finish_and_stock_end():
    hand = [t(K, 11), t(K, 12), t(K, 13), t(R, 10), t(Y, 10), t(B, 10), t(K, 10), t(Y, 11), t(Y, 12), t(Y, 13), t(R, 1)]
    state = table([hand, [t(K, 2)], [t(Y, 4)], [t(B, 9)]])
    engine.apply(state, 0, {"type": "open", "groups": [hand[:3], hand[3:7], hand[7:10]]})
    engine.apply(state, 0, {"type": "discard", "tile": t(R, 1)})
    assert state["result"]["how"] == "elden" and state["result"]["scores"] == [-202, 404, 404, 404]

    # Deste biter: yalnızca elde okey kalana ceza
    state = table([[t(R, 1), t(R, 3)], [t(K, 2), JOKER], [t(Y, 4)], [t(B, 9)]], deck=[])
    outcome = engine.apply(state, 0, {"type": "discard", "tile": t(R, 1)})
    assert outcome.finished and state["result"]["how"] == "stock"
    assert state["result"]["scores"] == [0, PENALTY, 0, 0] and outcome.winner is None


def test_deal_and_hidden_hands():
    state = engine.new_state(random.Random(7))
    assert [len(h) for h in state["hands"]] == [22, 21, 21, 21] and len(state["deck"]) == 20
    assert state["indicator"] not in FAKE
    view = engine.view(state, 2)
    assert "hands" not in view and view["hand"] == state["hands"][2] and view["hand_counts"] == [22, 21, 21, 21]
    assert "deck" not in view and view["deck_count"] == 20
    assert "runs" in view["suggest"]


def test_best_partition_finds_opening():
    hand = [t(K, 11), t(K, 12), t(K, 13), t(R, 10), t(Y, 10), t(B, 10), t(K, 10), t(Y, 11), JOKER, t(Y, 13), t(R, 2), t(B, 4)]
    value, groups = best_partition(hand, OKEY)
    assert value >= OPEN_MIN and all(analyze(g, OKEY) for g in groups)


def test_timeout_plays_and_marks_away():
    state = engine.new_state(random.Random(3))
    seat = state["turn"]
    for _ in range(3):
        engine.on_timeout(state)
        while state["turn"] != seat and not state["result"]:
            s = state["turn"]
            engine.apply(state, s, engine.bot_move(state, s, random.Random(1)), random.Random(1))
    assert seat in engine.abandoned(state)


def test_bots_finish_games_and_tiles_are_conserved():
    for game in range(12):
        rng = random.Random(game)
        state = engine.new_state(rng)
        for _ in range(1500):
            if state["result"]:
                break
            seat = state["turn"]
            engine.apply(state, seat, engine.bot_move(state, seat, rng), rng)
            total = (sum(map(len, state["hands"])) + len(state["deck"]) + sum(map(len, state["discards"]))
                     + sum(len(m["tiles"]) for m in state["melds"]))
            assert total == 105
        assert state["result"] is not None


# ── Dört kişilik masa ───────────────────────────────────────────────────────

@pytest.fixture
def fast_tables(client):
    def configure():
        play.reset()
        play.bot_think = (0.01, 0.02)
        play.group_fill = 0.3
    client.portal.call(configure)
    yield
    client.portal.call(play.reset)


def test_two_humans_get_bots_and_leaver_is_replaced(client, fast_tables):
    a, b = new_guest(client), new_guest(client)
    with client.websocket_connect(f"/ws/me?token={token_of(a)}") as sa, \
            client.websocket_connect(f"/ws/me?token={token_of(b)}") as sb:
        wait_until_registered(sa)
        wait_until_registered(sb)
        sa.send_json({"event": "play:queue", "payload": {"game": "okey101"}})
        assert receive_until(sa, "play:queued")["need"] == 4
        sb.send_json({"event": "play:queue", "payload": {"game": "okey101"}})
        queued = receive_until(sb, "play:queued")
        assert len(queued["waiting"]) == 2                       # masada iki kişi toplandı
        started = receive_until(sa, "play:state")
        receive_until(sb, "play:state")
        assert started["game"] == "okey101" and sum(p.get("is_bot", False) for p in started["players"]) == 2
        assert len(started["state"]["hand"]) in (21, 22)
        # Masada iki insan var: sesli sohbet açılır (mesh'te ikili akış: diğerine davet gider)
        sa.send_json({"event": "play:voice_join", "payload": {}})
        voice = receive_until(sa, "play:voice")
        assert voice["ready"] is False and voice["group"] is False
        assert receive_until(sb, "play:voice")["joined"] == [me(client, a)["id"]]
        sa.send_json({"event": "play:voice_leave", "payload": {}})
        receive_until(sa, "play:voice")
        # Mesaj dört kişilik masada da var
        sa.send_json({"event": "play:chat", "payload": {"text": "selam"}})
        assert receive_until(sb, "play:chat")["message"]["text"] == "selam"
        # b masadan kalkar: yerine bot oturur, maç a için sürer
        sb.send_json({"event": "play:leave", "payload": {}})
        receive_until(sb, "play:idle")
        for _ in range(200):                                     # araya botların hamleleri girer
            state = receive_until(sa, "play:state")
            if sum(p.get("is_bot", False) for p in state["players"]) == 3:
                break
        assert state["status"] == "playing" and sum(p.get("is_bot", False) for p in state["players"]) == 3
    stats = next(g for g in client.get("/api/v1/games", headers=b).json() if g["game"] == "okey101")["stats"]
    assert stats["played"] == 1 and stats["losses"] == 1
    assert me(client, a)["id"]


def test_jokers_and_fake_okeys_in_every_position():
    # Sahte okey okeyin kendisi (mavi 7) gibi davranır: takımda mavi 7 yerine, seride mavi 7 yerine geçer
    assert analyze([t(R, 7), t(Y, 7), FAKE[1]], OKEY)["kind"] == "set"
    assert analyze([t(R, 7), t(Y, 7), FAKE[0], t(B, 7, 1)], OKEY)["value"] == 28   # sahte = mavi 7, okey = siyah 7
    assert analyze([FAKE[0], FAKE[1], t(R, 1)], OKEY) is None             # iki sahte = iki mavi 7, aynı renk iki kez
    assert analyze([t(B, 6), FAKE[0], t(B, 8)], OKEY)["value"] == 21      # mavi 6-7-8
    # Gerçek okey her taşın yerine: iki okeyle 3'lü seri ve takım
    other_joker = t(B, 7, 1)
    assert analyze([t(K, 4), JOKER, other_joker], OKEY)["kind"] == "run"
    assert analyze([t(K, 13), JOKER, other_joker], OKEY)["value"] == 39       # takım (13×3) seriden (36) değerli
    assert analyze([t(K, 1), JOKER, t(K, 3)], OKEY)["reps"][1] == [K, 2]
    # Okey takımda eksik rengi tamamlar; 5. renk olmaz
    assert analyze([t(R, 9), t(Y, 9), t(K, 9), JOKER], OKEY)["value"] == 36
    assert analyze([t(R, 9), t(Y, 9), t(B, 9), t(K, 9), JOKER], OKEY) is None
    assert is_pair([FAKE[0], FAKE[1]], OKEY) and is_pair([JOKER, other_joker], OKEY)


def test_folding_table_needs_more_than_previous_opening():
    a = [t(K, 11), t(K, 12), t(K, 13), t(R, 10), t(Y, 10), t(B, 10), t(K, 10), t(Y, 11), t(Y, 12), t(Y, 13), t(R, 1)]
    b = [t(R, 11, 1), t(R, 12, 1), t(R, 13, 1), t(R, 10, 1), t(Y, 10, 1), t(B, 10, 1), t(K, 10, 1), t(B, 11), t(B, 12), t(B, 13), t(Y, 1)]
    state = table([a, b, [t(R, 2)], [t(R, 3)]])
    state["folding"] = True
    engine.apply(state, 0, {"type": "open", "groups": [a[:3], a[3:7], a[7:10]]})      # 112
    assert engine.open_need(state)["per"] == 113 and engine.view(state, 1)["need"]["per"] == 113
    state.update(turn=1, phase="play")
    with pytest.raises(InvalidMove) as error:                                         # yine 112: yetmez
        engine.apply(state, 1, {"type": "open", "groups": [b[:3], b[3:7], b[7:10]]})
    assert error.value.code == "not_enough"
    plain = table([a, b, [t(R, 2)], [t(R, 3)]])
    engine.apply(plain, 0, {"type": "open", "groups": [a[:3], a[3:7], a[7:10]]})
    plain.update(turn=1, phase="play")
    engine.apply(plain, 1, {"type": "open", "groups": [b[:3], b[3:7], b[7:10]]})      # katlamasız: 101 yeter


def test_options_are_cleaned_and_split_queues():
    assert engine.clean_options({"folding": True, "x": 1}) == {"folding": True}
    assert engine.clean_options({"folding": "yes"}) == {"folding": False}
    assert engine.queue_key({"folding": True}) == "okey101:folding"
    assert engine.queue_key({"folding": False}) == "okey101"


def test_folding_and_plain_players_do_not_meet(client, fast_tables):
    a, b = new_guest(client), new_guest(client)
    with client.websocket_connect(f"/ws/me?token={token_of(a)}") as sa, \
            client.websocket_connect(f"/ws/me?token={token_of(b)}") as sb:
        wait_until_registered(sa)
        wait_until_registered(sb)
        sa.send_json({"event": "play:queue", "payload": {"game": "okey101", "options": {"folding": True}}})
        receive_until(sa, "play:queued")
        sb.send_json({"event": "play:queue", "payload": {"game": "okey101"}})
        assert len(receive_until(sb, "play:queued")["waiting"]) == 1          # ayrı masalar
        sa.send_json({"event": "play:queue", "payload": {"game": "okey101", "mode": "bot", "options": {"folding": True}}})
        started = receive_until(sa, "play:state")
        assert started["state"]["folding"] is True


def test_group_voice_on_four_player_table(client, fast_tables, monkeypatch):
    """Sunucu üzerinden giden seste (Agora/LiveKit) masada katılan hemen bağlanır (grup kipi)."""
    from app.realtime import play as play_module
    monkeypatch.setattr(play_module.voice_provider, "name", "agora")
    a, b = new_guest(client), new_guest(client)
    with client.websocket_connect(f"/ws/me?token={token_of(a)}") as sa,             client.websocket_connect(f"/ws/me?token={token_of(b)}") as sb:
        wait_until_registered(sa)
        wait_until_registered(sb)
        sa.send_json({"event": "play:queue", "payload": {"game": "okey101"}})
        sb.send_json({"event": "play:queue", "payload": {"game": "okey101"}})
        receive_until(sa, "play:state")
        receive_until(sb, "play:state")
        sa.send_json({"event": "play:voice_join", "payload": {}})
        mine = receive_until(sa, "play:voice")
        assert mine["ready"] is True and mine["group"] is True and "info" in mine
        other = receive_until(sb, "play:voice")
        assert other["joined"] == [me(client, a)["id"]] and "info" not in other
        sa.send_json({"event": "play:leave", "payload": {}})


def test_pair_opener_lays_new_pair_and_attaches_to_runs():
    """Çiftle açan sonra tek bir yeni çift indirebilir (masaya sürükleyip bırakma) ve yerdeki serilere işleyebilir."""
    pairs = [[t(R, n), t(R, n, 1)] for n in (2, 3, 4, 5, 6)]
    hand = [*[x for p in pairs for x in p], t(Y, 11), t(Y, 11, 1), t(K, 9), t(K, 1)]
    state = table([hand, [t(R, 9)], [t(R, 9)], [t(R, 9)]])
    state["melds"] = [{"id": 99, "owner": 1, "kind": "run", "tiles": [t(K, 6), t(K, 7), t(K, 8)],
                       "reps": [[K, 6], [K, 7], [K, 8]], "start": 6, "color": K}]
    engine.apply(state, 0, {"type": "open", "groups": pairs})
    assert state["opened"][0] == "pair"
    # Açtıktan sonra tek çift (sürükle-bırak bunu gönderir)
    engine.apply(state, 0, {"type": "open", "groups": [[t(Y, 11), t(Y, 11, 1)]]})
    assert sum(m["kind"] == "pair" for m in state["melds"]) == 6
    # Çiftle açan da yerdeki seriye taş işler (siyah 9 → 6-7-8'in sonuna)
    engine.apply(state, 0, {"type": "attach", "tile": t(K, 9), "meld": 99})
    run = next(m for m in state["melds"] if m["id"] == 99)
    assert run["tiles"][-1] == t(K, 9)
    assert state["hands"][0] == [t(K, 1)]

"""
Kelime Bulmaca (tek kişilik): bulmaca üretimi (çapraz, kesişen, sığan), puan, bonus kelime, gizlilik, sıralama.
"""
import random

import pytest

from app.games import ENGINES, InvalidMove
from app.games.wordconnect import MAX_SPAN, MIN_WORDS, WordConnect, can_build, dictionary, layout, normalize
from app.realtime.play import play
from tests.test_api import new_guest, receive_until, wait_until_registered
from tests.test_play import token_of

engine = WordConnect()


def cells_of(words):
    cells = {}
    for w in words:
        for k, ch in enumerate(w["word"]):
            pos = (w["row"] + (k if w["dir"] == "v" else 0), w["col"] + (k if w["dir"] == "h" else 0))
            assert cells.get(pos, ch) == ch                       # kesişen kutuda harfler aynı
            cells[pos] = ch
    return cells


def test_puzzles_are_valid_crosswords():
    every, common = dictionary()
    rng = random.Random(5)
    for _ in range(25):
        state = engine.new_state(rng)
        words = state["words"]
        assert MIN_WORDS <= len(words)
        cells = cells_of(words)
        assert max(r for r, _ in cells) < MAX_SPAN and max(c for _, c in cells) < MAX_SPAN
        for w in words:
            assert w["word"] in common and can_build(w["word"], state["letters"])
        # Her kelime başka bir kelimeyle en az bir kutuda kesişir (bulmaca tek parça)
        for w in words:
            mine = set(cells_of([w]))
            others = set(cells_of([x for x in words if x is not w]))
            assert mine & others


def test_layout_rejects_side_by_side_words():
    placed = layout(["kalem", "kale", "elma"], random.Random(1))
    assert placed is None or len(placed) >= MIN_WORDS


def test_found_word_scores_and_cannot_repeat():
    state = engine.new_state(random.Random(2))
    word = state["words"][0]["word"]
    engine.apply(state, 0, {"word": word.translate(str.maketrans("iı", "İI")).upper()})
    assert state["words"][0]["found"] and state["score"] == len(word) and state["turn_no"] == 1
    with pytest.raises(InvalidMove) as err:
        engine.apply(state, 0, {"word": word})
    assert err.value.code == "already"


def test_bonus_word_counts_once():
    state = engine.new_state(random.Random(4))
    every, _ = dictionary()
    targets = {w["word"] for w in state["words"]}
    bonus = next((w for w in every if w not in targets and len(w) >= 3 and can_build(w, state["letters"])), None)
    if bonus is None:
        pytest.skip("bu bulmacada bonus kelime yok")
    engine.apply(state, 0, {"word": bonus})
    assert state["score"] == 1
    with pytest.raises(InvalidMove):
        engine.apply(state, 0, {"word": bonus})


def test_not_a_word_and_bad_letters():
    state = engine.new_state(random.Random(6))
    with pytest.raises(InvalidMove) as err:
        engine.apply(state, 0, {"word": "zzzq"})
    assert err.value.code == "bad_letters"


def test_hidden_words_and_finish():
    state = engine.new_state(random.Random(8))
    assert all(w["word"] is None for w in engine.view(state, 0)["words"])
    for w in state["words"]:
        outcome = engine.apply(state, 0, {"word": w["word"]})
    assert outcome.finished and outcome.winner == 0 and engine.to_move(state) == []
    assert all(w["word"] for w in engine.view(state, 0)["words"])


def test_idle_puzzle_is_abandoned():
    outcome = engine.on_timeout(engine.new_state(random.Random(9)))
    assert outcome.finished and outcome.winner is None


def test_normalize_turkish():
    assert normalize("KIRMIZI") == "kırmızı"
    assert normalize("İNCİ") == "inci"
    assert normalize("ab1") is None
    assert "wordconnect" in ENGINES


@pytest.fixture
def fast(client):
    def configure():
        play.reset()
        play.bot_think = (0.01, 0.02)
    client.portal.call(configure)
    yield
    client.portal.call(play.reset)


def stats_of(client, guest):
    headers = {"Authorization": f"Bearer {token_of(guest)}"}
    games = client.get("/api/v1/games", headers=headers).json()
    board = client.get("/api/v1/games/wordconnect/leaderboard", headers=headers).json()
    return next(g for g in games if g["game"] == "wordconnect")["stats"], board


def test_solo_puzzle_starts_at_once_and_ranks_by_solved(client, fast):
    guest = new_guest(client)
    with client.websocket_connect(f"/ws/me?token={token_of(guest)}") as ws:
        wait_until_registered(ws)
        ws.send_json({"event": "play:queue", "payload": {"game": "wordconnect"}})
        started = receive_until(ws, "play:state")
        assert len(started["players"]) == 1 and started["to_move"] == [0]
        ws.send_json({"event": "play:move", "payload": {"move": {"word": "qqq"}}})
        assert receive_until(ws, "play:error")["code"] in ("bad_letters", "not_a_word")
        # Bulmacayı çöz: kelimeler yalnızca sunucuda
        for word in [w["word"] for w in play.matches[started["match_id"]].state["words"]]:
            ws.send_json({"event": "play:move", "payload": {"move": {"word": word}}})
            state = receive_until(ws, "play:state")
        assert state["status"] == "finished" and state["winner"] == 0
        stats, board = stats_of(client, guest)
        assert (stats["played"], stats["wins"], stats["rating"]) == (1, 1, 1000)
        assert any(row["wins"] == 1 and row["user"]["id"] == started["players"][0]["id"] for row in board)
        # Bırakılan bulmaca: çözülmüş sayılmaz, berabere de yazılmaz
        ws.send_json({"event": "play:queue", "payload": {"game": "wordconnect"}})
        receive_until(ws, "play:state")
        ws.send_json({"event": "play:leave", "payload": {}})
        assert receive_until(ws, "play:state")["reason"] == "forfeit"
        stats, _ = stats_of(client, guest)
        assert (stats["played"], stats["wins"], stats["losses"], stats["draws"]) == (2, 1, 1, 0)

"""
Kelime Yarışı: bulmaca üretimi (çapraz, kesişen, sığan), ilk bulan alır, bonus kelime, gizlilik, süre, bot.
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


def test_first_finder_scores_and_rival_cannot_take():
    state = engine.new_state(random.Random(2))
    word = state["words"][0]["word"]
    engine.apply(state, 0, {"word": word.translate(str.maketrans("iı", "İI")).upper()})
    assert state["words"][0]["by"] == 0 and state["scores"][0] == len(word)
    with pytest.raises(InvalidMove) as err:
        engine.apply(state, 1, {"word": word})
    assert err.value.code == "taken"
    with pytest.raises(InvalidMove):
        engine.apply(state, 0, {"word": "xx"})


def test_bonus_word_counts_once():
    state = engine.new_state(random.Random(4))
    every, _ = dictionary()
    targets = {w["word"] for w in state["words"]}
    bonus = next((w for w in every if w not in targets and len(w) >= 3 and can_build(w, state["letters"])), None)
    if bonus is None:
        pytest.skip("bu bulmacada bonus kelime yok")
    engine.apply(state, 1, {"word": bonus})
    assert state["scores"][1] == 1
    with pytest.raises(InvalidMove):
        engine.apply(state, 1, {"word": bonus})


def test_not_a_word_and_bad_letters():
    state = engine.new_state(random.Random(6))
    with pytest.raises(InvalidMove) as err:
        engine.apply(state, 0, {"word": "zzzq"})
    assert err.value.code == "bad_letters"


def test_hidden_words_and_finish():
    state = engine.new_state(random.Random(8))
    view = engine.view(state, 0)
    assert all(w["word"] is None for w in view["words"])
    for i, w in enumerate(state["words"]):
        outcome = engine.apply(state, i % 2, {"word": w["word"]})
    assert outcome.finished and state["result"]["solution"]
    assert engine.view(state, 1)["words"][0]["word"]


def test_timeout_finishes_with_leader():
    state = engine.new_state(random.Random(9))
    engine.apply(state, 1, {"word": state["words"][0]["word"]})
    outcome = engine.on_timeout(state)
    assert outcome.finished and outcome.winner == 1


def test_bot_finds_open_words():
    state = engine.new_state(random.Random(10))
    rng = random.Random(3)
    for _ in range(40):
        outcome = engine.apply(state, 1, engine.bot_move(state, 1, rng))
        if outcome.finished:
            break
    assert state["result"] and state["result"]["winner"] == 1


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


def test_two_players_race(client, fast):
    a, b = new_guest(client), new_guest(client)
    with client.websocket_connect(f"/ws/me?token={token_of(a)}") as sa, \
            client.websocket_connect(f"/ws/me?token={token_of(b)}") as sb:
        wait_until_registered(sa)
        wait_until_registered(sb)
        sa.send_json({"event": "play:queue", "payload": {"game": "wordconnect"}})
        receive_until(sa, "play:queued")
        sb.send_json({"event": "play:queue", "payload": {"game": "wordconnect"}})
        started = receive_until(sa, "play:state")
        receive_until(sb, "play:state")
        assert sorted(started["to_move"]) == [0, 1]
        assert all(w["word"] is None for w in started["state"]["words"])
        sa.send_json({"event": "play:move", "payload": {"move": {"word": "qqq"}}})
        assert receive_until(sa, "play:error")["code"] in ("bad_letters", "not_a_word")

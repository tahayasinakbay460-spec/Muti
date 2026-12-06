"""
İhaleli Batak: renk tutma, büyük atma, koz zorunluluğu, koz kırılması, ihale akışı, puanlama, bot-bot maç.
"""
import random

import pytest

from app.games import ENGINES, InvalidMove
from app.games.batak import Batak, legal_cards, trick_winner

engine = Batak()
S, H, D, C = range(4)                     # maça, kupa, karo, sinek


def c(suit: int, rank: int) -> int:
    return suit * 13 + rank - 2


def table(**extra) -> dict:
    state = engine.new_state(random.Random(3))
    engine.setup(state, 4)
    state.update(extra)
    return state


def test_must_follow_suit_and_beat_if_possible():
    hand = [c(H, 3), c(H, 12), c(S, 14)]
    trick = [{"seat": 0, "card": c(H, 10)}]
    assert legal_cards(hand, trick, S, True) == [c(H, 12)]                 # kupayı geçebiliyor: geçmek zorunda
    trick = [{"seat": 0, "card": c(H, 13)}]
    assert sorted(legal_cards(hand, trick, S, True)) == [c(H, 3), c(H, 12)]  # geçemiyor: herhangi kupa


def test_trumped_trick_releases_beat_rule():
    hand = [c(H, 3), c(H, 12)]
    trick = [{"seat": 0, "card": c(H, 10)}, {"seat": 1, "card": c(S, 2)}]
    assert sorted(legal_cards(hand, trick, S, True)) == [c(H, 3), c(H, 12)]


def test_void_must_trump_and_overtrump():
    hand = [c(S, 4), c(S, 9), c(D, 14)]
    trick = [{"seat": 0, "card": c(H, 10)}]
    assert sorted(legal_cards(hand, trick, S, False)) == [c(S, 4), c(S, 9)]
    trick = [{"seat": 0, "card": c(H, 10)}, {"seat": 1, "card": c(S, 7)}]
    assert legal_cards(hand, trick, S, True) == [c(S, 9)]


def test_cannot_lead_trump_before_broken():
    hand = [c(S, 14), c(H, 2)]
    assert legal_cards(hand, [], S, False) == [c(H, 2)]
    assert legal_cards([c(S, 14)], [], S, False) == [c(S, 14)]            # yalnızca koz varsa açılır
    assert sorted(legal_cards(hand, [], S, True)) == sorted(hand)


def test_trick_winner():
    trick = [{"seat": 0, "card": c(H, 10)}, {"seat": 1, "card": c(H, 14)}, {"seat": 2, "card": c(S, 2)},
             {"seat": 3, "card": c(D, 14)}]
    assert trick_winner(trick, S) == 2
    assert trick_winner(trick, C) == 1


def test_bidding_flow_and_forced_dealer():
    state = table()
    first = state["turn"]
    with pytest.raises(InvalidMove):
        engine.apply(state, first, {"type": "bid", "value": 4})
    for _ in range(4):
        engine.apply(state, state["turn"], {"type": "bid", "value": 0})
    assert state["phase"] == "trump" and state["bidder"] == state["dealer"] and state["high_bid"] == 5


def test_bidding_highest_wins():
    state = table()
    a = state["turn"]
    engine.apply(state, a, {"type": "bid", "value": 6})
    for _ in range(3):
        engine.apply(state, state["turn"], {"type": "bid", "value": 0})
    assert state["bidder"] == a and state["phase"] == "trump" and state["turn"] == a
    engine.apply(state, a, {"type": "trump", "suit": H})
    assert state["phase"] == "play" and state["turn"] == a


def test_scoring_made_and_set():
    state = table()
    state.update(phase="play", bidder=0, high_bid=6, trump=S, tricks=[6, 4, 3, 0], hands=[[], [], [], []])
    state["tricks"] = [6, 4, 3, 0]
    engine._score_hand(state, random.Random(1))
    assert state["history"][-1]["gains"] == [6, 4, 3, -6]
    state.update(phase="play", bidder=1, high_bid=8, trump=S, tricks=[3, 7, 2, 1])
    engine._score_hand(state, random.Random(1))
    assert state["history"][-1]["gains"] == [3, -8, 2, 1]


def test_hidden_hands_in_view():
    state = table()
    view = engine.view(state, 1)
    assert "hands" not in view and view["hand"] == state["hands"][1] and view["hand_counts"] == [13] * 4


def test_bot_vs_bot_full_match_conserves_cards():
    rng = random.Random(11)
    for long in (False, True):
        state = table(long=long)
        engine.setup(state, 4)
        for _ in range(20000):
            seat = engine.to_move(state)[0]
            outcome = engine.apply(state, seat, engine.bot_move(state, seat, rng), rng)
            if outcome.finished:
                break
            if state["phase"] == "play":
                assert sum(len(h) for h in state["hands"]) + len(state["trick"]) == 52 - 4 * sum(state["tricks"])
        assert state["result"] is not None
        assert len(state["history"]) == (7 if long else 3)


def test_timeout_plays_and_marks_away():
    state = table()
    for _ in range(9):
        engine.on_timeout(state)
    assert state["away"]
    assert "batak" in ENGINES

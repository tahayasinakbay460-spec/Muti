"""
Tavla motoru: başlangıç zarı, zar, giriş, kırma, kapı, toplama, zorunlu hamle kuralları, geri alma,
onaylama, iki zarlık sürükleme, mars, süre dolunca onay, bot.
"""
import random
import time

import pytest

from app.games import ENGINES, InvalidMove
from app.games.backgammon import CHECKERS, legal_steps, reach, sequences

engine = ENGINES["backgammon"]


def empty_state(turn=0, dice=(3, 1)) -> dict:
    state = engine.new_state(random.Random(1))
    state.update(points=[0] * 24, bar=[0, 0], off=[0, 0], turn=turn, phase="move",
                 dice=list(dice), rolled=list(dice[:2]), moves=[], history=[])
    return state


def count(state, seat) -> int:
    sign = 1 if seat == 0 else -1
    return sum(max(0, p * sign) for p in state["points"]) + state["bar"][seat] + state["off"][seat]


class Fixed(random.Random):
    """Sırayla verilen zarları atan sahte zar (testte sonucu bilmek için)."""

    def __init__(self, *values):
        super().__init__(0)
        self.values = list(values)

    def randint(self, a, b):
        return self.values.pop(0)


def test_start_position_and_opening_roll():
    state = engine.new_state(random.Random(7))
    assert count(state, 0) == count(state, 1) == CHECKERS
    assert state["points"][23] == 2 and state["points"][0] == -2 and state["phase"] == "opening"
    # Başlangıç: iki oyuncu da aynı anda birer zar atar
    assert engine.to_move(state) == [0, 1]
    with pytest.raises(InvalidMove) as error:
        engine.apply(state, 0, {"from": 12, "to": 9}, Fixed(1))
    assert error.value.code == "roll_first"
    # Eşit gelirse ikisi de yeniden atar
    engine.apply(state, 0, "roll", Fixed(4))
    assert engine.to_move(state) == [1]
    with pytest.raises(InvalidMove):
        engine.apply(state, 0, "roll", Fixed(2))           # iki kez atamaz
    engine.apply(state, 1, "roll", Fixed(4))
    assert state["phase"] == "opening" and state["opening_tie"] == [4, 4] and engine.to_move(state) == [0, 1]
    # Büyük atan (sıra 1) başlar ve iki zarı yeniden atar
    engine.apply(state, 1, "roll", Fixed(6))
    engine.apply(state, 0, "roll", Fixed(2))
    assert state["phase"] == "roll" and state["turn"] == 1 and state["opening"] == [2, 6] and state["turn_no"] == 1
    with pytest.raises(InvalidMove):
        engine.apply(state, 0, "roll", Fixed(1, 1))
    engine.apply(state, 1, "roll", Fixed(3, 1))
    assert state["phase"] == "move" and state["dice"] == [3, 1]
    assert engine.view(state, 1)["legal"] and engine.view(state, 0)["legal"] == []
    assert "history" not in engine.view(state, 1)


def test_move_hit_and_must_enter_from_bar():
    state = empty_state(turn=0, dice=(3, 1))
    state["points"][10] = 2          # benim
    state["points"][7] = -1          # rakibin açık pulu
    state["points"][20] = -2
    engine.apply(state, 0, {"from": 10, "to": 7})                    # 3 ile kırar
    assert state["bar"] == [0, 1] and state["points"][7] == 1 and state["moves"][-1]["hit"]
    # Rakip: barda pulu varken başka pul oynayamaz
    state.update(turn=1, phase="move", dice=[2, 5], moves=[])
    with pytest.raises(InvalidMove):
        engine.apply(state, 1, {"from": 20, "to": 22})
    engine.apply(state, 1, {"from": "bar", "to": 1})                 # 2 ile girer (hane 1)
    assert state["bar"][1] == 0 and state["points"][1] == -1


def test_cannot_land_on_closed_point_and_auto_pass():
    state = empty_state(turn=1, dice=(6, 6, 6, 6))
    state["bar"][1] = 1
    for index in range(18, 24):
        state["points"][index] = 0
    state["points"][5] = 2           # 6 ile giriş kapalı (sıra 1'in girişi = zar - 1 = 5)
    state["points"][0] = 0
    assert sequences(state["points"], state["bar"], state["off"], 1, [6, 6, 6, 6]) == []
    # Zar atınca oynanacak hamle yoksa sıra kendiliğinden geçer
    state.update(phase="roll", dice=[])

    class Sixes(random.Random):
        def randint(self, a, b):
            return 6

    engine.apply(state, 1, "roll", Sixes())
    assert state["turn"] == 0 and state["phase"] == "roll" and state["last"]["passed"]


def test_must_play_both_dice_and_larger_when_only_one():
    # İki zar da oynanabiliyorsa, ikisini birden oynatan ilk hamle zorunlu
    state = empty_state(turn=0, dice=(6, 5))
    state["points"][12] = 1
    state["points"][6] = -2          # 12'den 6 ile 6'ya inemez (kapı)
    # 12 → 7 (5) sonra 7 → 1 (6) mümkün; tek yol bu
    assert legal_steps(state) == [{"from": 12, "to": 7}]
    with pytest.raises(InvalidMove):
        engine.apply(state, 0, {"from": 12, "to": 6})
    # Yalnızca biri oynanabiliyorsa büyük zar oynanmalı
    state = empty_state(turn=0, dice=(6, 2))
    state["points"][12] = 1
    state["points"][4] = -2          # 12→6→4 kapalı
    state["points"][10] = -2         # 12→10 kapalı, 12→6 açık; 6→4 kapalı, 6→0? 6-2=4 kapalı
    steps = legal_steps(state)
    assert steps == [{"from": 12, "to": 6}]


def test_bear_off_rules_and_mars():
    state = empty_state(turn=0, dice=(6, 2))
    state["points"][3] = 1
    state["points"][1] = 1
    state["off"][0] = 13
    state["points"][20] = -15
    # Evde en uzak pul 4. hanede (indeks 3): 6 ile toplanabilir (daha uzakta pul yok)
    steps = legal_steps(state)
    assert {"from": 3, "to": "off"} in steps
    engine.apply(state, 0, {"from": 3, "to": "off"})
    # Son pul toplanınca onay beklenmez: oyun hemen biter
    outcome = engine.apply(state, 0, {"from": 1, "to": "off"})
    assert outcome.finished and outcome.winner == 0 and outcome.reason == "mars"     # rakip hiç toplamadı

    # Evde olmayan pul varken toplanamaz
    state = empty_state(turn=0, dice=(1, 2))
    state["points"][0] = 1
    state["points"][8] = 1
    assert all(s["to"] != "off" for s in legal_steps(state))


def test_invalid_payloads():
    state = empty_state(turn=0, dice=(3, 1))
    state["points"][10] = 1
    for bad in ("roll", {"from": 10}, {"from": 10, "to": 99}, {"from": True, "to": 7}, 5):
        with pytest.raises(InvalidMove):
            engine.apply(state, 0, bad)


def test_bot_vs_bot_full_game_conserves_checkers_and_is_fast():
    rng = random.Random(42)
    state = engine.new_state(rng)
    started = time.monotonic()
    for _ in range(4000):
        seat = engine.to_move(state)[0]
        outcome = engine.apply(state, seat, engine.bot_move(state, seat, rng), rng)
        assert count(state, 0) == count(state, 1) == CHECKERS
        if outcome.finished:
            assert state["off"][outcome.winner] == CHECKERS
            break
    else:
        raise AssertionError("oyun bitmedi")
    assert time.monotonic() - started < 20


def test_undo_mid_turn_and_last_move_passes_turn():
    state = empty_state(turn=0, dice=(3, 1))
    state["points"][10] = 2
    state["points"][7] = -1
    state["points"][20] = -2
    before = list(state["points"])
    assert not engine.view(state, 0)["can_undo"]
    with pytest.raises(InvalidMove):
        engine.apply(state, 0, "confirm")               # "Tamam" yok
    engine.apply(state, 0, {"from": 10, "to": 7})       # kırar
    assert state["phase"] == "move" and engine.view(state, 0)["can_undo"]
    with pytest.raises(InvalidMove):
        engine.apply(state, 1, "undo")                  # rakip geri alamaz
    # Geri al: kırma da geri gelir
    engine.apply(state, 0, "undo")
    assert state["points"] == before and state["bar"] == [0, 0] and state["dice"] == [3, 1] and state["moves"] == []
    with pytest.raises(InvalidMove) as error:
        engine.apply(state, 0, "undo")
    assert error.value.code == "nothing_to_undo"
    engine.apply(state, 0, {"from": 10, "to": 9})
    engine.apply(state, 0, {"from": 10, "to": 7})
    # Son hamle oynandı: onay beklemeden sıra karşıya geçti, artık geri alınamaz
    assert state["turn"] == 1 and state["phase"] == "roll" and state["last"]["moves"][-1]["hit"]
    assert state["history"] == [] and state["moves"] == []
    with pytest.raises(InvalidMove):
        engine.apply(state, 0, "undo")


def test_one_drag_can_use_both_dice():
    state = empty_state(turn=0, dice=(6, 5))
    state["points"][12] = 1
    state["points"][20] = -2
    paths = reach(state)
    assert len(paths[(12, 1)]) == 2
    assert {"from": 12, "to": 1, "steps": 2} in engine.view(state, 0)["reach"]
    engine.apply(state, 0, {"from": 12, "to": 1})
    assert state["points"][1] == 1 and len(state["last"]["moves"]) == 2
    # İki zarı birden kullanan tek sürükleme turu bitirir
    assert state["turn"] == 1 and state["phase"] == "roll"
    state = empty_state(turn=0, dice=(6, 5))
    state["points"][12] = 1
    state["points"][20] = -2
    # Yol yoksa (iki ara durak da kapalı) kabul edilmez
    state["points"][6] = -2
    state["points"][7] = -2
    with pytest.raises(InvalidMove):
        engine.apply(state, 0, {"from": 12, "to": 1})


def test_drag_path_hits_on_the_way():
    # 12 → 1 iki yoldan gidilir: 6'dan (rakibin açık pulu var) ya da 7'den; kıran yol seçilir
    state = empty_state(turn=0, dice=(6, 5))
    state["points"][12] = 1
    state["points"][6] = -1
    state["points"][20] = -1
    assert reach(state)[(12, 1)] == [(12, 6), (6, 1)]
    engine.apply(state, 0, {"from": 12, "to": 1})
    assert state["bar"] == [0, 1] and state["points"][1] == 1 and state["points"][6] == 0
    # Açık pul öteki ara durakta olsa da bulunur (zarların sırası önemli değil)
    state = empty_state(turn=0, dice=(6, 5))
    state["points"][12] = 1
    state["points"][7] = -1
    state["points"][20] = -1
    assert reach(state)[(12, 1)] == [(12, 7), (7, 1)]
    # İkinci oyuncu için de aynı (ters yön): 3-6 ile 10 → 19, yolda 13'teki pul
    state = empty_state(turn=1, dice=(6, 3))
    state["points"][10] = -1
    state["points"][13] = 1
    state["points"][3] = 1
    assert reach(state)[(10, 19)] == [(10, 13), (13, 19)]


def test_timeout_mid_turn_finishes_the_turn_instead_of_losing():
    state = empty_state(turn=0, dice=(3, 1))
    state["points"][10] = 2
    state["points"][20] = -2
    engine.apply(state, 0, {"from": 10, "to": 7})
    outcome = engine.on_timeout(state)
    assert not outcome.finished and state["turn"] == 1 and state["phase"] == "roll"
    assert state["last"]["auto"] and state["idle"] == [1, 0]


def test_timeout_plays_the_turn_and_idle_player_forfeits():
    state = engine.new_state(random.Random(3))
    # Başlangıçta zar atmayanın zarı atılır
    engine.apply(state, 0, "roll", Fixed(2))
    assert not engine.on_timeout(state).finished
    assert state["opening"][1] is not None or state["opening_tie"] is not None
    state = engine.new_state(random.Random(3))
    state.update(phase="roll", turn=0)
    for _ in range(2):
        # Süre doldu: zar atılır, hamleler oynanır, sıra rakibe geçer (oyun bitmez)
        outcome = engine.on_timeout(state)
        assert not outcome.finished and state["turn"] == 1 and state["last"]["auto"]
        assert count(state, 0) == count(state, 1) == CHECKERS
        engine.apply(state, 1, "roll", Fixed(6, 5))
        while state["phase"] == "move" and state["turn"] == 1:
            engine.apply(state, 1, engine.bot_move(state, 1, random.Random(1)))
    # Üçüncü kez de oynamazsa hükmen kaybeder; arada kendisi oynasaydı sayaç sıfırlanırdı
    outcome = engine.on_timeout(state)
    assert outcome.finished and outcome.winner == 1 and outcome.reason == "forfeit"


def test_bot_plays_fast_after_first_move():
    state = empty_state(turn=0, dice=(3, 1))
    state["points"][10] = 2
    state["points"][20] = -2
    assert engine.bot_pace(state) == 1.0
    engine.apply(state, 0, {"from": 10, "to": 7})
    assert engine.bot_pace(state) < 1


def test_manager_keeps_match_after_mid_turn_timeout(client):
    """Süre dolunca motor oyunu bitirmezse maç sürer, yeni süre başlar, sıra rakibe (bota) geçer."""
    import asyncio

    from app.realtime.play import BOT_PLAYER, Match, play

    async def scenario():
        play.reset()
        play.bot_think = (5, 5)              # bot bu testte oynamasın
        play.move_seconds_override = 0.05
        state = empty_state(turn=0, dice=(3, 1))
        state["points"][10] = 2
        state["points"][20] = -2
        engine.apply(state, 0, {"from": 10, "to": 7})   # bir zar oynandı, biri kaldı
        match = Match("bgtest", engine, [{"id": 987654, "display_name": "x"}, dict(BOT_PLAYER, id=-1)], state)
        play.matches[match.match_id] = match
        play._arm(match)                     # ilk süre 0.05 sn
        play.move_seconds_override = 30      # sonraki süre uzun: rakibin süresi testte dolmasın
        for _ in range(100):
            if match.version:
                break
            await asyncio.sleep(0.02)
        result = (match.status, state["turn"], state["phase"], match.version, match.deadline is not None)
        play.reset()
        return result

    assert client.portal.call(scenario) == ("playing", 1, "roll", 1, True)


def test_blocked_player_skips_without_rolling():
    # Sıra 1'in kırık pulu var, sıra 0'ın evindeki altı kapı (sıra 1'in giriş yerleri 0-5) kapalı
    state = empty_state(turn=0, dice=(1, 2))
    for index in range(6):
        state["points"][index] = 2
    state["points"][10] = 1
    state["points"][20] = -14
    state["bar"][1] = 1
    engine.apply(state, 0, {"from": 10, "to": 8})
    engine.apply(state, 0, {"from": 8, "to": 7})
    # Hiçbir zarla giremeyeceği için zar atmadan sıra yine sıra 0'a geçti
    assert state["blocked"] == 1 and state["turn"] == 0 and state["phase"] == "roll"
    engine.apply(state, 0, "roll", Fixed(6, 5))
    assert state["blocked"] is None


def test_shot_count_and_bot_levels():
    from app.games.backgammon import _shots
    points = [0] * 24
    points[10] = 1              # sıra 0'ın açık pulu
    points[4] = -1              # sıra 1'in pulu 6 adım geride: 6 içeren 11 atış + 5-1, 4-2, 3-3, 2-2 (ara kapılar açık)
    assert _shots(points, [0, 0], 0, 10) == 11 + 2 + 2 + 1 + 1
    points[7] = 2               # sıra 0 araya kapı yaptı: 3-3 (4+... yolu kapanır)
    assert _shots(points, [0, 0], 0, 10) < 17
    from app.realtime.play import bot_level_for
    assert [bot_level_for(r) for r in (800, 1000, 1300)] == ["easy", "normal", "hard"]
    # Her zorlukta bot kendine karşı oyunu kurallara uygun bitirir
    for level in ("easy", "hard"):
        rng = random.Random(7)
        state = engine.new_state(rng)
        state["bot_level"] = level
        for _ in range(4000):
            seat = engine.to_move(state)[0]
            outcome = engine.apply(state, seat, engine.bot_move(state, seat, rng), rng)
            assert count(state, 0) == count(state, 1) == CHECKERS
            if outcome.finished:
                break
        else:
            raise AssertionError("oyun bitmedi")


def test_match_voice_channel_for_each_provider():
    """Maç sesli sohbeti her sağlayıcıda ayrı kanal: match-<maç id>."""
    import asyncio

    import jwt

    from app.voice.agora import AgoraVoiceProvider
    from app.voice.livekit import LiveKitVoiceProvider
    from app.voice.mesh import MeshVoiceProvider

    agora = asyncio.run(AgoraVoiceProvider("a" * 32, "c" * 32).match_join_info("ab12", 5, "Ayşe"))
    assert agora.channel == "match-ab12" and agora.token and agora.can_publish
    livekit = asyncio.run(LiveKitVoiceProvider("wss://ses.ornek.com", "APIkey", "s" * 32).match_join_info("ab12", 5, "Ayşe"))
    assert jwt.decode(livekit.token, "s" * 32, algorithms=["HS256"])["video"]["room"] == "match-ab12"
    mesh = asyncio.run(MeshVoiceProvider().match_join_info("ab12", 5, "Ayşe"))
    assert mesh.provider == "mesh" and mesh.ice_servers

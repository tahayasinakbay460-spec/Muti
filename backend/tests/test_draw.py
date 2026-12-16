"""
Çiz Tahmin Et (oda içi): salon, sıra, kelime seçimi, çizgi doğrulama, tahmin (yanlış, yakın, doğru), puan,
tur sonu, oyun sonu, ayrılma. Kelime yalnızca çizene (ve bilene) gider.
"""
from contextlib import ExitStack

from app.realtime.draw import distance, normalize
from tests.test_activities import join, new_room
from tests.test_api import me, new_guest, receive_until


def test_normalize_and_distance():
    assert normalize("  Kaplumbağa ") == normalize("KAPLUMBAGA") == "kaplumbaga"
    assert normalize("İSKELET") == normalize("iskelet")
    assert normalize("diş fırçası") == "disfircasi"
    assert distance("kaplumbaga", "kaplumbaa") == 1 and distance("kedi", "kopek") > 1


def test_draw_game_round_trip(client, monkeypatch):
    from app.realtime.draw import draw_games

    monkeypatch.setattr(draw_games, "reveal_seconds", 0.2)
    monkeypatch.setattr(draw_games, "finished_seconds", 0.3)
    a, b, watcher = new_guest(client), new_guest(client), new_guest(client)
    a_id, b_id = me(client, a)["id"], me(client, b)["id"]
    room = new_room(client, a, "Çizim")
    with ExitStack() as stack:
        sa, sb, sw = (join(stack, client, room["id"], h) for h in (a, b, watcher))

        sa.send_json({"event": "draw:open", "payload": {}})
        lobby = receive_until(sw, "draw:updated")["game"]
        assert lobby["phase"] == "lobby" and lobby["host"]["id"] == a_id
        sa.send_json({"event": "draw:start", "payload": {}})
        assert receive_until(sa, "error")["code"] == "draw_too_few"
        sb.send_json({"event": "draw:start", "payload": {}})          # katılmamış biri başlatamaz
        assert receive_until(sb, "error")["code"] == "not_host"
        sb.send_json({"event": "draw:join", "payload": {}})
        assert len(receive_until(sw, "draw:updated")["game"]["players"]) == 2

        sa.send_json({"event": "draw:start", "payload": {}})
        choosing = receive_until(sw, "draw:updated")["game"]
        assert choosing["phase"] == "choosing" and choosing["drawer_id"] == a_id and choosing["rounds"] == 4
        words = receive_until(sa, "draw:choices")["words"]
        assert len(words) == 3

        # Seçmeden önce çizmek, başkasının seçmesi yasak
        sb.send_json({"event": "draw:pick", "payload": {"index": 0}})
        assert receive_until(sb, "error")["code"] == "not_drawer"
        sa.send_json({"event": "draw:pick", "payload": {"index": 1}})
        assert receive_until(sa, "draw:word")["word"] == words[1]
        drawing = receive_until(sw, "draw:updated")["game"]
        assert drawing["phase"] == "drawing" and drawing["word"] is None
        assert len(drawing["hint"]) == len(words[1]) and words[1] not in str(drawing)   # kelime gizli

        # Çizgi: yalnızca çizen; nokta ve renk sınırlı
        stroke = {"id": "s1", "color": "#e23d4f", "size": 8, "points": [[10, 20], [30, 40]]}
        sb.send_json({"event": "draw:stroke", "payload": stroke})
        assert receive_until(sb, "error")["code"] == "not_drawer"
        sa.send_json({"event": "draw:stroke", "payload": {**stroke, "color": "red"}})
        assert receive_until(sa, "error")["code"] == "invalid_stroke"
        sa.send_json({"event": "draw:stroke", "payload": {**stroke, "points": [[10, 2000]]}})
        assert receive_until(sa, "error")["code"] == "invalid_stroke"
        sa.send_json({"event": "draw:stroke", "payload": stroke})
        assert receive_until(sw, "draw:stroke")["points"] == [[10, 20], [30, 40]]
        sa.send_json({"event": "draw:stroke", "payload": {**stroke, "points": [[50, 60]]}})
        receive_until(sw, "draw:stroke")
        # Odaya sonradan bakan çizimin tamamını alır (aynı çizginin parçaları birleşik)
        sw.send_json({"event": "draw:sync", "payload": {}})
        canvas = receive_until(sw, "draw:canvas")["strokes"]
        assert canvas == [{"id": "s1", "color": "#e23d4f", "size": 8, "points": [[10, 20], [30, 40], [50, 60]]}]
        sa.send_json({"event": "draw:undo", "payload": {}})
        assert receive_until(sw, "draw:undo")["id"] == "s1"

        # Tahminler: izleyici ve çizen tahmin edemez; yanlış yayınlanır, doğru yazı olarak yayınlanmaz
        sw.send_json({"event": "draw:guess", "payload": {"text": words[1]}})
        assert receive_until(sw, "error")["code"] == "cannot_guess"
        sb.send_json({"event": "draw:guess", "payload": {"text": "zzzz"}})
        wrong = receive_until(sw, "draw:guess")
        assert wrong["correct"] is False and wrong["text"] == "zzzz" and wrong["user"]["id"] == b_id
        sb.send_json({"event": "draw:guess", "payload": {"text": words[1].upper()}})
        right = receive_until(sw, "draw:guess")
        assert right["correct"] and right["points"] >= 100 and "text" not in right
        assert receive_until(sb, "draw:word")["word"] == words[1]
        # Herkes bildi: tur biter, kelime açıklanır, puanlar yazılır
        reveal = receive_until(sw, "draw:updated")["game"]
        while reveal["phase"] != "reveal":
            reveal = receive_until(sw, "draw:updated")["game"]
        assert reveal["word"] == words[1]
        assert reveal["scores"][str(b_id)] == right["points"] and reveal["scores"][str(a_id)] == 25

        # Sıradaki tur: B çizer
        nxt = receive_until(sw, "draw:updated")["game"]
        while nxt["phase"] != "choosing":
            nxt = receive_until(sw, "draw:updated")["game"]
        assert nxt["drawer_id"] == b_id and nxt["round"] == 2

        # Çizen oyundan ayrılırsa 2 kişinin altına düşülür: oyun biter, sonra kapanır
        sb.send_json({"event": "draw:leave", "payload": {}})
        done = receive_until(sw, "draw:updated")["game"]
        while done and done["phase"] != "finished":
            done = receive_until(sw, "draw:updated")["game"]
        assert done["phase"] == "finished"
        assert receive_until(sw, "draw:updated")["game"] is None


def test_draw_close_guess_and_lobby_rules(client):
    from app.realtime.draw import draw_games

    a, b = new_guest(client), new_guest(client)
    room = new_room(client, a, "Yakın")
    with ExitStack() as stack:
        sa, sb = (join(stack, client, room["id"], h) for h in (a, b))
        sb.send_json({"event": "draw:join", "payload": {}})
        assert receive_until(sb, "error")["code"] == "not_found"
        sa.send_json({"event": "draw:open", "payload": {}})
        receive_until(sb, "draw:updated")
        sb.send_json({"event": "draw:open", "payload": {}})
        assert receive_until(sb, "error")["code"] == "draw_exists"
        sb.send_json({"event": "draw:join", "payload": {}})
        receive_until(sa, "draw:updated")
        sa.send_json({"event": "draw:start", "payload": {}})
        receive_until(sa, "draw:choices")
        sa.send_json({"event": "draw:pick", "payload": {"index": 0}})
        word = receive_until(sa, "draw:word")["word"]
        game = draw_games.get(room["id"])
        game.word = "kaplumbağa"                         # yakın tahmini denemek için bilinen kelime
        sb.send_json({"event": "draw:guess", "payload": {"text": "kaplumbaa"}})
        assert receive_until(sb, "draw:close")["text"] == "kaplumbaa"
        assert word
        # Açan kişi salondan değil, oyundan ayrılınca da oyun 2 kişinin altına düşer ve biter
        sa.send_json({"event": "draw:leave", "payload": {}})
        finished = receive_until(sb, "draw:updated")["game"]
        while finished["phase"] != "finished":
            finished = receive_until(sb, "draw:updated")["game"]
        draw_games.drop_room(room["id"])

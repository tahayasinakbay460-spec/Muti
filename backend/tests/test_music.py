"""
Oda / canlı yayın müziği testleri: yükleme kuralları, kendi şarkısı kuralı, yetki, odaya duyuru,
sıradaki şarkıya kendiliğinden geçme, hesap silinince şarkıların silinmesi; canlı yayında yönetim.
"""
import time
from contextlib import ExitStack

from tests.conftest import API
from tests.test_activities import join
from tests.test_admin import make_host
from tests.test_api import me, new_guest, receive_until
from tests.test_social import register

MP3 = b"ID3\x04\x00\x00\x00\x00\x00\x00" + b"\x00" * 200
OGG = b"OggS" + b"\x00" * 200


def upload_track(client, headers, data=MP3, title="Benim Şarkım.mp3", duration=180):
    return client.post(f"{API}/music", headers={**headers, "Content-Type": "audio/mpeg"},
                       params={"title": title, "duration": duration}, content=data)


def test_music_upload_rules(client):
    guest = new_guest(client)
    assert upload_track(client, guest).json()["code"] == "guest_cannot_upload"
    user = register(client, "muzik_yukleyen")
    assert upload_track(client, user, b"<html>nope</html>").json()["code"] == "invalid_audio_file"
    assert upload_track(client, user, b"").json()["code"] == "empty_file"
    assert upload_track(client, user, duration=0).json()["code"] == "invalid_duration"
    assert upload_track(client, user, duration=31 * 60).json()["code"] == "invalid_duration"

    track = upload_track(client, user, title="  yaz_aksami.MP3 ").json()
    assert track["title"] == "yaz aksami" and track["duration_seconds"] == 180
    file = client.get(track["url"])
    assert file.status_code == 200 and file.headers["content-type"] == "audio/mpeg"
    assert file.headers["x-content-type-options"] == "nosniff"
    ogg = upload_track(client, user, OGG).json()
    assert client.get(ogg["url"]).headers["content-type"] == "audio/ogg"
    assert [t["id"] for t in client.get(f"{API}/music/mine", headers=user).json()] == [ogg["id"], track["id"]]

    # Başkası silemez; sahibi silince dosya da gider
    other = register(client, "muzik_baskasi")
    assert client.delete(f"{API}/music/{track['id']}", headers=other).status_code == 404
    assert client.delete(f"{API}/music/{track['id']}", headers=user).status_code == 204
    assert client.get(track["url"]).status_code == 404
    # Tahmin edilmeye çalışılan / bozuk ad
    assert client.get(f"{API}/music/files/..%2F..%2F.env").status_code == 404


def test_room_music_flow(client):
    host, admin, listener = register(client, "muzik_oda_sahibi"), register(client, "muzik_yonetici"), new_guest(client)
    admin_id = me(client, admin)["id"]
    room = client.post(f"{API}/rooms", headers=host, json={"title": "Müzikli oda"}).json()
    rooms = f"{API}/rooms/{room['id']}"
    first, second = upload_track(client, host).json(), upload_track(client, host, title="İkinci").json()
    admins_track = upload_track(client, admin).json()

    with ExitStack() as stack:
        listener_socket = join(stack, client, room["id"], listener)
        # Dinleyici müzik açamaz; kimse başkasının şarkısını çalamaz
        assert client.put(f"{rooms}/music", headers=listener, json={"track_ids": [first["id"]]}).json()["code"] == "not_room_moderator"
        assert client.put(f"{rooms}/music", headers=host, json={"track_ids": [admins_track["id"]]}).json()["code"] == "not_your_track"
        assert client.put(f"{rooms}/music", headers=host, json={"track_ids": [999999]}).json()["code"] == "not_your_track"

        started = client.put(f"{rooms}/music", headers=host, json={"track_ids": [first["id"], second["id"], first["id"]]})
        assert started.status_code == 200, started.text
        music = started.json()
        assert music["track"]["id"] == first["id"] and len(music["playlist"]) == 2 and music["paused"] is False
        assert receive_until(listener_socket, "room:music_updated")["music"]["track"]["id"] == first["id"]
        # Geç gelen, odaya girişteki durumdan görür
        assert client.get(f"{rooms}/activities", headers=listener).json()["music"]["track"]["id"] == first["id"]

        control = f"{rooms}/music/control"
        paused = client.post(control, headers=host, json={"action": "pause"}).json()
        assert paused["paused"] is True
        assert client.post(control, headers=host, json={"action": "play"}).json()["paused"] is False
        assert client.post(control, headers=host, json={"action": "next"}).json()["track"]["id"] == second["id"]
        assert client.post(control, headers=host, json={"action": "next"}).json()["index"] == 0   # başa sarar
        assert client.post(control, headers=host, json={"action": "previous"}).json()["index"] == 1
        sought = client.post(control, headers=host, json={"action": "seek", "position": 3000}).json()
        assert sought["position"] == second["duration_seconds"]   # şarkının sonundan öteye gidilmez
        assert client.post(control, headers=listener, json={"action": "pause"}).status_code == 403

        # Oda yöneticisi de yönetebilir (kendi şarkısını çalabilir)
        assert client.put(f"{rooms}/roles/{admin_id}", headers=host, json={"role": "admin"}).status_code == 200
        by_admin = client.put(f"{rooms}/music", headers=admin, json={"track_ids": [admins_track["id"]]}).json()
        assert by_admin["set_by"]["id"] == admin_id

        # Çalan şarkı silinirse listeden çıkar; liste boşalınca müzik durur
        assert client.delete(f"{API}/music/{admins_track['id']}", headers=admin).status_code == 204
        # Odadakilere "müzik bitti" (null) duyurusu gider (öncesindeki kontrol duyuruları atlanır)
        while receive_until(listener_socket, "room:music_updated")["music"] is not None:
            pass
        assert client.get(f"{rooms}/activities", headers=listener).json()["music"] is None

        client.put(f"{rooms}/music", headers=host, json={"track_ids": [first["id"]]})
        assert client.delete(f"{rooms}/music", headers=listener).status_code == 403
        assert client.delete(f"{rooms}/music", headers=host).status_code == 204
        assert client.get(f"{rooms}/activities", headers=listener).json()["music"] is None
        assert client.post(control, headers=host, json={"action": "play"}).status_code == 404


def test_room_music_advances_to_next_track(client):
    host = register(client, "muzik_sirasi")
    room = client.post(f"{API}/rooms", headers=host, json={"title": "Sıra"}).json()
    short = upload_track(client, host, title="Kısa", duration=1).json()
    other = upload_track(client, host, title="Sonraki").json()
    client.put(f"{API}/rooms/{room['id']}/music", headers=host, json={"track_ids": [short["id"], other["id"]]})
    deadline = time.time() + 5
    while time.time() < deadline:
        music = client.get(f"{API}/rooms/{room['id']}/activities", headers=host).json()["music"]
        if music["track"]["id"] == other["id"]:
            break
        time.sleep(0.2)
    assert music["track"]["id"] == other["id"]


def test_account_deletion_removes_tracks(client):
    user = register(client, "muzik_silinecek")
    url = upload_track(client, user).json()["url"]
    assert client.request("DELETE", f"{API}/users/me", headers=user, json={"password": "gizli123"}).status_code == 204
    assert client.get(url).status_code == 404


def test_live_room_moderation(client):
    """Yayın odası da bir oda: yönetici yapma, sohbette susturma, yayından atma çalışır."""
    streamer, viewer, helper = register(client, "yayin_yoneten"), new_guest(client), new_guest(client)
    viewer_id, helper_id = me(client, viewer)["id"], me(client, helper)["id"]
    make_host(client, streamer)
    room = client.post(f"{API}/rooms/live", headers=streamer, json={}).json()
    rooms = f"{API}/rooms/{room['id']}"
    with ExitStack() as stack:
        join(stack, client, room["id"], streamer)
        join(stack, client, room["id"], viewer)
        join(stack, client, room["id"], helper)
        assert {m["user"]["id"] for m in client.get(f"{rooms}/members", headers=streamer).json()} >= {viewer_id, helper_id}
        assert client.put(f"{rooms}/roles/{helper_id}", headers=streamer, json={"role": "admin"}).json()["admin_ids"] == [helper_id]
        # Yönetici izleyiciyi susturabilir ama yönetici atayamaz
        assert client.put(f"{rooms}/chat-mutes/{viewer_id}", headers=helper, json={"minutes": 5}).status_code == 204
        assert client.put(f"{rooms}/roles/{viewer_id}", headers=helper, json={"role": "admin"}).json()["code"] == "not_room_host"
        assert client.post(f"{rooms}/kicks/{viewer_id}", headers=helper).status_code == 204
        assert client.put(f"{rooms}/roles/{helper_id}", headers=streamer, json={"role": "listener"}).json()["admin_ids"] == []


def test_music_stops_when_live_ends(client):
    """Yayın bitince müzik de durur (arkada çalmaya devam etmesin)."""
    streamer = register(client, "muzikli_yayinci")
    make_host(client, streamer)
    room = client.post(f"{API}/rooms/live", headers=streamer, json={}).json()
    rooms = f"{API}/rooms/{room['id']}"
    track = upload_track(client, streamer).json()
    with ExitStack() as stack:
        join(stack, client, room["id"], streamer)
        assert client.post(f"{rooms}/camera", headers=streamer).status_code == 200
        assert client.put(f"{rooms}/music", headers=streamer, json={"track_ids": [track["id"]]}).status_code == 200
        assert client.delete(f"{rooms}/camera", headers=streamer).status_code == 204
        assert client.get(f"{rooms}/activities", headers=streamer).json()["music"] is None

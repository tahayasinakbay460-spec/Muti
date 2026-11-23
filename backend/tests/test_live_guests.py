"""
Canlı yayına konuk alma ve yayın PK'si testleri: davet / kabul / inme, yetkiler, sahne sınırı,
konuğun görüntü gönderme izni, PK takımları (kişi bazlı), hediyenin takıma yazılması, yayın bitince PK'nin bitmesi.
"""
from contextlib import ExitStack

from app.services import live_service
from tests.conftest import API
from tests.test_activities import join
from tests.test_admin import make_host
from tests.test_api import me, new_guest, receive_until, wait_until_registered
from tests.test_social import register


def token_of(headers):
    return headers["Authorization"].removeprefix("Bearer ")


def open_live(client, name):
    streamer = register(client, name)
    make_host(client, streamer)
    room = client.post(f"{API}/rooms/live", headers=streamer, json={}).json()
    return streamer, room, f"{API}/rooms/{room['id']}"


def test_guests_need_sfu(client):
    """Mesh'te (testlerin varsayılanı) konuk alınamaz: telefon çok kişilik görüntüyü taşıyamaz."""
    streamer, room, rooms = open_live(client, "konuk_mesh")
    viewer = new_guest(client)
    with ExitStack() as stack:
        join(stack, client, room["id"], streamer)
        join(stack, client, room["id"], viewer)
        client.post(f"{rooms}/camera", headers=streamer)
        code = client.post(f"{rooms}/live/invites/{me(client, viewer)['id']}", headers=streamer).json()["code"]
        assert code == "guests_unsupported"


def test_live_guest_and_pk_flow(client, monkeypatch):
    monkeypatch.setattr(live_service.voice_provider, "supports_live_guests", True)
    streamer, room, rooms = open_live(client, "konuklu_yayinci")
    guest, fan, outsider = new_guest(client), new_guest(client), new_guest(client)
    streamer_id, guest_id, fan_id = me(client, streamer)["id"], me(client, guest)["id"], me(client, fan)["id"]

    with ExitStack() as stack:
        # Yayın kapalıyken davet olmaz
        assert client.post(f"{rooms}/live/invites/{guest_id}", headers=streamer).json()["code"] == "live_not_running"
        join(stack, client, room["id"], streamer)
        guest_room = join(stack, client, room["id"], guest)
        fan_room = join(stack, client, room["id"], fan)
        client.post(f"{rooms}/camera", headers=streamer)

        # Yalnızca yayıncı davet eder; yayını izlemeyen davet edilemez; yayıncı kendini davet edemez
        assert client.post(f"{rooms}/live/invites/{guest_id}", headers=fan).json()["code"] == "not_streamer"
        assert client.post(f"{rooms}/live/invites/{me(client, outsider)['id']}", headers=streamer).json()["code"] == "not_in_room"
        assert client.post(f"{rooms}/live/invites/{streamer_id}", headers=streamer).json()["code"] == "already_on_stage"
        # Davetsiz katılınamaz
        assert client.post(f"{rooms}/live/guests", headers=fan).json()["code"] == "invite_expired"

        # Davet kişiye özel kanaldan gelir
        inbox = stack.enter_context(client.websocket_connect(f"/ws/me?token={token_of(guest)}"))
        wait_until_registered(inbox)
        assert client.post(f"{rooms}/live/invites/{guest_id}", headers=streamer).status_code == 204
        invite = receive_until(inbox, "live:guest_invite")
        assert invite["room_id"] == room["id"] and invite["from"]["id"] == streamer_id

        # İzleyiciyken görüntü gönderemez, kabul edince gönderebilir
        assert client.get(f"{rooms}/camera/join", headers=guest).json()["can_publish"] is False
        joined = client.post(f"{rooms}/live/guests", headers=guest).json()
        assert joined["guests"] == [guest_id]
        # Yayın başlarkenki (konuksuz) duyuru da sırada: konuklu olanı bekle
        while receive_until(fan_room, "room:camera_updated")["camera"]["guests"] != [guest_id]:
            pass
        assert client.get(f"{rooms}/camera/join", headers=guest).json()["can_publish"] is True
        assert client.get(f"{rooms}/activities", headers=fan).json()["camera"]["guests"] == [guest_id]
        # Davet bir kez kullanılır
        assert client.post(f"{rooms}/live/guests", headers=guest).json()["code"] == "invite_expired"

        # PK: sahnede 2 kişi → yayıncı kırmızı, konuk mavi
        pk = client.post(f"{rooms}/pk", headers=streamer, json={"minutes": 1}).json()
        assert (pk["red_users"], pk["blue_users"]) == ([streamer_id], [guest_id])
        sent = client.post(f"{API}/gifts/send", headers=fan, json={"receiver_id": guest_id, "gift_id": 1, "room_id": room["id"]})
        assert sent.status_code == 200, sent.text
        scores = client.get(f"{rooms}/activities", headers=fan).json()["pk"]
        assert scores["blue"] > 0 and scores["red"] == 0
        client.post(f"{API}/gifts/send", headers=fan, json={"receiver_id": streamer_id, "gift_id": 1, "room_id": room["id"]})
        assert client.get(f"{rooms}/activities", headers=fan).json()["pk"]["red"] > 0

        # Konuğu başkası indiremez; konuk kendisi iner
        assert client.delete(f"{rooms}/live/guests/{guest_id}", headers=fan).status_code == 403
        assert client.delete(f"{rooms}/live/guests/{guest_id}", headers=guest).status_code == 204
        assert client.get(f"{rooms}/activities", headers=fan).json()["camera"]["guests"] == []
        assert client.delete(f"{rooms}/live/guests/{guest_id}", headers=streamer).status_code == 404
        # Sahnede tek kişi kalınca yeni PK açılamaz (önceki de sürüyor)
        assert client.post(f"{rooms}/pk", headers=streamer, json={"minutes": 1}).status_code in (400, 409)

        # Yayın bitince PK sonuçlanır
        assert client.delete(f"{rooms}/camera", headers=streamer).status_code == 204
        ended = client.get(f"{rooms}/activities", headers=fan).json()["pk"]
        assert ended["status"] == "ended" and ended["winner"] in ("red", "blue", "draw")
        del guest_room, fan_id


def test_pk_needs_even_stage_and_stage_limit(client, monkeypatch):
    monkeypatch.setattr(live_service.voice_provider, "supports_live_guests", True)
    monkeypatch.setattr(live_service, "MAX_STAGE", 2)
    streamer, room, rooms = open_live(client, "tek_kisilik_yayin")
    first, second = new_guest(client), new_guest(client)
    first_id, second_id = me(client, first)["id"], me(client, second)["id"]
    with ExitStack() as stack:
        join(stack, client, room["id"], streamer)
        join(stack, client, room["id"], first)
        join(stack, client, room["id"], second)
        client.post(f"{rooms}/camera", headers=streamer)
        # Yalnızca yayıncı sahnedeyken PK yok
        assert client.post(f"{rooms}/pk", headers=streamer, json={"minutes": 1}).json()["code"] == "pk_needs_even_stage"
        client.post(f"{rooms}/live/invites/{first_id}", headers=streamer)
        client.post(f"{rooms}/live/guests", headers=first)
        # Sahne dolu (bu testte en fazla 2 kişi)
        assert client.post(f"{rooms}/live/invites/{second_id}", headers=streamer).json()["code"] == "stage_full"
        # Yayıncı konuğu indirebilir
        assert client.delete(f"{rooms}/live/guests/{first_id}", headers=streamer).status_code == 204

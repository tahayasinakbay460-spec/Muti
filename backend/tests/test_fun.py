"""
Oda canlılığı testleri: kırmızı zarf (açılma süresi, bir kez kapma, toplamın aşılmaması, süre dolunca
iade), şans çarkı (ücret + kazanç defterde, aynı istek iki kez çevirmez), şifreli oda (yanlış deneme
sınırı, şifresiz WebSocket girişi reddi), hoş geldin mesajı, oda seviyesi, profil hediye duvarı.
"""
from contextlib import ExitStack
from datetime import timedelta

import pytest
from starlette.websockets import WebSocketDisconnect

from app import jobs
from app.core.database import utcnow
from app.services import red_packet_service, room_service, wheel_service
from tests.conftest import API
from tests.test_activities import join, token
from tests.test_api import me, new_guest, receive_until
from tests.test_engagement import rich_guest
from tests.test_social import register


def test_red_packet_flow_and_refund(client, monkeypatch):
    host, sender, fan, outsider = register(client, "zarf_oda"), rich_guest(client), new_guest(client), new_guest(client)
    room = client.post(f"{API}/rooms", headers=host, json={"title": "Zarf odası"}).json()
    packets = f"{API}/rooms/{room['id']}/red-packets"
    with ExitStack() as stack:
        join(stack, client, room["id"], host)
        sender_socket = join(stack, client, room["id"], sender)
        join(stack, client, room["id"], fan)
        assert client.post(packets, headers=outsider, json={"coins": 500, "count": 2}).json()["code"] == "not_in_room"
        assert client.post(packets, headers=sender, json={"coins": 100, "count": 200}).status_code == 422
        before = me(client, sender)["coin_balance"]
        key = {"Idempotency-Key": "zarf-istegi-0001"}
        sent = client.post(packets, headers={**sender, **key}, json={"coins": 1000, "count": 2})
        assert sent.status_code == 201, sent.text
        packet = sent.json()
        assert me(client, sender)["coin_balance"] == before - 1000
        # Aynı istek tekrar gelirse ikinci zarf açılmaz
        assert client.post(packets, headers={**sender, **key}, json={"coins": 1000, "count": 2}).json()["code"] == "duplicate_request"
        assert receive_until(sender_socket, "room:red_packet")["packet"]["id"] == packet["id"]
        assert [p["id"] for p in client.get(packets, headers=fan).json()] == [packet["id"]]

        claim = f"{packets}/{packet['id']}/claim"
        assert client.post(claim, headers=fan).json()["code"] == "packet_not_open"
        later = utcnow() + timedelta(seconds=red_packet_service.OPEN_DELAY_SECONDS + 1)
        monkeypatch.setattr(red_packet_service, "utcnow", lambda: later)
        first = client.post(claim, headers=fan).json()
        assert first["coins"] >= 1 and first["remaining_count"] == 1
        assert client.post(claim, headers=fan).json()["code"] == "already_claimed"
        assert client.post(claim, headers=outsider).json()["code"] == "not_in_room"
        second = client.post(claim, headers=host).json()
        # Toplam tam olarak bırakılan coin: ne fazla ne eksik
        assert first["coins"] + second["coins"] == 1000 and second["remaining_count"] == 0
        assert client.post(claim, headers=sender).json()["code"] == "packet_empty"

        # İkinci zarf: biri kapar, süre dolar → kalan gönderene döner (bir kez)
        rest = client.post(packets, headers=sender, json={"coins": 500, "count": 5}).json()
        opened = later + timedelta(seconds=red_packet_service.OPEN_DELAY_SECONDS + 1)
        monkeypatch.setattr(red_packet_service, "utcnow", lambda: opened)
        taken = client.post(f"{packets}/{rest['id']}/claim", headers=fan).json()["coins"]
        after_send = me(client, sender)["coin_balance"]
        expired = opened + timedelta(minutes=red_packet_service.EXPIRE_MINUTES + 1)
        monkeypatch.setattr(red_packet_service, "utcnow", lambda: expired)
        assert client.post(f"{packets}/{rest['id']}/claim", headers=host).json()["code"] == "packet_expired"
        client.portal.call(jobs.run_once)
        client.portal.call(jobs.run_once)   # ikinci kez iade etmez
        assert me(client, sender)["coin_balance"] - after_send == 500 - taken


def test_split_share_never_leaves_someone_empty():
    for coins, count in ((5, 5), (100, 3), (1000, 50), (7, 2)):
        remaining_coins, remaining_count, total = coins, count, 0
        while remaining_count:
            share = red_packet_service.split_share(remaining_coins, remaining_count)
            assert 1 <= share <= remaining_coins - (remaining_count - 1)
            remaining_coins, remaining_count, total = remaining_coins - share, remaining_count - 1, total + share
        assert total == coins


def test_lucky_wheel(client):
    player = rich_guest(client)
    info = client.get(f"{API}/wheel", headers=player).json()
    assert info["cost"] == wheel_service.COST and len(info["prizes"]) == len(wheel_service.PRIZES)
    assert 0.6 < wheel_service.expected_return() < 0.95   # uygulama zarar etmez, oyuncu da hep kaybetmez
    before = me(client, player)["coin_balance"]
    key = {"Idempotency-Key": "cark-istegi-0001"}
    spun = client.post(f"{API}/wheel/spin", headers={**player, **key})
    assert spun.status_code == 200, spun.text
    result = spun.json()
    assert result["coin_balance"] == before - wheel_service.COST + result["coins_won"]
    assert result["prize"]["label"] == wheel_service.PRIZES[result["prize_index"]][1]
    assert client.post(f"{API}/wheel/spin", headers={**player, **key}).json()["code"] == "duplicate_request"
    assert me(client, player)["coin_balance"] == result["coin_balance"]


def test_locked_room_and_welcome_message(client):
    host, admin, guest, stranger = register(client, "sifreli_oda"), new_guest(client), new_guest(client), new_guest(client)
    room = client.post(f"{API}/rooms", headers=host, json={"title": "Gizli oda"}).json()
    rooms = f"{API}/rooms/{room['id']}"
    assert client.patch(rooms, headers=host, json={"password": "12ab"}).status_code == 422
    updated = client.patch(rooms, headers=host, json={"password": "4321", "welcome_message": "  Hoş geldin, kurallara uy!  "}).json()
    assert updated["is_locked"] is True and updated["welcome_message"] == "Hoş geldin, kurallara uy!"
    client.put(f"{rooms}/roles/{me(client, admin)['id']}", headers=host, json={"role": "admin"})
    seen = client.get(rooms, headers=guest).json()
    assert seen["needs_password"] is True and "password_hash" not in seen
    assert client.get(rooms, headers=admin).json()["needs_password"] is False

    # Şifresiz WebSocket girişi reddedilir
    with client.websocket_connect(f"/ws/rooms/{room['id']}?token={token(guest)}") as socket:
        with pytest.raises(WebSocketDisconnect) as closed:
            socket.receive_json()
    assert closed.value.code == 4423

    # Yanlış şifre: 5 denemeden sonra 10 dakika kilit
    for _ in range(room_service.MAX_PASSWORD_ATTEMPTS):
        assert client.post(f"{rooms}/unlock", headers=stranger, json={"password": "0000"}).json()["code"] == "wrong_room_password"
    assert client.post(f"{rooms}/unlock", headers=stranger, json={"password": "4321"}).json()["code"] == "too_many_attempts"

    assert client.post(f"{rooms}/unlock", headers=guest, json={"password": "4321"}).status_code == 204
    assert client.get(rooms, headers=guest).json()["needs_password"] is False
    with ExitStack() as stack:
        join(stack, client, room["id"], guest)
        join(stack, client, room["id"], admin)   # yönetici şifresiz girer
    # Şifre kaldırılınca herkes girer
    assert client.patch(rooms, headers=host, json={"password": ""}).json()["is_locked"] is False


def test_room_level_and_gift_wall(client):
    assert room_service.room_level(0) == {"level": 1, "gift_total": 0, "next_level_at": 1_000}
    assert room_service.room_level(5_000)["level"] == 3
    assert room_service.room_level(10**9)["next_level_at"] is None
    host, fan = register(client, "seviyeli_oda"), rich_guest(client)
    host_id = me(client, host)["id"]
    room = client.post(f"{API}/rooms", headers=host, json={"title": "Seviye"}).json()
    with ExitStack() as stack:
        join(stack, client, room["id"], fan)
        for _ in range(2):
            client.post(f"{API}/gifts/send", headers=fan, json={"receiver_id": host_id, "gift_id": 1, "room_id": room["id"], "quantity": 3})
    detail = client.get(f"{API}/rooms/{room['id']}", headers=fan).json()
    assert detail["gift_total"] > 0 and detail["level"] >= 1
    wall = client.get(f"{API}/users/{host_id}/gift-wall", headers=fan).json()
    assert wall[0]["id"] == 1 and wall[0]["count"] == 6

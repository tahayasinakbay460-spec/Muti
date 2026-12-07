"""
VIP 2.0 ayrıcalıkları: oda teması (VIP 2 / hareketli VIP 3), kendi arka planı (VIP 4), GIF (VIP 6),
atılmama (VIP 5), susturulmama (VIP 7), gizli ziyaret (VIP 5), özel ID (VIP 7). Yetki her zaman sunucuda.
"""
from contextlib import ExitStack
from datetime import timedelta

from app.core.database import SessionLocal, utcnow
from app.models import User
from tests.conftest import API, PNG, upload
from tests.test_activities import join
from tests.test_api import me, new_guest
from tests.test_social import register

GIF = b"GIF89a" + b"\x01\x00\x01\x00\x00\x00\x00" + b"\x00" * 30


def set_vip(client, user_id: int, level: int) -> None:
    async def write():
        async with SessionLocal() as db:
            user = await db.get(User, user_id)
            user.vip_level, user.vip_expires_at = level, utcnow() + timedelta(days=30)
            await db.commit()
    client.portal.call(write)


def test_room_theme_and_background_need_vip(client):
    host = register(client, "temali_oda")
    host_id = me(client, host)["id"]
    room = client.post(f"{API}/rooms", headers=host, json={"title": "Tema"}).json()
    rooms = f"{API}/rooms/{room['id']}"
    assert client.patch(rooms, headers=host, json={"theme": "city"}).json()["code"] == "vip_level_required"
    set_vip(client, host_id, 2)
    assert client.patch(rooms, headers=host, json={"theme": "uydurma"}).json()["code"] == "invalid_theme"
    assert client.patch(rooms, headers=host, json={"theme": "city"}).json()["theme"] == "city"
    assert client.patch(rooms, headers=host, json={"theme": "galaxy"}).json()["code"] == "vip_level_required"   # hareketli: VIP 3
    set_vip(client, host_id, 3)
    assert client.patch(rooms, headers=host, json={"theme": "galaxy"}).json()["theme"] == "galaxy"

    # Kendi arka planı VIP 4+; başkasının yüklediği görsel seçilemez
    background = upload(client, host, "room_background").json()["url"]
    assert client.patch(rooms, headers=host, json={"background_url": background}).json()["code"] == "vip_level_required"
    set_vip(client, host_id, 4)
    assert client.patch(rooms, headers=host, json={"background_url": background}).json()["background_url"] == background
    other = upload(client, register(client, "baskasinin_arkaplani"), "room_background").json()["url"]
    assert client.patch(rooms, headers=host, json={"background_url": other}).json()["code"] == "invalid_background"
    assert client.patch(rooms, headers=host, json={"background_url": "", "theme": ""}).json()["background_url"] is None

    # GIF: yalnızca avatar / oda arka planı ve VIP 6+
    assert upload(client, host, "room_background", GIF, "image/gif").json()["code"] == "vip_level_required"
    set_vip(client, host_id, 6)
    assert upload(client, host, "moment", GIF, "image/gif").json()["code"] == "gif_not_allowed"
    gif = upload(client, host, "room_background", GIF, "image/gif").json()["url"]
    assert gif.endswith(".gif") and client.get(gif).headers["content-type"] == "image/gif"
    assert client.patch(rooms, headers=host, json={"background_url": gif}).json()["background_url"] == gif
    assert upload(client, host, "avatar", PNG).status_code == 201


def test_vip_protection_from_admins(client):
    host, admin, vip = register(client, "korumali_oda"), new_guest(client), new_guest(client)
    admin_id, vip_id = me(client, admin)["id"], me(client, vip)["id"]
    room = client.post(f"{API}/rooms", headers=host, json={"title": "Koruma"}).json()
    rooms = f"{API}/rooms/{room['id']}"
    client.put(f"{rooms}/roles/{admin_id}", headers=host, json={"role": "admin"})
    with ExitStack() as stack:
        join(stack, client, room["id"], vip)
        set_vip(client, vip_id, 7)
        # VIP 7: yönetici susturamaz, atamaz; oda sahibi yapabilir
        assert client.put(f"{rooms}/chat-mutes/{vip_id}", headers=admin, json={"minutes": 5}).json()["code"] == "vip_protected"
        assert client.put(f"{rooms}/mic-blocks/{vip_id}", headers=admin).json()["code"] == "vip_protected"
        assert client.post(f"{rooms}/kicks/{vip_id}", headers=admin).json()["code"] == "vip_protected"
        assert client.put(f"{rooms}/chat-mutes/{vip_id}", headers=host, json={"minutes": 5}).status_code == 204
        assert client.delete(f"{rooms}/chat-mutes/{vip_id}", headers=admin).status_code == 204   # kaldırmak serbest
        assert client.post(f"{rooms}/kicks/{vip_id}", headers=host).status_code == 204


def test_hidden_visit_and_vanity_id(client):
    visited, visitor = register(client, "ziyaret_edilen"), new_guest(client)
    visited_id, visitor_id = me(client, visited)["id"], me(client, visitor)["id"]
    set_vip(client, visitor_id, 5)
    client.get(f"{API}/users/{visited_id}", headers=visitor)
    assert visitor_id not in [v["user"]["id"] for v in client.get(f"{API}/users/me/visitors", headers=visited).json()]

    vanity = f"{API}/vip/vanity-id"
    assert client.put(vanity, headers=visitor, json={"vanity_id": "888888"}).json()["code"] == "vip_level_required"
    set_vip(client, visitor_id, 7)
    assert client.put(vanity, headers=visitor, json={"vanity_id": "12"}).status_code == 422
    assert client.put(vanity, headers=visitor, json={"vanity_id": str(visited_id)}).json()["code"] == "vanity_id_taken"
    assert client.put(vanity, headers=visitor, json={"vanity_id": "8888888"}).json()["vanity_id"] == "8888888"
    assert me(client, visitor)["vanity_id"] == "8888888"
    rival = new_guest(client)
    set_vip(client, me(client, rival)["id"], 7)
    assert client.put(vanity, headers=rival, json={"vanity_id": "8888888"}).json()["code"] == "vanity_id_taken"
    assert client.put(vanity, headers=visitor, json={"vanity_id": ""}).json()["vanity_id"] is None


def test_free_photo_themes_and_seat_count(client):
    """Fotoğraf temaları VIP istemez; yeni oda 16 koltuk, sahibi 8/12/16 seçer, azalınca fazlalar iner."""
    host = register(client, "koltuk_sahibi")
    guest = register(client, "koltuk_misafiri")
    room = client.post(f"{API}/rooms", headers=host, json={"title": "Koltuk"}).json()
    rooms = f"{API}/rooms/{room['id']}"
    assert len(room["seats"]) == 16
    assert client.patch(rooms, headers=host, json={"theme": "milkyway"}).json()["theme"] == "milkyway"

    seated = client.post(f"{rooms}/seats/14", headers=guest)
    assert seated.status_code == 200, seated.text
    shrunk = client.patch(rooms, headers=host, json={"seat_count": 12}).json()
    assert len(shrunk["seats"]) == 12
    guest_id = me(client, guest)["id"]
    assert all(seat["user_id"] != guest_id for seat in shrunk["seats"])     # 15. koltuktaki indi
    assert len(client.patch(rooms, headers=host, json={"seat_count": 16}).json()["seats"]) == 16
    assert client.patch(rooms, headers=host, json={"seat_count": 10}).status_code == 422
    assert client.patch(rooms, headers=guest, json={"seat_count": 8}).status_code == 403

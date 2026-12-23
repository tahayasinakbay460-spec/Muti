"""
Yayıncıya ücretli mesaj, "görüldü" bilgisi ve panelden değişen ayarlar (VIP, mesaj ücreti).
"""
import pytest

from app.schemas.settings import MessageSettings, VipSettings
from app.services import settings_service
from tests.conftest import API
from tests.test_admin import make_host, staff_headers
from tests.test_api import me, new_guest
from tests.test_hosts_media import PNG
from tests.test_social import register


@pytest.fixture(autouse=True)
def default_settings():
    """
    Ayarlar bellekte: bir testin değişikliği ötekine sızmasın. Fiyat 5 coin: yarısı küsuratlı olduğu için
    paylaşım hatalarını yakalar (varsayılan 2 coinde küsurat yok).
    """
    settings_service._current["messages"] = MessageSettings(price=5, free_messages=3)
    yield
    settings_service._current.update(vip=VipSettings(), messages=MessageSettings())


def open_chat(client, headers, other_id: int) -> int:
    return client.post(f"{API}/conversations", headers=headers, json={"user_id": other_id}).json()["id"]


def say(client, headers, chat_id: int, text: str = "selam", key: str | None = None):
    extra = {"Idempotency-Key": key} if key else {}
    return client.post(f"{API}/conversations/{chat_id}/messages", headers={**headers, **extra}, json={"text": text})


def set_coins(client, finance, user_id: int, headers, target: int) -> None:
    amount = target - me(client, headers)["coin_balance"]
    if amount:
        response = client.post(f"{API}/admin/users/{user_id}/balance", headers=finance,
                               json={"currency": "coin", "amount": amount, "reason": "test"})
        assert response.status_code == 200, response.text


def test_message_to_host_costs_coins_after_free_ones(client):
    host, fan = register(client, "ucretli_yayinci"), register(client, "ucretli_hayran")
    make_host(client, host)
    host_id = me(client, host)["id"]
    chat_id = open_chat(client, fan, host_id)
    detail = client.get(f"{API}/conversations/{chat_id}", headers=fan).json()
    assert (detail["message_price"], detail["free_messages_left"]) == (5, 3)
    coins, diamonds = me(client, fan)["coin_balance"], me(client, host)["diamond_balance"]

    # İlk üçü ücretsiz
    assert [say(client, fan, chat_id).json()["free_messages_left"] for _ in range(3)] == [2, 1, 0]
    assert me(client, fan)["coin_balance"] == coins
    listed = next(c for c in client.get(f"{API}/conversations", headers=fan).json() if c["id"] == chat_id)
    assert listed["message_price"] == 5

    # Sonrası 5 coin; yayıncı toplamın tam yarısını alır (2 + 3 + 2 + 3), küsurat kaybolmaz
    first = say(client, fan, chat_id).json()
    assert first["charged_coins"] == 5 and first["coin_balance"] == coins - 5
    assert me(client, host)["diamond_balance"] == diamonds + 2
    say(client, fan, chat_id)
    photo = client.post(f"{API}/conversations/{chat_id}/image", headers={**fan, "Content-Type": "image/png"}, content=PNG)
    voice = client.post(f"{API}/conversations/{chat_id}/voice?duration=3",
                        headers={**fan, "Content-Type": "audio/webm"}, content=b"ses")
    assert photo.json()["charged_coins"] == voice.json()["charged_coins"] == 5
    assert me(client, fan)["coin_balance"] == coins - 20 and me(client, host)["diamond_balance"] == diamonds + 10
    assert client.get(f"{API}/wallet/transactions", headers=fan).json()[0]["type"] == "message_charge"
    # Gelir sekmesine de yansır
    assert client.get(f"{API}/wallet/income", headers=host).json()["today_diamonds"] == 10

    # Yayıncının cevabı ücretsiz ve hayranın ücretini değiştirmez
    reply = say(client, host, chat_id).json()
    assert reply["charged_coins"] == 0 and reply["coin_balance"] is None
    assert client.get(f"{API}/conversations/{chat_id}", headers=host).json()["message_price"] == 0


def test_repeated_request_is_charged_once(client):
    host, fan = register(client, "tekrar_yayinci"), register(client, "tekrar_hayran")
    make_host(client, host)
    settings_service._current["messages"] = MessageSettings(price=5, free_messages=0)
    chat_id = open_chat(client, fan, me(client, host)["id"])
    coins = me(client, fan)["coin_balance"]
    first, again = (say(client, fan, chat_id, key="ayni-istek-0001").json() for _ in range(2))
    assert first["id"] == again["id"] and me(client, fan)["coin_balance"] == coins - 5
    assert len(client.get(f"{API}/conversations/{chat_id}", headers=fan).json()["messages"]) == 1


def test_no_coins_means_no_message(client):
    finance = staff_headers(client, "finance")
    host, fan = register(client, "bakiye_yayinci"), register(client, "bakiye_hayran")
    make_host(client, host)
    settings_service._current["messages"] = MessageSettings(price=5, free_messages=0)
    chat_id = open_chat(client, fan, me(client, host)["id"])
    set_coins(client, finance, me(client, fan)["id"], fan, 4)
    denied = say(client, fan, chat_id)
    assert denied.status_code == 402 and denied.json()["code"] == "insufficient_balance"
    photo = client.post(f"{API}/conversations/{chat_id}/image", headers={**fan, "Content-Type": "image/png"}, content=PNG)
    assert photo.status_code == 402
    # Ne mesaj ne para ne de sayaç değişti
    assert client.get(f"{API}/conversations/{chat_id}", headers=host).json()["messages"] == []
    assert me(client, fan)["coin_balance"] == 4


def test_agency_gets_its_exact_share_of_messages(client, monkeypatch):
    """%10 ajans payı 5 coinde yarım elmas eder; on mesajın (50 coin) sonunda tam 5 elmas olmalı."""
    from app.services import revenue_service

    shares = []

    def split(paid):
        return revenue_service.IncomeSplit(host_diamonds=paid * 60 // 100, host_percent=60, agency_id=1,
                                           agency_percent=10, agency_diamonds=paid * 10 // 100)

    for paid in range(5, 55, 5):
        part = revenue_service.difference(split(paid), split(paid - 5))
        shares.append((part.host_diamonds, part.agency_diamonds))
    assert sum(host for host, _ in shares) == 30 and sum(agency for _, agency in shares) == 5


def test_normal_users_and_staff_write_free(client):
    a, b = new_guest(client), new_guest(client)
    chat_id = open_chat(client, a, me(client, b)["id"])
    coins = me(client, a)["coin_balance"]
    for _ in range(5):
        assert say(client, a, chat_id).json()["charged_coins"] == 0
    assert me(client, a)["coin_balance"] == coins

    host = register(client, "personel_yayinci")
    make_host(client, host)
    moderator = staff_headers(client, "moderator")
    staff_chat = open_chat(client, moderator, me(client, host)["id"])
    assert client.get(f"{API}/conversations/{staff_chat}", headers=moderator).json()["message_price"] == 0


# ── Görüldü ───────────────────────────────────────────────────────────────────

def test_read_receipt(client):
    a, b = new_guest(client), new_guest(client)
    b_id = me(client, b)["id"]
    chat_id = open_chat(client, a, b_id)
    first = say(client, a, chat_id).json()["id"]

    def peer_read():
        detail = client.get(f"{API}/conversations/{chat_id}", headers=a).json()
        return detail["peer_read_message_id"], detail["peer_read_at"]

    def seen_in_list():
        return next(c for c in client.get(f"{API}/conversations", headers=a).json() if c["id"] == chat_id)["last_message_seen"]

    assert peer_read() == (None, None) and not seen_in_list()

    token = a["Authorization"].removeprefix("Bearer ")
    with client.websocket_connect(f"/ws/me?token={token}") as socket:
        from tests.test_api import wait_until_registered
        wait_until_registered(socket)
        client.get(f"{API}/conversations/{chat_id}", headers=b)   # b sohbeti açtı
        event = socket.receive_json()
        assert event["event"] == "message:read"
        assert event["payload"]["conversation_id"] == chat_id and event["payload"]["message_id"] == first
    message_id, read_at = peer_read()
    assert message_id == first and read_at and seen_in_list()

    # Sohbeti yeniden açmak "Görüldü" saatini değiştirmez; yeni mesaj yeniden okunmamış başlar
    client.get(f"{API}/conversations/{chat_id}", headers=b)
    assert peer_read() == (first, read_at)
    second = say(client, a, chat_id).json()["id"]
    assert peer_read()[0] == first and not seen_in_list()
    client.post(f"{API}/conversations/{chat_id}/read", headers=b)
    assert peer_read()[0] == second


# ── Panel ayarları ────────────────────────────────────────────────────────────

def test_moderator_changes_vip_settings(client):
    moderator = staff_headers(client, "moderator")
    current = client.get(f"{API}/admin/settings/vip", headers=moderator).json()
    assert len(current["perk_options"]) == len(current["settings"]["perks"])
    data = current["settings"]
    data["membership_price"] = 2500
    data["levels"][0]["daily_coins"] = 45
    data["perks"]["room_background_upload"] = 1
    saved = client.put(f"{API}/admin/settings/vip", headers=moderator, json=data)
    assert saved.status_code == 200, saved.text

    user = register(client, "vip_ayar")
    status = client.get(f"{API}/vip", headers=user).json()
    assert status["membership_price"] == 2500 and status["levels"][0]["daily_coins"] == 45
    assert "Kendi oda arka planını yükleme" in status["levels"][0]["perks"]
    assert client.get(f"{API}/vip/perks", headers=user).json()["room_background_upload"] == 1

    # Sunucu yeniden açılınca da geçerli: veritabanından okunur
    settings_service._current["vip"] = VipSettings()
    client.portal.call(_reload)
    assert settings_service.vip().membership_price == 2500

    actions = client.get(f"{API}/admin/staff/actions", headers=staff_headers(client, "admin")).json()
    assert any(a["action"] == "settings_updated" and "3000 -> 2500" in a["detail"] for a in actions)

    # Hatalı ayar kaydedilmez: puanlar artan olmalı
    data["levels"][2]["points"] = data["levels"][1]["points"]
    assert client.put(f"{API}/admin/settings/vip", headers=moderator, json=data).status_code == 422
    client.put(f"{API}/admin/settings/vip", headers=moderator, json=VipSettings().model_dump())


async def _reload():
    from app.core.database import SessionLocal
    async with SessionLocal() as db:
        await settings_service.load(db)


def test_message_price_is_for_finance_not_moderator(client):
    path = f"{API}/admin/settings/messages"
    assert client.get(path, headers=staff_headers(client, "moderator")).json()["code"] == "permission_denied"
    finance = staff_headers(client, "finance")
    assert client.get(f"{API}/admin/settings/vip", headers=finance).json()["code"] == "permission_denied"
    saved = client.put(path, headers=finance, json={"price": 0, "free_messages": 3})
    assert saved.json() == {"price": 0, "free_messages": 3}

    host, fan = register(client, "bedava_yayinci"), register(client, "bedava_hayran")
    make_host(client, host)
    chat_id = open_chat(client, fan, me(client, host)["id"])
    assert client.get(f"{API}/conversations/{chat_id}", headers=fan).json()["message_price"] == 0
    client.put(path, headers=finance, json=MessageSettings().model_dump())


# ── Coin yükleyince VIP süresi ────────────────────────────────────────────────

def test_topup_refills_vip_to_thirty_days(client):
    from datetime import datetime, timedelta, timezone

    from sqlalchemy import update

    from app.core.database import SessionLocal
    from app.models import User

    user = register(client, "vip_yukleme")
    user_id = me(client, user)["id"]
    finance = staff_headers(client, "finance")
    package = next(p for p in client.get(f"{API}/wallet/packages", headers=user).json() if not p["item"])

    def days_left():
        expires = client.get(f"{API}/vip", headers=user).json()["expires_at"]
        return (datetime.fromisoformat(expires) - datetime.now(timezone.utc)).total_seconds() / 86400 if expires else None

    async def set_expiry(days):
        async with SessionLocal() as db:
            await db.execute(update(User).where(User.id == user_id).values(
                vip_expires_at=datetime.now(timezone.utc) + timedelta(days=days)))
            await db.commit()

    def topup():
        assert client.post(f"{API}/wallet/purchase", headers=user, json={"package_id": package["id"]}).status_code == 200

    topup()
    assert days_left() is None                      # üye olmayana üyelik vermez
    set_coins(client, finance, user_id, user, 10_000)
    client.post(f"{API}/vip/purchase", headers=user)
    client.portal.call(set_expiry, 4)
    topup()
    assert 29.9 < days_left() <= 30                 # 4 gün kalmıştı → yeniden 30
    client.portal.call(set_expiry, 55)
    topup()
    assert 54.9 < days_left() <= 55                 # daha uzun süre kısalmaz

    # Bayiden gelen coin de yükleme sayılır
    client.portal.call(set_expiry, 2)
    dealer = register(client, "vip_bayi")
    dealer_id = me(client, dealer)["id"]
    client.post(f"{API}/admin/dealers", headers=finance, json={"user_id": dealer_id, "note": ""})
    client.post(f"{API}/admin/dealers/{dealer_id}/stock", headers=finance,
                json={"coins": 500, "paid_kurus": 1000, "payment_ref": "VIP-1"})
    assert client.post(f"{API}/dealers/me/sales", headers=dealer, json={"user_id": user_id, "coins": 100}).status_code == 200
    assert 29.9 < days_left() <= 30

    # Süresi biten üyelik yüklemeyle geri gelmez; seviye saklı kalır
    client.portal.call(set_expiry, -1)
    topup()
    status = client.get(f"{API}/vip", headers=user).json()
    assert not status["is_member"] and status["saved_level"] == 1

    # Bayi rozeti herkese görünür, askıya alınınca kalkar
    assert client.get(f"{API}/users/{dealer_id}", headers=user).json()["is_dealer"]
    client.patch(f"{API}/admin/dealers/{dealer_id}", headers=finance, json={"status": "suspended"})
    assert not client.get(f"{API}/users/{dealer_id}", headers=user).json()["is_dealer"]

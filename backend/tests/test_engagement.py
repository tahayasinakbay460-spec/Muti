"""
Bağlılık sistemleri testleri: günlük giriş, görevler, aile, CP, sıralamalar, etkinlikler.
"""
from datetime import timedelta

from tests.conftest import API
from tests.test_api import me, new_guest, receive_until


def rich_guest(client) -> dict:
    headers = new_guest(client)
    client.post(f"{API}/wallet/purchase", headers=headers, json={"package_id": 6})   # +46.800 coin
    return headers


def token(headers: dict) -> str:
    return headers["Authorization"].removeprefix("Bearer ")


# ── Günlük giriş ──────────────────────────────────────────────────────────────

def test_daily_checkin_once_a_day_and_streak(client, monkeypatch):
    from app.core.timefmt import local_today
    from app.services import engagement_service

    user = new_guest(client)
    status = client.get(f"{API}/rewards/checkin", headers=user).json()
    assert status == {"day": 1, "claimed_today": False, "rewards": [10, 20, 30, 50, 80, 120, 200]}

    claimed = client.post(f"{API}/rewards/checkin", headers=user).json()
    assert claimed["day"] == 1 and claimed["coins"] == 10 and claimed["coin_balance"] == 510
    again = client.post(f"{API}/rewards/checkin", headers=user)
    assert again.status_code == 409 and again.json()["code"] == "checkin_claimed"

    # Ertesi gün 2. gün ödülü; bir gün atlanırsa döngü baştan başlar.
    today = local_today()
    monkeypatch.setattr(engagement_service, "local_today", lambda: today + timedelta(days=1))
    assert client.post(f"{API}/rewards/checkin", headers=user).json()["coins"] == 20
    monkeypatch.setattr(engagement_service, "local_today", lambda: today + timedelta(days=3))
    assert client.get(f"{API}/rewards/checkin", headers=user).json()["day"] == 1


# ── Görevler ──────────────────────────────────────────────────────────────────

def test_tasks_progress_and_reward_once(client):
    user = new_guest(client)
    tasks = {t["id"]: t for t in client.get(f"{API}/tasks", headers=user).json()}
    assert tasks["follow_1"]["progress"] == 0 and not tasks["follow_1"]["claimed"]

    early = client.post(f"{API}/tasks/follow_1/claim", headers=user)
    assert early.status_code == 400 and early.json()["code"] == "task_not_completed"

    client.post(f"{API}/users/2001/follow", headers=user)
    with client.websocket_connect(f"/ws/rooms/107340?token={token(user)}") as socket:
        receive_until(socket, "chat:history")
        for i in range(5):
            socket.send_json({"event": "chat:message", "payload": {"text": f"mesaj {i}"}})
            receive_until(socket, "chat:message")

    tasks = {t["id"]: t for t in client.get(f"{API}/tasks", headers=user).json()}
    assert tasks["follow_1"]["progress"] == 1 and tasks["join_room"]["progress"] == 1
    assert tasks["chat_5"]["progress"] == 5 and tasks["gift_3"]["progress"] == 0

    before = me(client, user)["coin_balance"]
    reward = client.post(f"{API}/tasks/chat_5/claim", headers=user).json()
    assert reward["coins"] == 20 and reward["coin_balance"] == before + 20
    twice = client.post(f"{API}/tasks/chat_5/claim", headers=user)
    assert twice.status_code == 409 and twice.json()["code"] == "task_claimed"
    assert client.post(f"{API}/tasks/yok/claim", headers=user).status_code == 404

    for _ in range(3):
        client.post(f"{API}/gifts/send", headers=user, json={"receiver_id": 2010, "gift_id": 1})
    assert next(t for t in client.get(f"{API}/tasks", headers=user).json() if t["id"] == "gift_3")["progress"] == 3


# ── CP ────────────────────────────────────────────────────────────────────────

def test_couple_propose_decline_refund_accept_and_one_cp_rule(client):
    a, b, c = rich_guest(client), rich_guest(client), rich_guest(client)
    a_id, b_id = me(client, a)["id"], me(client, b)["id"]
    a_coins = me(client, a)["coin_balance"]

    proposed = client.post(f"{API}/couples/{b_id}", headers=a).json()
    assert proposed["outgoing"][0]["partner"]["id"] == b_id and me(client, a)["coin_balance"] == a_coins - 520
    assert client.get(f"{API}/couples/me", headers=b).json()["incoming"][0]["partner"]["id"] == a_id
    duplicate = client.post(f"{API}/couples/{a_id}", headers=b)
    assert duplicate.status_code == 409 and duplicate.json()["code"] == "cp_request_exists"

    # Reddedilince bedel iade edilir.
    client.delete(f"{API}/couples/{a_id}/request", headers=b)
    assert me(client, a)["coin_balance"] == a_coins

    # C de B'ye teklif eder; B, A'nın teklifini kabul edince C'nin teklifi iadeyle kapanır.
    c_coins = me(client, c)["coin_balance"]
    client.post(f"{API}/couples/{b_id}", headers=a)
    client.post(f"{API}/couples/{b_id}", headers=c)
    own = client.post(f"{API}/couples/{b_id}/accept", headers=a)
    assert own.status_code == 400 and own.json()["code"] == "cannot_accept_own"
    accepted = client.post(f"{API}/couples/{a_id}/accept", headers=b).json()
    assert accepted["active"]["partner"]["id"] == a_id and accepted["incoming"] == []
    assert me(client, a)["cp_partner_id"] == b_id and me(client, b)["cp_partner_id"] == a_id
    assert me(client, c)["coin_balance"] == c_coins and client.get(f"{API}/couples/me", headers=c).json()["outgoing"] == []

    # Aynı anda tek CP.
    taken = client.post(f"{API}/couples/{a_id}", headers=c)
    assert taken.status_code == 409 and taken.json()["code"] == "cp_taken"

    # CP puanı: birbirlerine gönderdikleri hediyeler.
    client.post(f"{API}/gifts/send", headers=a, json={"receiver_id": b_id, "gift_id": 2})
    active = client.get(f"{API}/couples/me", headers=b).json()["active"]
    assert active["cp_coins"] == 20 and (active["level"], active["next_level_coins"]) == (1, 1000)

    # Başkasının profilindeki CP kartı: herkes görür, bekleyen teklif görünmez
    public = client.get(f"{API}/users/{a_id}/couple", headers=c).json()
    assert public["partner"]["id"] == b_id and public["cp_coins"] == 20 and public["level"] == 1
    assert client.get(f"{API}/users/{me(client, c)['id']}/couple", headers=a).json() is None

    broken = client.delete(f"{API}/couples/me", headers=b).json()
    assert broken["active"] is None and me(client, a)["cp_partner_id"] is None


def test_cp_level_thresholds():
    from app.services.couple_service import cp_level
    assert cp_level(0) == (1, 1000) and cp_level(999) == (1, 1000) and cp_level(1000) == (2, 5000)
    assert cp_level(50_000) == (5, None) and cp_level(10**9) == (5, None)


# ── Sıralamalar ve etkinlikler ────────────────────────────────────────────────

def test_leaderboards(client):
    sender, receiver = rich_guest(client), new_guest(client)
    sender_id, receiver_id = me(client, sender)["id"], me(client, receiver)["id"]
    room = client.post(f"{API}/rooms", headers=sender, json={"title": "Sıralama Odası"}).json()
    sent = client.post(f"{API}/gifts/send", headers=sender,
                       json={"receiver_id": receiver_id, "gift_id": 11, "room_id": room["id"]})   # 19.999 coin
    assert sent.status_code == 200

    # Aynı test veritabanında başka testler de hediye gönderiyor: sıra değil, puan ve tutarlılık kontrol edilir.
    rich = client.get(f"{API}/leaderboards", headers=sender, params={"kind": "rich", "period": "day"}).json()
    assert rich["me"]["user"]["id"] == sender_id and rich["me"]["score"] == 19999
    scores = [e["score"] for e in rich["entries"]]
    assert scores == sorted(scores, reverse=True) and [e["rank"] for e in rich["entries"]] == list(range(1, len(scores) + 1))
    assert rich["entries"][rich["me"]["rank"] - 1]["user"]["id"] == sender_id
    charm = client.get(f"{API}/leaderboards", headers=receiver, params={"kind": "charm", "period": "week"}).json()
    assert charm["me"]["user"]["id"] == receiver_id and charm["me"]["score"] == 19999 * 50 // 100
    rooms = client.get(f"{API}/leaderboards", headers=sender, params={"kind": "rooms", "period": "month"}).json()
    assert room["id"] in [e["room"]["id"] for e in rooms["entries"]]
    # Aile sistemi kaldırıldı (2026-11-23): "families" türü artık yok
    assert client.get(f"{API}/leaderboards", headers=sender, params={"kind": "families"}).status_code == 422
    assert client.get(f"{API}/leaderboards", headers=sender, params={"kind": "yanlis"}).status_code == 422


def test_event_rewards_paid_once_after_end(client, monkeypatch):
    from app.core.database import utcnow
    from app.services import event_service

    events = client.get(f"{API}/events", headers=new_guest(client)).json()
    weekend = next(e for e in events if e["title"] == "Hafta Sonu Hediye Yarışı")
    assert weekend["status"] == "active" and events[0]["status"] == "active"

    # Etkinlikte açık ara birinci ol: örnek veride bugün 184.500 coinlik gönderim var, onu geç.
    winner = rich_guest(client)
    for _ in range(4):
        client.post(f"{API}/wallet/purchase", headers=winner, json={"package_id": 6})
    for _ in range(4):   # 4 × 49.999 coin
        assert client.post(f"{API}/gifts/send", headers=winner, json={"receiver_id": 2010, "gift_id": 12}).status_code == 200
    detail = client.get(f"{API}/events/{weekend['id']}", headers=winner).json()
    assert detail["me"]["rank"] == 1

    # Zaman ileri sarılır: etkinlik bitti. İlk bakış ödülü dağıtır, ikincisi tekrar dağıtmaz.
    later = utcnow() + timedelta(days=8)
    monkeypatch.setattr(event_service, "utcnow", lambda: later)
    before = me(client, winner)["coin_balance"]
    ended = client.get(f"{API}/events/{weekend['id']}", headers=winner).json()
    client.get(f"{API}/events/{weekend['id']}", headers=winner)
    client.get(f"{API}/events", headers=winner)
    assert ended["status"] == "ended"
    assert me(client, winner)["coin_balance"] == before + 5000

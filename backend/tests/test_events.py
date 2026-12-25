"""
Etkinlik 2.0 ve haftalık sıralama ödülü testleri: panelden etkinlik kurma (kurallar, yetki), belirli
hediye sayan etkinlik, sıra + hedef ödülleri (coin + eşya), bir kez dağıtım, oda etkinliği ödülünün oda
sahibine gitmesi, dakikalık işin haftalık ödülü bir kez vermesi.
"""
from contextlib import ExitStack
from datetime import timedelta

from app import jobs
from app.core.database import utcnow
from app.services import event_service, leaderboard_service
from tests.conftest import API
from tests.test_activities import join
from tests.test_admin import admin, staff_headers  # noqa: F401  (fixture)
from tests.test_api import me
from tests.test_engagement import rich_guest
from tests.test_social import register


def event_body(**overrides):
    now = utcnow()
    body = {
        "title": "Gül Yağmuru", "description": "En çok gül gönderen kazanır", "emoji": "🌹", "metric": "gifts_sent",
        # Tam şimdi başlar: önceki testlerin hediyeleri bu etkinliğe sayılmasın
        "starts_at": now.isoformat(), "ends_at": (now + timedelta(hours=1)).isoformat(),
        "prizes": [{"rank_from": 1, "rank_to": 1, "coins": 7000}],
    }
    body.update(overrides)
    return body


def reward_item_id(client, admin_headers, style):
    items = client.get(f"{API}/admin/reward-items", headers=admin_headers).json()
    return next(i["id"] for i in items if i["style"] == style)


def test_admin_event_rules(client, admin):  # noqa: F811
    events = f"{API}/admin/events"
    later = (utcnow() - timedelta(hours=2)).isoformat()
    assert client.post(events, headers=admin, json=event_body(ends_at=later)).json()["code"] == "invalid_event_dates"
    assert client.post(events, headers=admin, json=event_body(metric="gift_count")).json()["code"] == "event_gift_required"
    assert client.post(events, headers=admin, json=event_body(prizes=[])).json()["code"] == "event_prize_required"
    overlapping = [{"rank_from": 1, "rank_to": 3, "coins": 10}, {"rank_from": 3, "rank_to": 5, "coins": 5}]
    assert client.post(events, headers=admin, json=event_body(prizes=overlapping)).json()["code"] == "overlapping_prize_ranks"
    assert client.post(events, headers=admin, json=event_body(prizes=[{"rank_from": 1, "rank_to": 1}])).json()["code"] == "empty_prize"
    assert client.post(events, headers=admin, json=event_body(
        metric="room_gifts", goal=100, goal_prize={"coins": 50})).json()["code"] == "goal_user_metric_only"
    assert client.post(events, headers=admin, json=event_body(goal=100)).json()["code"] == "goal_needs_prize"
    # Moderatörün etkinlik yetkisi yok
    assert client.get(events, headers=staff_headers(client, "moderator")).status_code == 403

    created = client.post(events, headers=admin, json=event_body(title="Silinecek")).json()
    assert client.put(f"{events}/{created['id']}", headers=admin, json=event_body(title="Değişti")).json()["title"] == "Değişti"
    assert client.delete(f"{events}/{created['id']}", headers=admin).status_code == 204
    assert client.delete(f"{events}/{created['id']}", headers=admin).status_code == 404


def test_gift_count_event_pays_rank_and_goal_prizes_once(client, admin, monkeypatch):  # noqa: F811
    gifts = client.get(f"{API}/gifts", headers=admin).json()
    rose = next(g for g in gifts if g["name"] == "Gül")
    crown = reward_item_id(client, admin, "frame-event-champion")
    created = client.post(f"{API}/admin/events", headers=admin, json=event_body(
        metric="gift_count", gift_id=rose["id"],
        prizes=[{"rank_from": 1, "rank_to": 1, "coins": 7000, "item_id": crown, "item_days": 3},
                {"rank_from": 2, "rank_to": 3, "coins": 1000}],
        goal=3, goal_prize={"coins": 250},
    ))
    assert created.status_code == 201, created.text
    event = created.json()
    assert event["gift"]["id"] == rose["id"] and event["prizes"][0]["item"]["style"] == "frame-event-champion"

    winner, runner = rich_guest(client), rich_guest(client)
    winner_id = me(client, winner)["id"]
    send = {"receiver_id": 2010, "gift_id": rose["id"]}
    assert client.post(f"{API}/gifts/send", headers=winner, json={**send, "quantity": 5}).status_code == 200
    client.post(f"{API}/gifts/send", headers=runner, json={**send, "quantity": 1})
    # Başka hediye bu etkinlikte sayılmaz
    other = next(g for g in gifts if g["id"] != rose["id"] and not g.get("is_lucky"))
    client.post(f"{API}/gifts/send", headers=runner, json={"receiver_id": 2010, "gift_id": other["id"], "quantity": 9})
    detail = client.get(f"{API}/events/{event['id']}", headers=winner).json()
    assert detail["me"]["rank"] == 1 and detail["me"]["score"] == 5
    assert [e["score"] for e in detail["entries"][:2]] == [5, 1]

    # Zaman ileri: etkinlik bitti. Birinci: 7000 (1. sıra) + 250 (hedef 3 güle ulaştı) + çerçeve
    later = utcnow() + timedelta(hours=2)
    monkeypatch.setattr(event_service, "utcnow", lambda: later)
    before, runner_before = me(client, winner)["coin_balance"], me(client, runner)["coin_balance"]
    client.portal.call(jobs.run_once)   # sunucudaki dakikalık iş
    client.portal.call(jobs.run_once)   # ikinci kez dağıtmaz
    client.get(f"{API}/events", headers=winner)
    assert me(client, winner)["coin_balance"] == before + 7250
    assert me(client, runner)["coin_balance"] == runner_before + 1000   # 2. sıra; hedefe ulaşmadı
    items = client.get(f"{API}/users/{winner_id}/items", headers=winner).json()
    assert any(i["style"] == "frame-event-champion" for i in items)
    # Dağıtılmış etkinlik değiştirilemez / silinemez
    assert client.put(f"{API}/admin/events/{event['id']}", headers=admin, json=event_body()).json()["code"] == "event_finalized"
    assert client.delete(f"{API}/admin/events/{event['id']}", headers=admin).json()["code"] == "event_finalized"


def test_room_event_prize_goes_to_room_owner(client, admin, monkeypatch):  # noqa: F811
    owner, fan = register(client, "etkinlik_oda_sahibi"), rich_guest(client)
    owner_id = me(client, owner)["id"]
    room = client.post(f"{API}/rooms", headers=owner, json={"title": "Etkinlik odası"}).json()
    event = client.post(f"{API}/admin/events", headers=admin, json=event_body(
        title="Odalar yarışıyor", metric="room_gifts", prizes=[{"rank_from": 1, "rank_to": 1, "coins": 900}],
    )).json()
    with ExitStack() as stack:
        join(stack, client, room["id"], fan)
        sent = client.post(f"{API}/gifts/send", headers=fan, json={"receiver_id": owner_id, "gift_id": 1, "room_id": room["id"]})
        assert sent.status_code == 200, sent.text
    detail = client.get(f"{API}/events/{event['id']}", headers=fan).json()
    assert detail["entries"][0]["room"]["id"] == room["id"] and detail["me"] is None
    later = utcnow() + timedelta(hours=2)
    monkeypatch.setattr(event_service, "utcnow", lambda: later)
    before = me(client, owner)["coin_balance"]
    client.get(f"{API}/events/{event['id']}", headers=fan)
    assert me(client, owner)["coin_balance"] == before + 900


def test_weekly_leaderboard_awards_once(client, monkeypatch):
    # "Bu hafta" yarın başlıyormuş gibi: bugünkü hediyeler "geçen hafta" sayılır
    fake_week_start = utcnow() + timedelta(days=1)
    monkeypatch.setattr(leaderboard_service, "period_start", lambda _period: fake_week_start)
    rich = rich_guest(client)
    rich_id = me(client, rich)["id"]
    for _ in range(6):
        client.post(f"{API}/wallet/purchase", headers=rich, json={"package_id": 6})
    # Örnek verinin ve önceki testlerin bugünkü gönderimlerini (en çok ~200.000) kesin geç
    for _ in range(6):
        assert client.post(f"{API}/gifts/send", headers=rich, json={"receiver_id": 2010, "gift_id": 12}).status_code == 200
    before = me(client, rich)["coin_balance"]
    client.portal.call(jobs.run_once)
    client.portal.call(jobs.run_once)
    assert me(client, rich)["coin_balance"] == before + leaderboard_service.WEEKLY_PRIZES[1][0]
    winners = client.get(f"{API}/leaderboards/winners", headers=rich).json()
    week = fake_week_start - timedelta(days=7)
    this_week = [w for w in winners if w["week"] == week.date().isoformat()]
    assert {(w["kind"], w["rank"]) for w in this_week} >= {("rich", 1), ("charm", 1)}
    assert next(w for w in this_week if w["kind"] == "rich" and w["rank"] == 1)["user"]["id"] == rich_id
    items = client.get(f"{API}/users/{rich_id}/items", headers=rich).json()
    assert any(i["style"] == "frame-week-gold" for i in items)


def test_two_people_open_a_just_ended_event_together(client):
    """İkinci istek ödül dağıtmaz ama hata da vermez: elindeki etkinlikler okunabilir kalır."""
    from datetime import timedelta

    from sqlalchemy import delete

    from app.core.database import SessionLocal, utcnow
    from app.models import Event
    from app.services import event_service

    async def scenario():
        async with SessionLocal() as first, SessionLocal() as second:
            event = Event(title="Yarış", description="", metric="gift_sent", rewards=[],
                          starts_at=utcnow() - timedelta(days=2), ends_at=utcnow() - timedelta(minutes=1))
            first.add(event)
            await first.commit()
            same = await second.get(Event, event.id)
            await event_service.finalize(first, event)
            await event_service.finalize(second, same)
            title = same.title
            await second.execute(delete(Event).where(Event.id == event.id))
            await second.commit()
            return title

    assert client.portal.call(scenario) == "Yarış"


def test_steps_claimed_during_event_and_rest_paid_at_end(client, admin, monkeypatch):  # noqa: F811
    rose = next(g for g in client.get(f"{API}/gifts", headers=admin).json() if g["name"] == "Gül")
    bad = event_body(metric="gift_count", gift_id=rose["id"], prizes=[],
                     steps=[{"goal": 5, "coins": 10}, {"goal": 2, "coins": 5}])
    assert client.post(f"{API}/admin/events", headers=admin, json=bad).json()["code"] == "invalid_event_steps"
    steps = [{"goal": 2, "coins": 100}, {"goal": 4, "coins": 300}, {"goal": 99, "coins": 9000}]
    event = client.post(f"{API}/admin/events", headers=admin, json={**bad, "steps": steps, "theme": "newyear"}).json()
    assert event["theme"] == "newyear" and [s["goal"] for s in event["steps"]] == [2, 4, 99]
    fan = rich_guest(client)
    url = f"{API}/events/{event['id']}"
    assert client.post(f"{url}/claim", headers=fan).json()["code"] == "nothing_to_claim"

    send = lambda n: client.post(f"{API}/gifts/send", headers=fan,  # noqa: E731
                                 json={"receiver_id": 2010, "gift_id": rose["id"], "quantity": n})
    send(2)
    before = me(client, fan)["coin_balance"]
    claimed = client.post(f"{url}/claim", headers=fan).json()
    assert claimed["coins"] == 100 and claimed["claimed"] == [2] and claimed["coin_balance"] == before + 100
    assert client.post(f"{url}/claim", headers=fan).json()["code"] == "nothing_to_claim"
    assert client.get(url, headers=fan).json()["claimed"] == [2]

    send(2)   # 4'e ulaştı ama almadı: bitişte yalnızca o eklenir
    before = me(client, fan)["coin_balance"]
    later = utcnow() + timedelta(hours=2)
    monkeypatch.setattr(event_service, "utcnow", lambda: later)
    assert client.post(f"{url}/claim", headers=fan).json()["code"] == "event_not_active"
    client.portal.call(jobs.run_once)
    client.portal.call(jobs.run_once)
    assert me(client, fan)["coin_balance"] == before + 300


def test_free_events_count_checkins_and_wins(client, admin):  # noqa: F811
    from app.core.database import SessionLocal
    from app.models import GameResult

    create = lambda metric: client.post(f"{API}/admin/events", headers=admin, json=event_body(  # noqa: E731
        title=metric, metric=metric, prizes=[], steps=[{"goal": 1, "coins": 20}])).json()["id"]
    checkin, wins = create("checkin_days"), create("games_won")
    player = rich_guest(client)
    player_id = me(client, player)["id"]
    assert client.get(f"{API}/events/{checkin}", headers=player).json()["me"] is None
    assert client.post(f"{API}/rewards/checkin", headers=player).status_code == 200

    async def add_results():
        async with SessionLocal() as db:
            for i, outcome in enumerate(("win", "loss", "win")):
                db.add(GameResult(match_id=f"m{player_id}{i}", game="ludo", user_id=player_id, seat=0, outcome=outcome,
                                  reason="normal", vs_bot=True, rating_before=1000, rating_after=1000))
            await db.commit()
    client.portal.call(add_results)
    assert client.get(f"{API}/events/{checkin}", headers=player).json()["me"]["score"] == 1
    assert client.get(f"{API}/events/{wins}", headers=player).json()["me"]["score"] == 2
    assert client.post(f"{API}/events/{wins}/claim", headers=player).json()["coins"] == 20

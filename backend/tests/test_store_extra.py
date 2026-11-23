"""
Mağazanın yeni eşya türleri (renkli isim, mikrofon dalgası, rozet, tam ekran giriş; oda teması artık
mağazada satılmıyor, VIP ile açılıyor) ve
ödül eşyalarının (satılmayan) takılabilmesi.
"""
from tests.conftest import API
from tests.test_api import me
from tests.test_engagement import rich_guest


def test_new_cosmetic_kinds_show_on_user(client):
    buyer = rich_guest(client)
    for kind, field in (("name_color", "name_color"), ("mic_wave", "mic_wave"), ("badge", "badge")):
        items = client.get(f"{API}/store/items", headers=buyer, params={"kind": kind}).json()
        assert items and all(i["kind"] == kind for i in items)
        # Satılmayan ödül eşyaları (ör. "Etkinlik Şampiyonu" rozeti) mağazada görünmez
        assert all(i["price_7d"] > 0 for i in items)
        cheapest = min((i for i in items if not i["vip_level_required"]), key=lambda i: i["price_7d"])
        bought = client.post(f"{API}/store/items/{cheapest['id']}/purchase", headers=buyer, json={"days": 7})
        assert bought.status_code == 200, bought.text
        value = me(client, buyer)[field]
        assert (value["style"] if isinstance(value, dict) else value) == cheapest["style"]
    entries = client.get(f"{API}/store/items", headers=buyer, params={"kind": "entry_effect"}).json()
    assert any(i["style"].startswith("entry-full-") for i in entries)


def test_reward_only_item_can_be_equipped_by_owner(client):
    from app.core.database import SessionLocal
    from app.models import StoreItem
    from app.services import store_service
    from sqlalchemy import select

    winner = rich_guest(client)
    winner_id = me(client, winner)["id"]

    async def grant():
        async with SessionLocal() as db:
            item = await db.scalar(select(StoreItem).where(StoreItem.style == "frame-week-gold"))
            await store_service.grant_item(db, winner_id, item, days=7, equip=False)
            await db.commit()
            return item.id

    item_id = client.portal.call(grant)
    # Satışta değil: satın alınamaz ama sahibi takabilir
    assert client.post(f"{API}/store/items/{item_id}/purchase", headers=winner, json={"days": 7}).status_code == 404
    equipped = client.put(f"{API}/store/items/{item_id}/equip", headers=winner, json={"equipped": True})
    assert equipped.status_code == 200, equipped.text
    assert me(client, winner)["frame"] == "frame-week-gold"
    other = rich_guest(client)
    assert client.put(f"{API}/store/items/{item_id}/equip", headers=other, json={"equipped": True}).json()["code"] == "item_not_owned"

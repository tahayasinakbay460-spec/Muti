"""Panel: kim nereden ne kadar yükledi, uygulama teması."""
from tests.conftest import API
from tests.test_admin import admin, staff_headers  # noqa: F401  (fixture)
from tests.test_api import me
from tests.test_social import register


def test_topups_by_user_and_country(client, admin):  # noqa: F811
    before = client.get(f"{API}/admin/finance/topups", headers=admin).json()
    buyer = register(client, "yukleyen_kisi")
    buyer_id = me(client, buyer)["id"]
    assert client.patch(f"{API}/users/me", headers=buyer, json={"country": "NL"}).status_code == 200
    added = sum(client.post(f"{API}/wallet/purchase", headers=buyer, json={"package_id": 6}).json()["added"] for _ in range(2))
    after = client.get(f"{API}/admin/finance/topups", headers=admin).json()
    assert after["coins"] == before["coins"] + added and after["purchases"] == before["purchases"] + 2
    coins_of = lambda data: next((c["coins"] for c in data["countries"] if c["country"] == "NL"), 0)  # noqa: E731
    assert coins_of(after) == coins_of(before) + added
    mine = next(u for u in after["top_users"] if u["user"]["id"] == buyer_id)
    assert mine["coins"] == added and mine["purchases"] == 2
    assert after["recent"][0]["user"]["id"] == buyer_id
    assert client.get(f"{API}/admin/finance/topups", headers=staff_headers(client, "moderator")).status_code == 403


def test_theme_is_public_and_admin_only(client, admin):  # noqa: F811
    url = f"{API}/admin/settings/appearance"
    try:
        saved = client.put(url, headers=admin, json={"theme": "newyear", "effect": "snow"})
        assert saved.status_code == 200, saved.text
        assert client.get(f"{API}/app-info").json()["appearance"] == {"theme": "newyear", "effect": "snow"}
        assert client.put(url, headers=admin, json={"theme": "olmayan"}).status_code == 422
        assert client.get(url, headers=staff_headers(client, "finance")).status_code == 403
    finally:
        client.put(url, headers=admin, json={"theme": "turquoise", "effect": "none"})

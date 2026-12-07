"""Ana sayfadaki "Arkadaş bul" listesi: /users/discover (çevrimiçi / yeni gelenler / yakınımda)."""
from tests.conftest import API
from tests.test_social import register


def ids(response) -> list[int]:
    assert response.status_code == 200, response.text
    return [user["id"] for user in response.json()]


def test_discover_new_online_nearby_and_blocks(client, guest):
    me = register(client, "kesif_ben")
    other = register(client, "kesif_diger")
    far = register(client, "kesif_uzak")
    me_id = client.get(f"{API}/users/me", headers=me).json()["id"]
    other_id = client.get(f"{API}/users/me", headers=other).json()["id"]
    far_id = client.get(f"{API}/users/me", headers=far).json()["id"]
    guest_id = client.get(f"{API}/users/me", headers=guest).json()["id"]

    # Yeni gelenler: en yeni üye önce; ben ve misafirler yokum
    new = ids(client.get(f"{API}/users/discover", headers=me, params={"tab": "new"}))
    assert new[:2] == [far_id, other_id]
    assert me_id not in new and guest_id not in new

    # Çevrimiçi: son istek atan herkes çevrimiçi sayılır (deps.py presence'ı tazeler)
    online_users = client.get(f"{API}/users/discover", headers=me, params={"tab": "online"}).json()
    online = [u["id"] for u in online_users]
    assert other_id in online and far_id in online and me_id not in online
    # Çevrimiçiler başta: ilk çevrimdışı kişiden sonra çevrimiçi kimse gelmez
    flags = [u["is_online"] for u in online_users]
    assert flags == sorted(flags, reverse=True)

    # Yakınımda: konumum yokken boş; sonra aynı şehir önce, başka ülke hiç
    assert ids(client.get(f"{API}/users/discover", headers=me, params={"tab": "nearby"})) == []
    client.patch(f"{API}/users/me", headers=me, json={"city": "İzmir", "country": "TR"})
    client.patch(f"{API}/users/me", headers=other, json={"city": "İzmir", "country": "TR"})
    client.patch(f"{API}/users/me", headers=far, json={"city": "Bakü", "country": "AZ"})
    nearby = ids(client.get(f"{API}/users/discover", headers=me, params={"tab": "nearby"}))
    assert nearby[0] == other_id and far_id not in nearby

    # Engel iki yönde de listeden çıkarır
    client.put(f"{API}/users/{me_id}/block", headers=far)
    assert far_id not in ids(client.get(f"{API}/users/discover", headers=me, params={"tab": "new"}))

    assert client.get(f"{API}/users/discover", headers=me, params={"tab": "x"}).status_code == 422
    assert client.get(f"{API}/users/discover", params={"tab": "new"}).status_code == 401

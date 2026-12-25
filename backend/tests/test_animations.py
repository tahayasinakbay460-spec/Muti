"""
Animasyon sistemi: panelden yükleme ve denetim, hediyeye / giriş efektine bağlama, odaya giden veri.
"""
import json
import logging
import struct
import uuid
import zlib

from tests.conftest import API
from tests.test_admin import admin, staff_headers  # noqa: F401  (fixture)
from tests.test_api import me, receive_until


def lottie(**overrides) -> dict:
    doc = {"v": "5.7.4", "fr": 30, "ip": 0, "op": 60, "w": 200, "h": 200, "assets": [],
           "layers": [{"ty": 4, "ks": {"o": {"a": 0, "k": 100}}, "shapes": []}]}
    doc.update(overrides)
    return doc


def upload(client, headers, body, name="Deneme", display="fullscreen"):
    data = body if isinstance(body, bytes) else json.dumps(body).encode()
    return client.post(f"{API}/admin/animations?name={name}&display={display}", headers=headers, content=data)


def _varint(n: int) -> bytes:
    out = bytearray()
    while True:
        out.append((n & 0x7F) | (0x80 if n > 0x7F else 0))
        n >>= 7
        if not n:
            return bytes(out)


def _field(number: int, payload: bytes) -> bytes:
    return _varint(number << 3 | 2) + _varint(len(payload)) + payload


def svga(fps=20, frames=40) -> bytes:
    """En küçük geçerli SVGA 2.x: sürüm + parametreler + bir sprite, zlib ile sıkıştırılmış."""
    params = (bytes([0x0D]) + struct.pack("<f", 300) + bytes([0x15]) + struct.pack("<f", 300)
              + _varint(3 << 3) + _varint(fps) + _varint(4 << 3) + _varint(frames))
    movie = _field(1, b"2.0.0") + _field(2, params) + _field(4, _field(1, b"img"))
    return zlib.compress(movie)


def code(response) -> str:
    return response.json().get("code")


def test_upload_rejects_unsafe_or_broken_files(client, admin):  # noqa: F811
    assert code(upload(client, admin, b"not an animation")) == "invalid_animation"
    assert code(upload(client, admin, {"hello": 1})) == "invalid_animation"
    # İfade (expression) = JavaScript kodu → reddedilir
    scripted = lottie(layers=[{"ty": 4, "ks": {"o": {"a": 0, "k": 100, "x": "alert(1)"}}}])
    assert "ifade" in upload(client, admin, scripted).json()["detail"]
    # Dış adresten görsel çeken Lottie → reddedilir; gömülü (data:) görsel kabul
    remote = lottie(assets=[{"id": "i", "w": 10, "h": 10, "u": "https://evil.example/", "p": "x.png"}])
    assert code(upload(client, admin, remote)) == "invalid_animation"
    embedded = lottie(assets=[{"id": "i", "w": 10, "h": 10, "u": "", "p": "data:image/png;base64,AAAA", "e": 1}])
    assert upload(client, admin, embedded).status_code == 201
    # Süre sınırı (30 sn) ve en-boy sınırı
    assert code(upload(client, admin, lottie(op=900))) == "invalid_animation"
    assert code(upload(client, admin, lottie(w=10_000))) == "invalid_animation"
    # Eski SVGA 1.x (zip) ve "açılınca dev" dosya
    assert "1.x" in upload(client, admin, b"PK\x03\x04rest").json()["detail"]
    assert code(upload(client, admin, zlib.compress(b"\0" * 50_000_000))) == "invalid_animation"
    assert code(upload(client, admin, b"{" + b" " * 3_100_000)) == "invalid_animation"


def test_admin_uploads_lottie_and_svga_with_sound(client, admin, caplog):  # noqa: F811
    caplog.set_level(logging.INFO, logger="muti")
    created = upload(client, admin, lottie(), name="Kalp")
    assert created.status_code == 201, created.text
    animation = created.json()
    assert animation["format"] == "lottie" and animation["duration_ms"] == 2000 and animation["width"] == 200
    assert any(getattr(r, "event", None) == "animation_created" or "animation_created" in r.getMessage()
               for r in caplog.records)

    # Dosya herkese açık, bir yıl önbellekli
    file = client.get(animation["url"])
    assert file.status_code == 200 and "immutable" in file.headers["cache-control"]
    assert file.headers["content-type"].startswith("application/json")

    # Ses: yalnızca mp3
    bad_sound = client.put(f"{API}/admin/animations/{animation['id']}/sound", headers=admin, content=b"RIFF....WAVE")
    assert code(bad_sound) == "invalid_animation"
    with_sound = client.put(f"{API}/admin/animations/{animation['id']}/sound", headers=admin,
                            content=b"ID3" + b"\0" * 200).json()
    assert with_sound["sound_url"] and client.get(with_sound["sound_url"]).headers["content-type"] == "audio/mpeg"

    # Dosyayı değiştirmek adresi de değiştirir; eski adres artık yok
    replaced = client.put(f"{API}/admin/animations/{animation['id']}/file", headers=admin, content=svga()).json()
    assert replaced["format"] == "svga" and replaced["duration_ms"] == 2000 and replaced["url"] != animation["url"]
    assert client.get(animation["url"]).status_code == 404
    assert client.get(replaced["url"]).status_code == 200

    renamed = client.patch(f"{API}/admin/animations/{animation['id']}", headers=admin,
                           json={"name": "Kalp 2", "display": "banner"}).json()
    assert renamed["name"] == "Kalp 2" and renamed["display"] == "banner"
    removed = client.delete(f"{API}/admin/animations/{animation['id']}/sound", headers=admin).json()
    assert removed["sound_url"] is None

    # Kayıtlı olmayan ya da biçimi uymayan ad verilmez
    assert client.get(f"{API}/media/animations/{'0' * 32}.json").status_code == 404
    assert client.get(f"{API}/media/animations/..%2F..%2F.env").status_code == 404


def test_only_catalog_staff_can_manage_animations(client, guest):
    moderator = staff_headers(client, "moderator")
    assert code(upload(client, moderator, lottie())) == "permission_denied"
    assert code(upload(client, guest, lottie())) == "staff_only"
    assert code(client.get(f"{API}/admin/animations", headers=moderator)) == "permission_denied"


def test_starter_animations_are_bound_and_reach_the_room(client, admin, muti, guest):  # noqa: F811
    animations = client.get(f"{API}/admin/animations", headers=admin).json()
    starters = {a["name"]: a for a in animations}
    assert {"Gül", "Mücevherli taç", "Spor araba", "Ejderha", "Gezegen"} <= set(starters)
    # 3D animasyonlar başlangıçtakilerin yerini alır
    assert starters["Klasik araba 3D"]["used_by_gifts"] >= 1 and starters["Klasik araba 3D"]["used_by_items"] >= 1
    assert starters["Spor araba"]["used_by_gifts"] == 0

    # Hediye listesi animasyonu taşır; animasyonu olmayan hediyede null
    gifts = {g["id"]: g for g in client.get(f"{API}/gifts", headers=guest).json()}
    assert gifts[6]["animation"]["url"] == starters["Taç 3D"]["url"] and gifts[6]["animation"]["format"] == "webp"
    assert gifts[4]["animation"] is None

    # Odaya giden `gift:sent` olayında da animasyon var
    token = guest["Authorization"].removeprefix("Bearer ")
    with client.websocket_connect(f"/ws/rooms/107340?token={token}") as socket:
        receive_until(socket, "chat:history")
        sent = client.post(f"{API}/gifts/send", headers={**muti, "Idempotency-Key": uuid.uuid4().hex}, json={
            "room_id": 107340, "receiver_id": me(client, guest)["id"], "gift_id": 6, "quantity": 1,
        })
        assert sent.status_code == 200, sent.text
        event = receive_until(socket, "gift:sent")
        assert event["gift"]["animation"]["display"] == "fullscreen"
        assert event["gift"]["animation"]["duration_ms"] == starters["Taç 3D"]["duration_ms"]


def test_binding_and_deleting_falls_back_to_css(client, admin, guest):  # noqa: F811
    animation = upload(client, admin, lottie(), name="Geçici").json()
    # Bilinmeyen animasyon bağlanamaz
    assert client.patch(f"{API}/admin/catalog/gifts/2", headers=admin, json={"animation_id": 999_999}).status_code == 404
    bound = client.patch(f"{API}/admin/catalog/gifts/2", headers=admin, json={"animation_id": animation["id"]}).json()
    assert bound["animation_id"] == animation["id"]
    effects = client.get(f"{API}/admin/catalog/entry-effects", headers=admin).json()
    spark = next(e for e in effects if e["style"] == "entry-spark")
    assert client.patch(f"{API}/admin/catalog/entry-effects/{spark['id']}", headers=admin,
                        json={"animation_id": animation["id"]}).json()["animation_id"] == animation["id"]

    rose = next(g for g in client.get(f"{API}/gifts", headers=guest).json() if g["id"] == 2)
    assert rose["animation"]["id"] == animation["id"]

    # Pasif animasyon istemciye gitmez (hediye CSS'e döner)
    client.patch(f"{API}/admin/animations/{animation['id']}", headers=admin, json={"is_active": False})
    assert next(g for g in client.get(f"{API}/gifts", headers=guest).json() if g["id"] == 2)["animation"] is None

    # Silmek bağları boşaltır
    assert client.delete(f"{API}/admin/animations/{animation['id']}", headers=admin).status_code == 204
    assert next(g for g in client.get(f"{API}/admin/catalog/gifts", headers=admin).json() if g["id"] == 2)["animation_id"] is None
    effects = client.get(f"{API}/admin/catalog/entry-effects", headers=admin).json()
    assert next(e for e in effects if e["id"] == spark["id"])["animation_id"] is None
    assert client.get(animation["url"]).status_code == 404
    # null göndermek bağı kaldırır, alanı hiç göndermemek dokunmaz
    crown_gift = client.patch(f"{API}/admin/catalog/gifts/6", headers=admin, json={"price": 299}).json()
    assert crown_gift["animation_id"] is not None


def webp(frames=4, duration=500, side=32) -> bytes:
    from io import BytesIO

    from PIL import Image

    images = [Image.new("RGBA", (side, side), (i * 40, 0, 0, 255)) for i in range(frames)]
    out = BytesIO()
    images[0].save(out, "WEBP", save_all=True, append_images=images[1:], duration=duration)
    return out.getvalue()


def test_animated_webp_upload(client, admin):  # noqa: F811
    created = upload(client, admin, webp(), name="Hareketli")
    assert created.status_code == 201, created.text
    animation = created.json()
    assert (animation["format"], animation["duration_ms"], animation["width"]) == ("webp", 2000, 32)
    served = client.get(animation["url"])
    assert served.status_code == 200 and served.headers["content-type"] == "image/webp"
    for bad in (webp(frames=1), webp()[:-20], webp(duration=9000), webp(side=1200)):
        assert code(upload(client, admin, bad)) == "invalid_animation"


def test_3d_animations_do_not_override_staff_choice_or_return_after_delete(client, admin):  # noqa: F811
    from app.core.database import SessionLocal
    from app.services import animation_service

    async def run():
        async with SessionLocal() as db:
            await animation_service.ensure_3d_animations(db)

    listed = lambda: {a["name"]: a for a in client.get(f"{API}/admin/animations", headers=admin).json()}  # noqa: E731
    planet = listed()["Gezegen 3D"]
    mine = upload(client, admin, webp(), name="Benim gezegenim").json()
    assert client.patch(f"{API}/admin/catalog/gifts/12", headers=admin, json={"animation_id": mine["id"]}).status_code == 200
    assert client.delete(f"{API}/admin/animations/{planet['id']}", headers=admin).status_code == 204
    client.portal.call(run)
    after = listed()
    assert "Gezegen 3D" not in after and after["Benim gezegenim"]["used_by_gifts"] == 1

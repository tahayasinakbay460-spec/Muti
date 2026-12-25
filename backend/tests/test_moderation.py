"""
Fotoğraf denetimi. Testlerde açık fotoğraf kullanılmaz: ret yolu sahte denetçiyle, gerçek model ise
kendi (uygun) görsellerimiz ve bozuk dosyalarla denenir.
"""
import io
from pathlib import Path

import pytest
from PIL import Image

from app.moderation import UnreadableImageError
from app.moderation.base import ImageModerator
from app.moderation.local import LocalImageModerator, prepare
from app.services import media_service
from tests.conftest import API, upload
from tests.test_api import me
from tests.test_social import register

AVATARS = Path(__file__).resolve().parents[2] / "frontend" / "assets" / "avatars"


def picture(size=(400, 300), kind="PNG", **options) -> bytes:
    out = io.BytesIO()
    Image.new("RGB", size, "teal").save(out, kind, **options)
    return out.getvalue()


class FakeModerator(ImageModerator):
    def __init__(self, value):
        self.value = value

    async def score(self, data):
        if self.value is None:
            raise UnreadableImageError("bozuk")
        return self.value


def test_explicit_photo_is_rejected_everywhere(client, monkeypatch):
    a, b = register(client, "denetim_a"), register(client, "denetim_b")
    chat_id = client.post(f"{API}/conversations", headers=a, json={"user_id": me(client, b)["id"]}).json()["id"]

    def send_photo():
        return client.post(f"{API}/conversations/{chat_id}/image",
                           headers={**a, "Content-Type": "image/png"}, content=picture())

    monkeypatch.setattr(media_service, "image_moderator", FakeModerator(0.97))
    for kind in ("avatar", "cover", "moment", "room_cover"):
        assert upload(client, a, kind, picture()).json()["code"] == "image_not_allowed", kind
    assert send_photo().json()["code"] == "image_not_allowed"
    assert client.get(f"{API}/conversations/{chat_id}", headers=b).json()["messages"] == []

    monkeypatch.setattr(media_service, "image_moderator", FakeModerator(None))
    assert upload(client, a, "avatar", picture()).json()["code"] == "invalid_image_file"
    monkeypatch.setattr(media_service, "image_moderator", FakeModerator(0.72))
    assert upload(client, a, "avatar", picture()).status_code == 201 and send_photo().status_code == 201


def test_real_model_accepts_our_own_photos(client):
    moderator = LocalImageModerator()
    photos = sorted(AVATARS.glob("*.jpg"))
    assert photos
    for photo in photos:
        assert client.portal.call(moderator.score, photo.read_bytes()) < 0.9, photo.name
    client.portal.call(moderator.warm_up)


def test_prepare_looks_at_whole_photo_and_frames():
    assert prepare(picture((400, 400))).shape == (1, 3, 384, 384)
    assert prepare(picture((400, 900))).shape[0] == 3              # uzun fotoğraf: baş, orta, son
    frames = [Image.new("RGB", (64, 64), (i * 20, 0, 0)) for i in range(10)]
    out = io.BytesIO()
    frames[0].save(out, "GIF", save_all=True, append_images=frames[1:])
    assert prepare(out.getvalue()).shape[0] == 5                   # hareketli görsel: 5 kare


@pytest.mark.parametrize("make", [
    lambda: b"\x89PNG\r\n\x1a\n" + b"\x00" * 50,        # yalnızca imza
    lambda: picture((20, 4000)),                        # ipince şerit
    lambda: picture((8000, 6000), optimize=True),       # küçük dosya, açılınca 48 milyon piksel
], ids=["signature-only", "thin-strip", "huge"])
def test_unreadable_photos(make):
    with pytest.raises(UnreadableImageError):
        prepare(make())


def test_only_allowed_formats_are_opened():
    for kind in ("JPEG", "PNG", "WEBP", "GIF"):
        assert prepare(picture(kind=kind)).shape[1:] == (3, 384, 384), kind
    # Bazı telefonların çift kareli JPEG'i (MPO) da JPEG sayılır, açılmaya devam etmeli.
    out = io.BytesIO()
    Image.new("RGB", (400, 300)).save(out, "MPO", save_all=True, append_images=[Image.new("RGB", (400, 300))])
    assert prepare(out.getvalue()).shape[1:] == (3, 384, 384)
    with pytest.raises(UnreadableImageError):
        prepare(picture(kind="TIFF"))


def test_vulnerable_pillow_module_is_not_used():
    """CI'daki CVE-2026-137940 istisnası yalnızca ImageMath'i kullanmadığımız sürece geçerlidir."""
    app = Path(__file__).resolve().parents[1] / "app"
    assert [p.name for p in app.rglob("*.py") if "ImageMath" in p.read_text(encoding="utf-8")] == []

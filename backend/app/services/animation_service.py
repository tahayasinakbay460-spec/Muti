"""
Animasyonlar: panelden yükleme, denetim, hediyeye / giriş efektine bağlama, herkese açık dosya.

NE KABUL EDİLİR?
  - Lottie: After Effects'ten dışa aktarılan JSON (LottieFiles'taki dosyalar). Web, iOS ve Android'de
    resmî oynatıcısı olduğu için mobil uygulamada da aynı dosya çalışır.
  - SVGA 2.x: TopTop/Yalla gibi uygulamaların kullandığı biçim. Dosya = zlib ile sıkıştırılmış
    protobuf (Google'ın ikili veri biçimi). Eski SVGA 1.x (zip) kabul edilmez: web oynatıcısı
    ek kütüphane ister ve artık pek üretilmiyor.
  - WebP (hareketli, saydam zeminli): 3D sahneden üretilmiş gerçekçi animasyonlar (tools/gift-art).
    Yalnızca resimdir, içinde kod olamaz; tarayıcı ve telefon ek kütüphane olmadan oynatır.
  - Ses: isteğe bağlı mp3.

GÜVENLİK (yükleyen personel olsa da dosya her izleyicinin tarayıcısında çalışır):
  - Lottie "expression" (ifade) alanları JavaScript kodudur; oynatıcı bunları çalıştırabilir.
    İçinde ifade olan dosya reddedilir (istemci ayrıca ifade desteklemeyen "light" oynatıcıyı kullanır).
  - Dışarıdaki bir adresten görsel çeken Lottie reddedilir: yalnızca dosyaya gömülü (base64) görseller.
    Yoksa animasyonu izleyen herkesin tarayıcısı yabancı bir sunucuya istek atardı (IP sızar).
  - SVGA açılırken boyutu sınırlıdır: 3 MB'lık dosya açılınca 1 GB olamaz ("zip bombası").
  - Süre, kare hızı ve en-boy sınırlı: 10 dakikalık ya da 20000 px'lik animasyon odayı kilitlemesin.
"""
import json
import struct
import zlib
from pathlib import Path

from sqlalchemy import func, select
from sqlalchemy import update as sa_update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import AppError, NotFoundError
from app.core.logs import audit
from app.models import Animation, Gift, StaffAction, StoreItem, User
from app.schemas.animation import AnimationAdminOut, AnimationUpdate
from app.services import staff_service
from app.services.media_storage import KEY_PATTERN, media_storage

MAX_FILE_BYTES = 3_000_000          # Lottie / SVGA dosyası
MAX_SOUND_BYTES = 600_000           # mp3 (birkaç saniyelik efekt sesi)
MAX_SVGA_UNPACKED_BYTES = 40_000_000
MAX_DURATION_MS = 10_000
MIN_DURATION_MS = 200
MAX_SIDE_PX = 4096
MAX_FPS = 120


def _bad(message: str) -> AppError:
    return AppError(message, code="invalid_animation")


# ── Lottie denetimi ───────────────────────────────────────────────────────────

def _check_lottie_tree(root: object) -> None:
    """Bütün JSON ağacını gezer: ifade (kod) ve dış adresli görsel var mı?"""
    stack = [root]
    while stack:
        node = stack.pop()
        if isinstance(node, dict):
            # Animasyonlu özellikte "x" metin ise bir ifadedir (JavaScript)
            if isinstance(node.get("x"), str):
                raise _bad("Animasyonda ifade (expression) var; ifadesiz dışa aktarın.")
            stack.extend(node.values())
        elif isinstance(node, list):
            stack.extend(node)


def _check_lottie_assets(assets: object) -> None:
    if not isinstance(assets, list):
        return
    for asset in assets:
        if not isinstance(asset, dict):
            continue
        path = asset.get("p")
        # Görsel varlıkta "p" dosya yolu ya da data: adresidir; yalnızca gömülü olana izin var
        if isinstance(path, str) and "w" in asset and not path.startswith("data:image/"):
            raise _bad("Animasyondaki görseller dosyanın içine gömülü olmalı (dış dosya/adres olmaz).")


def inspect_lottie(data: bytes) -> dict:
    """Lottie dosyasını doğrular; süre ve en-boyu döner."""
    try:
        doc = json.loads(data.decode("utf-8"))
    except (UnicodeDecodeError, ValueError, RecursionError):
        raise _bad("Dosya geçerli bir Lottie (JSON) değil.") from None
    if not isinstance(doc, dict) or not all(k in doc for k in ("v", "fr", "ip", "op", "w", "h", "layers")):
        raise _bad("Dosya geçerli bir Lottie (JSON) değil.")
    fr, ip, op, w, h = doc["fr"], doc["ip"], doc["op"], doc["w"], doc["h"]
    if not all(isinstance(v, (int, float)) and not isinstance(v, bool) for v in (fr, ip, op, w, h)):
        raise _bad("Dosya geçerli bir Lottie (JSON) değil.")
    if not isinstance(doc["layers"], list) or not doc["layers"]:
        raise _bad("Animasyonda hiç katman yok.")
    _check_lottie_assets(doc.get("assets"))
    _check_lottie_tree(doc)
    return _finish(int(w), int(h), fps=fr, frames=op - ip)


# ── SVGA denetimi ─────────────────────────────────────────────────────────────

def _read_varint(buf: bytes, pos: int) -> tuple[int, int]:
    result = shift = 0
    while True:
        if pos >= len(buf) or shift > 63:
            raise _bad("SVGA dosyası bozuk.")
        byte = buf[pos]
        pos += 1
        result |= (byte & 0x7F) << shift
        if not byte & 0x80:
            return result, pos
        shift += 7


def _protobuf_fields(buf: bytes):
    """Bir protobuf mesajının üst düzey alanlarını sırayla verir: (alan no, tel tipi, değer)."""
    pos = 0
    while pos < len(buf):
        key, pos = _read_varint(buf, pos)
        number, wire = key >> 3, key & 7
        if wire == 0:                       # tamsayı
            value, pos = _read_varint(buf, pos)
        elif wire == 1:                     # 8 bayt
            value, pos = buf[pos:pos + 8], pos + 8
        elif wire == 2:                     # uzunluğu önde yazılı bayt dizisi (metin, iç mesaj)
            length, pos = _read_varint(buf, pos)
            value, pos = buf[pos:pos + length], pos + length
        elif wire == 5:                     # 4 bayt (float)
            value, pos = buf[pos:pos + 4], pos + 4
        else:
            raise _bad("SVGA dosyası bozuk.")
        if pos > len(buf):
            raise _bad("SVGA dosyası bozuk.")
        yield number, wire, value


def inspect_svga(data: bytes) -> dict:
    """
    SVGA 2.x dosyasını doğrular. Yapı (svga.proto): MovieEntity { 1: version, 2: params, 3: images,
    4: sprites, 5: audios }, MovieParams { 1: viewBoxWidth (float), 2: viewBoxHeight, 3: fps, 4: frames }.
    """
    if data[:2] == b"PK":
        raise _bad("Eski SVGA 1.x dosyası desteklenmiyor; SVGA 2.x olarak dışa aktarın.")
    unpacker = zlib.decompressobj()
    try:
        movie = unpacker.decompress(data, MAX_SVGA_UNPACKED_BYTES)
    except zlib.error:
        raise _bad("Dosya geçerli bir SVGA değil.") from None
    if unpacker.unconsumed_tail:
        raise _bad("SVGA dosyası açılınca çok büyük.")
    params = None
    has_sprites = False
    for number, wire, value in _protobuf_fields(movie):
        if number == 2 and wire == 2:
            params = value
        elif number == 4 and wire == 2:
            has_sprites = True
    if params is None or not has_sprites:
        raise _bad("Dosya geçerli bir SVGA değil.")
    width = height = fps = frames = 0
    for number, wire, value in _protobuf_fields(params):
        if number in (1, 2) and wire == 5:
            side = struct.unpack("<f", value)[0]
            if number == 1:
                width = side
            else:
                height = side
        elif number == 3 and wire == 0:
            fps = value
        elif number == 4 and wire == 0:
            frames = value
    return _finish(int(width), int(height), fps=fps, frames=frames)


# ── Hareketli WebP denetimi ───────────────────────────────────────────────────

MAX_WEBP_SIDE_PX = 1080
MAX_WEBP_FRAMES = 300


def inspect_webp(data: bytes) -> dict:
    """
    Yalnızca dosyanın iskeletini okur, kareleri açmaz (hızlı, bellek yemez). Yapı: "RIFF" boyut "WEBP",
    sonra parçalar: VP8X (en-boy), ANMF (bir kare; içinde karenin süresi).
    """
    width = height = frames = duration_ms = 0
    pos = 12
    while pos + 8 <= len(data):
        kind, size = data[pos:pos + 4], int.from_bytes(data[pos + 4:pos + 8], "little")
        body = pos + 8
        if body + size > len(data):
            raise _bad("WebP dosyası bozuk.")
        if kind == b"VP8X" and size >= 10:
            width = int.from_bytes(data[body + 4:body + 7], "little") + 1
            height = int.from_bytes(data[body + 7:body + 10], "little") + 1
        elif kind == b"ANMF" and size >= 16:
            frames += 1
            duration_ms += int.from_bytes(data[body + 12:body + 15], "little")
        pos = body + size + size % 2        # parçalar çift bayta hizalıdır
    if frames < 2 or not duration_ms:
        raise _bad("WebP dosyası hareketli değil.")
    if width > MAX_WEBP_SIDE_PX or height > MAX_WEBP_SIDE_PX or frames > MAX_WEBP_FRAMES:
        raise _bad(f"Hareketli WebP en fazla {MAX_WEBP_SIDE_PX} px ve {MAX_WEBP_FRAMES} kare olabilir.")
    return _finish(width, height, fps=frames / duration_ms * 1000, frames=frames)


def _finish(width: int, height: int, fps: float, frames: float) -> dict:
    if not (0 < width <= MAX_SIDE_PX and 0 < height <= MAX_SIDE_PX):
        raise _bad(f"Animasyonun en/boyu 1-{MAX_SIDE_PX} px arasında olmalı.")
    if not (0 < fps <= MAX_FPS) or frames <= 0:
        raise _bad("Animasyonun kare hızı ya da kare sayısı geçersiz.")
    duration_ms = round(frames / fps * 1000)
    if not MIN_DURATION_MS <= duration_ms <= MAX_DURATION_MS:
        raise _bad(f"Animasyon {MIN_DURATION_MS / 1000:g}-{MAX_DURATION_MS // 1000} saniye arasında olmalı.")
    return {"width": width, "height": height, "duration_ms": duration_ms}


def inspect_file(data: bytes) -> tuple[str, str, dict]:
    """Biçimi içerikten tanır (uzantıya / başlığa güvenilmez). Dönüş: (biçim, uzantı, bilgi)."""
    if not data:
        raise _bad("Dosya boş.")
    if len(data) > MAX_FILE_BYTES:
        raise _bad("Animasyon dosyası en fazla 3 MB olabilir.")
    if data.lstrip()[:1] == b"{":
        return "lottie", "json", inspect_lottie(data)
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp", "webp", inspect_webp(data)
    return "svga", "svga", inspect_svga(data)


def check_mp3(data: bytes) -> None:
    if not data or len(data) > MAX_SOUND_BYTES:
        raise _bad("Ses dosyası en fazla 600 KB olabilir.")
    # mp3 ya "ID3" etiketiyle ya da çerçeve eşleme bitleriyle (11 bit 1) başlar
    if not (data[:3] == b"ID3" or (data[0] == 0xFF and data[1] & 0xE0 == 0xE0)):
        raise _bad("Ses dosyası mp3 olmalı.")


# ── Panel işlemleri ───────────────────────────────────────────────────────────

async def _get(db: AsyncSession, animation_id: int) -> Animation:
    animation = await db.get(Animation, animation_id)
    if animation is None:
        raise NotFoundError("Animasyon bulunamadı.")
    return animation


async def _usage(db: AsyncSession, column) -> dict[int, int]:
    rows = await db.execute(select(column, func.count()).where(column.is_not(None)).group_by(column))
    return dict(rows.all())


async def _out(db: AsyncSession, animation: Animation) -> AnimationAdminOut:
    gifts = await db.scalar(select(func.count()).where(Gift.animation_id == animation.id))
    items = await db.scalar(select(func.count()).where(StoreItem.animation_id == animation.id))
    out = AnimationAdminOut.model_validate(animation)
    out.used_by_gifts, out.used_by_items = gifts or 0, items or 0
    return out


async def list_animations(db: AsyncSession) -> list[AnimationAdminOut]:
    gift_usage = await _usage(db, Gift.animation_id)
    item_usage = await _usage(db, StoreItem.animation_id)
    result = []
    for animation in await db.scalars(select(Animation).order_by(Animation.id.desc())):
        out = AnimationAdminOut.model_validate(animation)
        out.used_by_gifts = gift_usage.get(animation.id, 0)
        out.used_by_items = item_usage.get(animation.id, 0)
        result.append(out)
    return result


async def create(db: AsyncSession, staff: User, name: str, display: str, data: bytes) -> AnimationAdminOut:
    fmt, extension, info = inspect_file(data)
    key = await media_storage.save("animations", extension, data)
    animation = Animation(name=name, format=fmt, file_key=key, display=display, size_bytes=len(data),
                          created_by=staff.id, **info)
    db.add(animation)
    await db.commit()
    audit("animation_created", animation_id=animation.id, format=fmt, size_bytes=len(data))
    await staff_service.record(db, staff.id, "animation_created", "animation", animation.id, name)
    return await _out(db, animation)


async def replace_file(db: AsyncSession, staff: User, animation_id: int, data: bytes) -> AnimationAdminOut:
    """Dosyayı değiştirir. Yeni dosya yeni ad alır; eskisi kayıt değiştikten SONRA silinir."""
    animation = await _get(db, animation_id)
    fmt, extension, info = inspect_file(data)
    old_key = animation.file_key
    animation.file_key = await media_storage.save("animations", extension, data)
    animation.format, animation.size_bytes = fmt, len(data)
    for field_name, value in info.items():
        setattr(animation, field_name, value)
    await db.commit()
    await media_storage.delete(old_key)
    audit("animation_file_replaced", animation_id=animation.id, format=fmt, size_bytes=len(data))
    await staff_service.record(db, staff.id, "animation_file_replaced", "animation", animation.id, animation.name)
    return await _out(db, animation)


async def set_sound(db: AsyncSession, staff: User, animation_id: int, data: bytes | None) -> AnimationAdminOut:
    """Sesi ekler/değiştirir; `data` None ise sesi kaldırır."""
    animation = await _get(db, animation_id)
    if data is not None:
        check_mp3(data)
    old_key = animation.sound_key
    animation.sound_key = await media_storage.save("animations", "mp3", data) if data is not None else None
    await db.commit()
    if old_key:
        await media_storage.delete(old_key)
    action = "animation_sound_set" if data is not None else "animation_sound_removed"
    audit(action, animation_id=animation.id)
    await staff_service.record(db, staff.id, action, "animation", animation.id, animation.name)
    return await _out(db, animation)


async def update(db: AsyncSession, staff: User, animation_id: int, data: AnimationUpdate) -> AnimationAdminOut:
    animation = await _get(db, animation_id)
    changes = data.model_dump(exclude_unset=True, exclude_none=True)
    for field_name, value in changes.items():
        setattr(animation, field_name, value)
    await db.commit()
    audit("animation_updated", animation_id=animation.id, changes=changes)
    await staff_service.record(db, staff.id, "animation_updated", "animation", animation.id, f"{animation.name}: {changes}")
    return await _out(db, animation)


async def delete(db: AsyncSession, staff: User, animation_id: int) -> None:
    """Siler; bağlı hediye ve giriş efektleri CSS animasyonuna döner."""
    animation = await _get(db, animation_id)
    keys = [k for k in (animation.file_key, animation.sound_key) if k]
    # SQLite yabancı anahtar kuralını (SET NULL) her zaman uygulamaz; bağları elle boşaltıyoruz.
    await db.execute(sa_update(Gift).where(Gift.animation_id == animation.id).values(animation_id=None))
    await db.execute(sa_update(StoreItem).where(StoreItem.animation_id == animation.id).values(animation_id=None))
    name = animation.name
    await db.delete(animation)
    await db.commit()
    for key in keys:
        await media_storage.delete(key)
    audit("animation_deleted", animation_id=animation_id)
    await staff_service.record(db, staff.id, "animation_deleted", "animation", animation_id, name)


async def ensure_exists(db: AsyncSession, animation_id: int | None) -> None:
    """Hediyeye / efekte bağlanacak animasyon var mı? (None = bağı kaldır, her zaman geçerli)"""
    if animation_id is not None:
        await _get(db, animation_id)


# ── Herkese açık dosya ────────────────────────────────────────────────────────

MEDIA_TYPES = {"json": "application/json", "svga": "application/octet-stream", "webp": "image/webp", "mp3": "audio/mpeg"}


async def public_file(db: AsyncSession, name: str):
    """`/media/animations/<ad>`: yalnızca kayıtlı bir animasyonun dosyası ya da sesi verilir."""
    key = f"animations/{name}"
    if not KEY_PATTERN.match(key):
        raise NotFoundError("Dosya bulunamadı.")
    found = await db.scalar(select(Animation.id).where((Animation.file_key == key) | (Animation.sound_key == key)))
    path = media_storage.local_path(key)
    if found is None or not path.is_file():
        raise NotFoundError("Dosya bulunamadı.")
    return path, MEDIA_TYPES[name.rsplit(".", 1)[1]]


# ── Başlangıç animasyonları ───────────────────────────────────────────────────
# app/assets/animations/ içindeki LottieFiles'tan alınmış ücretsiz animasyonlar (kaynaklar CREDITS.md).
# (dosya, ad, gösterim, bağlanacak hediye id'leri, bağlanacak giriş efekti stilleri)
STARTER_DIR = Path(__file__).resolve().parent.parent / "assets" / "animations"
STARTERS = (
    ("rose.json", "Gül", "banner", (1,), ()),
    ("coffee.json", "Kahve", "banner", (3,), ()),
    ("birthday-cake.json", "Doğum günü pastası", "banner", (5,), ()),
    ("dice.json", "Zar", "banner", (15,), ()),
    ("crown-gem.json", "Mücevherli taç", "fullscreen", (6,), ()),
    ("crown-star.json", "Yıldızlı taç", "fullscreen", (), ("entry-crown",)),
    ("sports-car.json", "Spor araba", "fullscreen", (7,), ("entry-car", "entry-full-car")),
    ("fireworks.json", "Havai fişek", "fullscreen", (8,), ()),
    ("ruby-gem.json", "Yakut", "fullscreen", (9,), ()),
    ("rocket-launch.json", "Roket kalkışı", "fullscreen", (10,), ()),
    ("rocket-small.json", "Roket", "banner", (), ("entry-rocket",)),
    ("dragon.json", "Ejderha", "fullscreen", (11,), ("entry-dragon", "entry-full-dragon")),
    ("planet.json", "Gezegen", "fullscreen", (12,), ()),
    ("sparkles.json", "Kıvılcım", "banner", (), ("entry-spark",)),
    ("diamond.json", "Elmas", "fullscreen", (), ()),
)


async def ensure_starter_animations(db: AsyncSession) -> None:
    """
    Hiç animasyon yoksa başlangıç animasyonlarını ekler ve örnek hediyelere bağlar (canlıda da).
    Personel bir animasyonu bir kez silmişse bir daha eklenmez: silinen geri gelmesin.
    """
    if await db.scalar(select(Animation.id).limit(1)) is not None:
        return
    if await db.scalar(select(StaffAction.id).where(StaffAction.action == "animation_deleted").limit(1)) is not None:
        return
    for file_name, name, display, gift_ids, entry_styles in STARTERS:
        data = (STARTER_DIR / file_name).read_bytes()
        fmt, extension, info = inspect_file(data)
        animation = Animation(name=name, format=fmt, file_key=await media_storage.save("animations", extension, data),
                              display=display, size_bytes=len(data), **info)
        db.add(animation)
        await db.flush()
        # Yalnızca henüz animasyonu olmayanlara bağlanır (panelde seçilmiş olanı ezmesin)
        await db.execute(sa_update(Gift).where(Gift.id.in_(gift_ids), Gift.animation_id.is_(None))
                         .values(animation_id=animation.id))
        if entry_styles:
            await db.execute(sa_update(StoreItem).where(
                StoreItem.kind == "entry_effect", StoreItem.style.in_(entry_styles), StoreItem.animation_id.is_(None),
            ).values(animation_id=animation.id))
    await db.commit()


# Kendi ürettiğimiz 3D animasyonlar (tools/gift-art). Başlangıç animasyonlarının yerini alırlar.
STARTERS_3D = (
    ("rose-3d.webp", "Gül 3D", "banner", (1,), ()),
    ("heart-3d.webp", "Kalp 3D", "banner", (2,), ()),
    ("crown-3d.webp", "Taç 3D", "fullscreen", (6,), ("entry-crown",)),
    ("car-3d.webp", "Klasik araba 3D", "fullscreen", (7,), ("entry-car", "entry-full-car")),
    ("yacht-3d.webp", "Yat 3D", "fullscreen", (8,), ()),
    ("castle-3d.webp", "Şato 3D", "fullscreen", (9,), ()),
    ("rocket-3d.webp", "Roket 3D", "fullscreen", (10,), ("entry-rocket",)),
    ("planet-3d.webp", "Gezegen 3D", "fullscreen", (12,), ()),
)


async def ensure_3d_animations(db: AsyncSession) -> None:
    """
    3D animasyonları bir kez ekler ve bağlar; önceden kurulmuş (canlıdaki) veritabanında da çalışır.
    Personelin yükleyip bağladığı animasyona dokunmaz: yalnızca boş ya da başlangıç animasyonu
    (`created_by` boş) olan bağlar değişir. Panelden silinen 3D animasyon geri gelmez.
    """
    names = [row[1] for row in STARTERS_3D]
    known = set(await db.scalars(select(Animation.name).where(Animation.name.in_(names), Animation.created_by.is_(None))))
    known |= set(await db.scalars(select(StaffAction.detail).where(
        StaffAction.action == "animation_deleted", StaffAction.detail.in_(names))))
    ours = select(Animation.id).where(Animation.created_by.is_(None))
    for file_name, name, display, gift_ids, entry_styles in STARTERS_3D:
        if name in known:
            continue
        data = (STARTER_DIR / file_name).read_bytes()
        fmt, extension, info = inspect_file(data)
        animation = Animation(name=name, format=fmt, file_key=await media_storage.save("animations", extension, data),
                              display=display, size_bytes=len(data), **info)
        db.add(animation)
        await db.flush()
        for model, chosen in ((Gift, Gift.id.in_(gift_ids)),
                              (StoreItem, (StoreItem.kind == "entry_effect") & StoreItem.style.in_(entry_styles))):
            await db.execute(sa_update(model).where(chosen, model.animation_id.is_(None) | model.animation_id.in_(ours))
                             .values(animation_id=animation.id).execution_options(synchronize_session=False))
    await db.commit()

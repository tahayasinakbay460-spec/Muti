"""
VIP 2.0: üyelik satın alınır, seviye VIP puanıyla yükselir.

NASIL ÇALIŞIR? (kullanıcının gözünden)
  1. VIP üyeliğini satın alırsın (30 gün, MEMBERSHIP_PRICE coin) → VIP 1 olursun.
  2. VIP'ken harcadığın her coin (hediye, mağaza, çark, kırmızı zarf, ücretli arama) 1 VIP puanı
     kazandırır. Puan biriktikçe seviye yükselir (VIP_LEVELS'daki eşikler). Puan hiç düşmez.
  3. Her seviye yeni ayrıcalıklar açar (PERKS). Bir sonraki seviyeye kalan puan VIP ekranında görünür.
  4. Üyelik biterse ayrıcalıklar durur; puan ve seviye saklanır, yenileyince kaldığın yerden devam.

Puanı yazan yer: wallet_service.change_balance (bakiyeyi değiştiren tek yer) → `add_points`.
Seviyeyle gelen eşyalar (çerçeve, giriş efekti...) üyelik bitince biter; seviye atlayınca yenileri
VIP ekranı açıldığında / satın almada verilir (`sync_items`).

DEMO KISAYOLU: Üyelik coinle alınıyor. Canlıda App Store / Google Play aboneliği olacak.
"""
from dataclasses import dataclass
from datetime import timedelta

from sqlalchemy import or_, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import utcnow
from app.core.errors import AppError, ConflictError, ForbiddenError
from app.core.logs import audit
from app.core.timefmt import as_utc, local_today
from app.models import StoreItem, User
from app.schemas.store import DailyRewardResult, StoreItemBrief, VipLevelOut, VipPurchaseResult, VipStatus
from app.services import store_service, wallet_service

VIP_DAYS = 30
MEMBERSHIP_PRICE = 3_000


@dataclass(frozen=True)
class VipLevel:
    level: int
    points: int                 # bu seviye için gereken toplam VIP puanı
    daily_coins: int
    item_styles: tuple[str, ...]   # seviyeyle gelen eşyalar (stil adıyla; bkz. catalog_service)
    perks: tuple[str, ...]      # VIP ekranında gösterilen yeni ayrıcalıklar


# Seviyeler kod içinde sabit: değiştirmek iş kararıdır.
VIP_LEVELS = [
    VipLevel(1, 0, 30, ("name-sunset",), ("VIP rozeti", "Renkli isim", "Her gün 30 coin")),
    VipLevel(2, 5_000, 60, ("entry-crown", "bubble-neon"), ("Taç giriş efekti", "Neon sohbet balonu", "Hazır oda temaları")),
    VipLevel(3, 20_000, 120, (), ("Hareketli oda temaları", "Odaya girişte VIP duyurusu")),
    VipLevel(4, 50_000, 200, ("frame-royal",), ("Kraliyet çerçevesi", "Kendi oda arka planını yükleme")),
    VipLevel(5, 120_000, 300, (), ("Yöneticiler odadan atamaz (oda sahibi atabilir)", "Gizli profil ziyareti")),
    VipLevel(6, 300_000, 500, ("entry-full-dragon",), ("Tam ekran ejderha girişi", "Hareketli (GIF) avatar ve oda arka planı")),
    VipLevel(7, 800_000, 800, ("name-gold",), ("Altın isim", "Özel ID (ör. 888888)", "Yöneticiler susturamaz")),
]
MAX_LEVEL = len(VIP_LEVELS)

# Ayrıcalık → gereken VIP seviyesi. Yetki kontrolleri her zaman sunucuda bunu kullanır.
PERKS = {
    "room_theme_basic": 2,
    "room_theme_animated": 3,
    "entry_announce": 3,
    "room_background_upload": 4,
    "anti_kick": 5,
    "hidden_visit": 5,
    "gif_media": 6,
    "vanity_id": 7,
    "anti_mute": 7,
}

# Bu türlerdeki coin harcaması VIP puanı kazandırır (coin satın alma, iade, ödül kazandırmaz).
POINT_TYPES = {"gift_sent", "store_purchase", "wheel_spin", "red_packet_sent", "call_charge", "vip_purchase"}


def level_for(points: int) -> int:
    return max(lv.level for lv in VIP_LEVELS if points >= lv.points)


def level_item_styles(level: int) -> list[str]:
    """Bu seviyeye kadar (dahil) verilen eşyaların stilleri, küçük seviyeden büyüğe."""
    return [style for lv in VIP_LEVELS if lv.level <= level for style in lv.item_styles]


def has_perk(user: User, perk: str) -> bool:
    return user.active_vip_level() >= PERKS[perk]


def require_perk(user: User, perk: str, what: str) -> None:
    need = PERKS[perk]
    if user.active_vip_level() < need:
        raise ForbiddenError(f"{what} VIP {need} ve üstüne özel.", code="vip_level_required")


async def add_points(db: AsyncSession, user_id: int, coins: int) -> None:
    """
    VIP'ken harcanan coin kadar puan ekler ve gerekirse seviyeyi yükseltir (düşürmez).
    Üyeliği olmayanın puanı artmaz. Tek komutla (atomik); commit çağıranda.
    """
    now = utcnow()
    active = or_(User.vip_expires_at > now, User.vip_expires_at.is_(None))
    row = (await db.execute(
        update(User).where(User.id == user_id, User.vip_level > 0, active)
        .values(vip_points=User.vip_points + coins)
        .returning(User.vip_points, User.vip_level)
        .execution_options(synchronize_session=False)
    )).first()
    if row is None:
        return
    points, level = row
    new_level = level_for(points)
    if new_level > level:
        await db.execute(update(User).where(User.id == user_id).values(vip_level=new_level)
                         .execution_options(synchronize_session=False))
        audit("vip_level_up", vip_level=new_level, vip_points=points)


async def sync_items(db: AsyncSession, user: User) -> None:
    """Seviyeye kadar olan bütün eşyaları üyelik bitişine kadar verir (her türden en yükseği takılı)."""
    level = user.active_vip_level()
    if not level or user.vip_expires_at is None:
        return
    styles = level_item_styles(level)
    items = {item.style: item for item in await db.scalars(select(StoreItem).where(StoreItem.style.in_(styles)))}
    for style in styles:   # sıra küçükten büyüğe: aynı türde en yüksek seviyenin eşyası en son takılır
        if style in items:
            await store_service.grant_item(db, user.id, items[style], until=as_utc(user.vip_expires_at))


async def get_status(db: AsyncSession, user: User) -> VipStatus:
    if user.active_vip_level():
        await sync_items(db, user)
        await db.commit()
        await db.refresh(user)
    styles = {style for lv in VIP_LEVELS for style in lv.item_styles}
    items = {item.style: item for item in await db.scalars(select(StoreItem).where(StoreItem.style.in_(styles)))}
    level = user.active_vip_level()
    shown = level or user.vip_level   # süresi bitmiş üyelikte de kaldığı seviye görünsün
    next_level = VIP_LEVELS[shown] if 0 < shown < MAX_LEVEL else (VIP_LEVELS[0] if shown == 0 else None)
    return VipStatus(
        level=level,
        saved_level=user.vip_level,
        points=user.vip_points,
        next_level_points=next_level.points if next_level and shown else None,
        is_member=bool(level),
        expires_at=as_utc(user.vip_expires_at) if level and user.vip_expires_at else None,
        daily_reward_available=bool(level) and user.vip_daily_claimed_on != local_today(),
        membership_price=MEMBERSHIP_PRICE,
        membership_days=VIP_DAYS,
        vanity_id=user.vanity_id,
        levels=[
            VipLevelOut(
                level=lv.level, points=lv.points, daily_coins=lv.daily_coins, perks=list(lv.perks),
                items=[StoreItemBrief.model_validate(items[s]) for s in lv.item_styles if s in items],
            )
            for lv in VIP_LEVELS
        ],
    )


async def purchase(db: AsyncSession, user: User, idempotency_key: str | None) -> VipPurchaseResult:
    """
    VIP üyeliği alır ya da uzatır (30 gün, kalan sürenin üstüne eklenir). İlk kez alan VIP 1 olur;
    daha önce üye olmuş olan saklı seviyesinden devam eder.
    """
    async def result() -> VipPurchaseResult:
        await db.refresh(user)
        return VipPurchaseResult(coin_balance=user.coin_balance, status=await get_status(db, user))

    if await wallet_service.find_by_idempotency_key(db, user.id, idempotency_key):
        return await result()
    if user.active_vip_level() and user.vip_expires_at is None:
        raise ConflictError("Süresiz VIP üyeliğin var.", code="vip_permanent")

    now = utcnow()
    start = as_utc(user.vip_expires_at) if user.active_vip_level() else now
    expires_at = max(start, now) + timedelta(days=VIP_DAYS)
    try:
        await wallet_service.change_balance(
            db, user_id=user.id, currency="coin", delta=-MEMBERSHIP_PRICE, type="vip_purchase",
            label=f"VIP üyelik ({VIP_DAYS} gün)", idempotency_key=idempotency_key,
        )
        await db.refresh(user)
        user.vip_level = max(user.vip_level, level_for(user.vip_points))
        user.vip_expires_at = expires_at
        await sync_items(db, user)
        await db.commit()
        audit("vip_purchase", vip_level=user.vip_level, price=MEMBERSHIP_PRICE, expires_at=expires_at.isoformat())
    except IntegrityError:
        await db.rollback()
        if await wallet_service.find_by_idempotency_key(db, user.id, idempotency_key):
            return await result()
        raise
    except Exception:
        await db.rollback()
        raise
    return await result()


async def claim_daily_reward(db: AsyncSession, user: User) -> DailyRewardResult:
    """Günlük VIP ödülü (seviyeye göre). Günde bir kez; iki istek aynı anda gelse bile yalnızca biri kazanır."""
    level = user.active_vip_level()
    if not level:
        raise ForbiddenError("Günlük ödül VIP üyelere özel.", code="vip_required")
    today = local_today()

    # "Bugün almadıysa bugün aldı olarak işaretle" tek komutla: aynı anda gelen ikinci
    # istek hiçbir satırı değiştiremez ve reddedilir (para kuralındaki yöntemin aynısı).
    marked = await db.execute(
        update(User)
        .where(User.id == user.id, or_(User.vip_daily_claimed_on.is_(None), User.vip_daily_claimed_on != today))
        .values(vip_daily_claimed_on=today)
        .execution_options(synchronize_session=False)
    )
    if marked.rowcount != 1:
        await db.rollback()
        raise ConflictError("Bugünkü ödülünü zaten aldın.", code="daily_reward_claimed")

    coins = VIP_LEVELS[min(level, MAX_LEVEL) - 1].daily_coins
    try:
        balance = await wallet_service.change_balance(
            db, user_id=user.id, currency="coin", delta=coins, type="vip_daily", label=f"VIP {level} günlük ödül",
        )
        await db.commit()
        audit("vip_daily_reward", vip_level=level, coins=coins)
    except Exception:
        await db.rollback()
        raise
    return DailyRewardResult(coins=coins, coin_balance=balance)


async def set_vanity_id(db: AsyncSession, user: User, vanity_id: str | None) -> VipStatus:
    """Özel ID (VIP 7): 4-9 rakam, benzersiz, başka birinin gerçek ID'siyle aynı olamaz. Boş → kaldır."""
    if vanity_id:
        require_perk(user, "vanity_id", "Özel ID")
        if vanity_id != user.vanity_id:
            taken = await db.scalar(select(User.id).where(User.vanity_id == vanity_id))
            if taken or await db.get(User, int(vanity_id)) is not None:
                raise AppError("Bu ID alınmış, başka bir numara dene.", code="vanity_id_taken")
    user.vanity_id = vanity_id or None
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()   # iki kişi aynı anda aynı numarayı aldı
        raise AppError("Bu ID alınmış, başka bir numara dene.", code="vanity_id_taken") from None
    audit("vanity_id_set", vanity_id=vanity_id or "")
    return await get_status(db, user)

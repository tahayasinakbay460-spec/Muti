"""
VIP 2.0: üyelik satın alınır, seviye VIP puanıyla yükselir.

NASIL ÇALIŞIR? (kullanıcının gözünden)
  1. VIP üyeliğini satın alırsın (varsayılan 30 gün, 3.000 coin) → VIP 1 olursun.
  2. VIP'ken harcadığın her coin (hediye, mağaza, çark, kırmızı zarf, ücretli arama) 1 VIP puanı
     kazandırır. Puan biriktikçe seviye yükselir (panelde belirlenen eşikler). Puan hiç düşmez.
  3. Her seviye yeni ayrıcalıklar açar (PERK_LABELS). Bir sonraki seviyeye kalan puan VIP ekranında görünür.
  4. Üyelik sürerken yaptığın her coin yüklemesi süreyi yeniden 30 güne tamamlar; 30 gün hiç yüklemezsen
     üyelik biter (`extend_on_topup`).
  5. Üyelik biterse ayrıcalıklar durur; puan ve seviye saklanır, yenileyince kaldığın yerden devam.

Fiyat, süre, puan eşikleri, günlük ödüller ve ayrıcalıkların seviyesi panelden değişir (settings_service).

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
from app.services import settings_service, store_service, wallet_service

@dataclass(frozen=True)
class LevelGift:
    """Seviyeyle gelen eşyalar. Puan, günlük ödül ve ayrıcalık seviyeleri panelden değişir; bunlar koddadır."""
    item_styles: tuple[str, ...]   # stil adıyla; bkz. catalog_service
    labels: tuple[str, ...]        # VIP ekranında görünen adları


LEVEL_GIFTS = [
    LevelGift(("name-sunset",), ("VIP rozeti", "Renkli isim")),
    LevelGift(("entry-crown", "bubble-neon"), ("Taç giriş efekti", "Neon sohbet balonu")),
    LevelGift((), ()),
    LevelGift(("frame-royal",), ("Kraliyet çerçevesi",)),
    LevelGift((), ()),
    LevelGift(("entry-full-dragon",), ("Tam ekran ejderha girişi",)),
    LevelGift(("name-gold",), ("Altın isim",)),
]
MAX_LEVEL = len(LEVEL_GIFTS)

# Ayrıcalıkların VIP ekranındaki ve paneldeki adları. Hangi seviyede açıldıkları: settings_service.vip().perks.
# Yetki kontrolleri her zaman sunucuda, `has_perk` / `require_perk` ile.
PERK_LABELS = {
    "room_theme_basic": "Hazır oda temaları",
    "room_theme_animated": "Hareketli oda temaları",
    "entry_announce": "Odaya girişte VIP duyurusu",
    "room_background_upload": "Kendi oda arka planını yükleme",
    "anti_kick": "Yöneticiler odadan atamaz (oda sahibi atabilir)",
    "hidden_visit": "Gizli profil ziyareti",
    "gif_media": "Hareketli (GIF) avatar ve oda arka planı",
    "vanity_id": "Özel ID (ör. 888888)",
    "anti_mute": "Yöneticiler susturamaz",
}

# Bu türlerdeki coin harcaması VIP puanı kazandırır (coin satın alma, iade, ödül kazandırmaz).
POINT_TYPES = {"gift_sent", "store_purchase", "wheel_spin", "red_packet_sent", "call_charge", "message_charge",
               "vip_purchase"}


def level_for(points: int) -> int:
    return max(number for number, lv in enumerate(settings_service.vip().levels, start=1) if points >= lv.points)


def level_item_styles(level: int) -> list[str]:
    """Bu seviyeye kadar (dahil) verilen eşyaların stilleri, küçük seviyeden büyüğe."""
    return [style for gift in LEVEL_GIFTS[:level] for style in gift.item_styles]


def perk_level(perk: str) -> int:
    """Bu ayrıcalık kaçıncı VIP seviyesinde açılıyor? (panelden değişebilir)"""
    return settings_service.vip().perks[perk]


def has_perk(user: User, perk: str) -> bool:
    return user.active_vip_level() >= perk_level(perk)


def require_perk(user: User, perk: str, what: str) -> None:
    need = perk_level(perk)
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


async def sync_items(db: AsyncSession, user: User, *, equip: bool = True) -> None:
    """Seviyeye kadar olan bütün eşyaları üyelik bitişine kadar verir (`equip`: her türden en yükseği takılır)."""
    level = user.active_vip_level()
    if not level or user.vip_expires_at is None:
        return
    styles = level_item_styles(level)
    items = {item.style: item for item in await db.scalars(select(StoreItem).where(StoreItem.style.in_(styles)))}
    for style in styles:   # sıra küçükten büyüğe: aynı türde en yüksek seviyenin eşyası en son takılır
        if style in items:
            await store_service.grant_item(db, user.id, items[style], until=as_utc(user.vip_expires_at), equip=equip)


async def extend_on_topup(db: AsyncSession, user_id: int) -> None:
    """
    Coin yüklenince (paket ya da bayi) süren üyelik bugünden itibaren yeniden `membership_days` güne tamamlanır;
    yani düzenli yükleyen VIP'i hiç kaybetmez, bu süre boyunca hiç yüklemeyenin üyeliği biter.
    Daha uzun kalan süre kısalmaz. Üyeliği olmayana üyelik vermez: VIP ayrıca satın alınır.
    commit YAPMAZ: yüklemeyle aynı transaction'da kalıcı olur.
    """
    now = utcnow()
    until = now + timedelta(days=settings_service.vip().membership_days)
    changed = await db.execute(
        update(User).where(User.id == user_id, User.vip_level > 0, User.vip_expires_at > now, User.vip_expires_at < until)
        .values(vip_expires_at=until).execution_options(synchronize_session=False)
    )
    if changed.rowcount != 1:
        return
    user = await db.get(User, user_id, populate_existing=True)
    # Takılı eşyaya dokunma: kişi başka çerçeve taktıysa coin yüklemek onu değiştirmesin, yalnızca süre uzasın.
    await sync_items(db, user, equip=False)
    audit("vip_extended_by_topup", user_id=user_id, expires_at=until.isoformat())


async def get_status(db: AsyncSession, user: User) -> VipStatus:
    if user.active_vip_level():
        await sync_items(db, user)
        await db.commit()
        await db.refresh(user)
    config = settings_service.vip()
    styles = set(level_item_styles(MAX_LEVEL))
    items = {item.style: item for item in await db.scalars(select(StoreItem).where(StoreItem.style.in_(styles)))}
    level = user.active_vip_level()
    shown = level or user.vip_level   # süresi bitmiş üyelikte de kaldığı seviye görünsün
    next_level = config.levels[shown] if 0 < shown < MAX_LEVEL else None
    return VipStatus(
        level=level,
        saved_level=user.vip_level,
        points=user.vip_points,
        next_level_points=next_level.points if next_level else None,
        is_member=bool(level),
        expires_at=as_utc(user.vip_expires_at) if level and user.vip_expires_at else None,
        daily_reward_available=bool(level) and user.vip_daily_claimed_on != local_today(),
        membership_price=config.membership_price,
        membership_days=config.membership_days,
        vanity_id=user.vanity_id,
        can_set_vanity_id=has_perk(user, "vanity_id"),
        levels=[
            VipLevelOut(
                level=number, points=lv.points, daily_coins=lv.daily_coins,
                perks=[*gift.labels, *(label for perk, label in PERK_LABELS.items() if config.perks[perk] == number)],
                items=[StoreItemBrief.model_validate(items[s]) for s in gift.item_styles if s in items],
            )
            for number, (lv, gift) in enumerate(zip(config.levels, LEVEL_GIFTS), start=1)
        ],
    )


async def purchase(db: AsyncSession, user: User, idempotency_key: str | None) -> VipPurchaseResult:
    """
    VIP üyeliği alır ya da uzatır (panelde belirlenen gün kadar, kalan sürenin üstüne eklenir). İlk kez alan VIP 1 olur;
    daha önce üye olmuş olan saklı seviyesinden devam eder.
    """
    async def result() -> VipPurchaseResult:
        await db.refresh(user)
        return VipPurchaseResult(coin_balance=user.coin_balance, status=await get_status(db, user))

    if await wallet_service.find_by_idempotency_key(db, user.id, idempotency_key):
        return await result()
    if user.active_vip_level() and user.vip_expires_at is None:
        raise ConflictError("Süresiz VIP üyeliğin var.", code="vip_permanent")

    config = settings_service.vip()
    price, days = config.membership_price, config.membership_days
    now = utcnow()
    start = as_utc(user.vip_expires_at) if user.active_vip_level() else now
    expires_at = max(start, now) + timedelta(days=days)
    try:
        await wallet_service.change_balance(
            db, user_id=user.id, currency="coin", delta=-price, type="vip_purchase",
            label=f"VIP üyelik ({days} gün)", idempotency_key=idempotency_key,
        )
        await db.refresh(user)
        user.vip_level = max(user.vip_level, level_for(user.vip_points))
        user.vip_expires_at = expires_at
        await sync_items(db, user)
        await db.commit()
        audit("vip_purchase", vip_level=user.vip_level, price=price, expires_at=expires_at.isoformat())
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

    coins = settings_service.vip().levels[min(level, MAX_LEVEL) - 1].daily_coins
    if coins == 0:   # panelde bu seviyenin ödülü kapatılmış
        await db.commit()
        return DailyRewardResult(coins=0, coin_balance=user.coin_balance)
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

"""
Şans çarkı: coinle çevrilir, ne çıkacağını SUNUCU çeker (istemci yalnızca animasyonu oynatır).

OLASILIK: PRIZES tablosundaki ağırlıklar. Coin olarak beklenen dönüş harcananın ~%80'i (eşyalar hariç;
kalanı uygulamanın payı); tablo değişince `expected_return()` testte kontrol edilir. Rastgelelik tahmin edilemez kaynaktan.
PARA: çevirme ücreti ve kazanç ayrı ayrı deftere yazılır; idempotency anahtarıyla aynı istek iki kez
çevirmez (ağ kopup istek tekrar giderse).
"""
import secrets

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ConflictError
from app.core.logs import audit
from app.models import StoreItem
from app.schemas.fun import WheelOut, WheelPrizeOut, WheelSpinResult
from app.services import store_service, wallet_service

COST = 100
# (ağırlık, etiket, emoji, coin, eşya stili, eşya günü)
PRIZES = [
    (380, "Boş", "🍀", 0, None, 0),
    (250, "20 coin", "🪙", 20, None, 0),
    (150, "50 coin", "🪙", 50, None, 0),
    (110, "100 coin", "💰", 100, None, 0),
    (50, "300 coin", "💰", 300, None, 0),
    (15, "1.000 coin", "💎", 1000, None, 0),
    (40, "Neon çerçeve (3 gün)", "🖼️", 0, "frame-neon", 3),
    (5, "5.000 coin", "👑", 5000, None, 0),
]
_random = secrets.SystemRandom()


def expected_return() -> float:
    """Bir çevirmenin ortalama coin dönüşü / ücret (eşyalar hariç)."""
    total = sum(p[0] for p in PRIZES)
    return sum(p[0] * p[3] for p in PRIZES) / total / COST


def info() -> WheelOut:
    return WheelOut(cost=COST, prizes=[WheelPrizeOut(label=p[1], emoji=p[2]) for p in PRIZES])


def _draw() -> int:
    roll = _random.randrange(sum(p[0] for p in PRIZES))
    for index, prize in enumerate(PRIZES):
        if roll < prize[0]:
            return index
        roll -= prize[0]
    return 0   # pragma: no cover (ağırlıkların toplamı aşılmaz)


async def spin(db: AsyncSession, user_id: int, idempotency_key: str | None) -> WheelSpinResult:
    key = f"wheel:{idempotency_key}" if idempotency_key else None
    if await wallet_service.find_by_idempotency_key(db, user_id, key):
        # Aynı istek ikinci kez geldi (ağ koptu, tekrar gönderildi): ikinci kez çevrilmez
        raise ConflictError("Bu çevirme zaten yapıldı.", code="duplicate_request")
    balance = await wallet_service.change_balance(
        db, user_id=user_id, currency="coin", delta=-COST, type="wheel_spin", label="Şans çarkı",
        idempotency_key=key,
    )
    index = _draw()
    _weight, label, emoji, coins, item_style, item_days = PRIZES[index]
    if coins:
        balance = await wallet_service.change_balance(
            db, user_id=user_id, currency="coin", delta=coins, type="wheel_win", label=f"Şans çarkı: {label}",
        )
    if item_style:
        item = await db.scalar(select(StoreItem).where(StoreItem.style == item_style))
        if item is not None:
            await store_service.grant_item(db, user_id, item, days=item_days, equip=False)
    await db.commit()
    audit("wheel_spun", prize=label, coins_won=coins)
    return WheelSpinResult(prize_index=index, prize=WheelPrizeOut(label=label, emoji=emoji), coins_won=coins, coin_balance=balance)

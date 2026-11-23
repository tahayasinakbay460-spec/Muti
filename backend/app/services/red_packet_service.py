"""
Kırmızı zarf (coin yağmuru): biri odaya coin bırakır, odadakiler kapar.

AKIŞ
  1. Gönderen `POST /rooms/{id}/red-packets` {coins, count}: coin hemen bakiyesinden düşer, zarf
     odaya duyurulur (`room:red_packet`). OPEN_DELAY saniye sonra açılır: herkes aynı anda başlasın.
  2. Odadakiler `.../claim` der. Her kapışta kalan coinden rastgele bir pay düşer (son kişi kalanın
     hepsini alır). Pay "kalan ortalamanın en fazla 2 katı" kuralıyla seçilir: ilk kapan her şeyi
     almasın, herkese bir şey kalsın.
  3. EXPIRE süresinde bitmeyen zarfın kalan coini gönderene geri döner (dakikalık iş, jobs.py).

PARA GÜVENLİĞİ
  - Kalanı düşürmek tek komut: "kalan kişi sayısı hâlâ X ise düş". Aynı anda iki kişi kapsa biri
    tekrar dener; kalan asla eksiye inmez, toplam asla aşılmaz.
  - (zarf, kişi) benzersiz: aynı kişi iki kez kapamaz. Bütün coin hareketleri defterde.
"""
import secrets
from datetime import timedelta

from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import utcnow
from app.core.errors import AppError, ConflictError, NotFoundError
from app.core.logs import audit
from app.core.timefmt import as_utc
from app.models import RedPacket, RedPacketClaim
from app.realtime import events
from app.realtime.hub import room_hub
from app.realtime.state import room_state
from app.schemas.fun import RedPacketClaimResult, RedPacketCreate, RedPacketOut
from app.services import room_service, user_service, wallet_service

OPEN_DELAY_SECONDS = 5
EXPIRE_MINUTES = 3
_random = secrets.SystemRandom()   # tahmin edilemeyen rastgelelik (para dağıtıyor)


def split_share(remaining_coins: int, remaining_count: int) -> int:
    """Bir kişinin payı: son kişiye kalanın hepsi; diğerlerine 1 ile (kalan ortalama × 2) arası, herkese en az 1 kalır."""
    if remaining_count <= 1:
        return remaining_coins
    most = min(remaining_coins - (remaining_count - 1), max(1, (remaining_coins * 2) // remaining_count))
    return _random.randint(1, max(1, most))


async def _out(db: AsyncSession, packet: RedPacket) -> RedPacketOut:
    sender = await user_service.present_user(db, await user_service.get_user(db, packet.sender_id), viewer_id=None)
    return RedPacketOut(
        id=packet.id, room_id=packet.room_id, sender=sender, total_coins=packet.total_coins, count=packet.count,
        remaining_count=packet.remaining_count, opens_at=as_utc(packet.opens_at), expires_at=as_utc(packet.expires_at),
        server_time=utcnow(),
    )


async def send(db: AsyncSession, user_id: int, room_id: int, data: RedPacketCreate, idempotency_key: str | None) -> RedPacketOut:
    room = await room_service.get_room_row(db, room_id)
    if not await room_state.is_in_room(room.id, user_id):
        raise AppError("Zarf bırakmak için odada olmalısın.", code="not_in_room")
    if data.coins < data.count:
        raise AppError("Her kişiye en az 1 coin düşmeli.", code="too_few_coins")
    key = f"rp-send:{idempotency_key}" if idempotency_key else None
    if await wallet_service.find_by_idempotency_key(db, user_id, key):
        raise ConflictError("Bu zarf zaten gönderildi.", code="duplicate_request")
    now = utcnow()
    packet = RedPacket(
        room_id=room.id, sender_id=user_id, total_coins=data.coins, count=data.count,
        remaining_coins=data.coins, remaining_count=data.count,
        opens_at=now + timedelta(seconds=OPEN_DELAY_SECONDS), expires_at=now + timedelta(minutes=EXPIRE_MINUTES),
    )
    db.add(packet)
    await db.flush()
    await wallet_service.change_balance(
        db, user_id=user_id, currency="coin", delta=-data.coins, type="red_packet_sent",
        label=f"Kırmızı zarf ({data.count} kişilik)", room_id=room.id,
        idempotency_key=key,
    )
    await db.commit()
    audit("red_packet_sent", room_id=room.id, packet_id=packet.id, coins=data.coins, count=data.count)
    out = await _out(db, packet)
    await room_hub.publish(room.id, events.ROOM_RED_PACKET, {"packet": out.model_dump(mode="json")})
    return out


async def list_active(db: AsyncSession, room_id: int) -> list[RedPacketOut]:
    """Odaya sonradan gelen de süren zarfları görsün."""
    rows = await db.scalars(select(RedPacket).where(
        RedPacket.room_id == room_id, RedPacket.remaining_count > 0, RedPacket.expires_at > utcnow(),
        RedPacket.refunded_at.is_(None)))
    return [await _out(db, row) for row in rows]


async def claim(db: AsyncSession, user_id: int, room_id: int, packet_id: int) -> RedPacketClaimResult:
    packet = await db.get(RedPacket, packet_id)
    if packet is None or packet.room_id != room_id:
        raise NotFoundError("Zarf bulunamadı.")
    if not await room_state.is_in_room(room_id, user_id):
        raise AppError("Kapmak için odada olmalısın.", code="not_in_room")
    now = utcnow()
    if as_utc(packet.opens_at) > now:
        raise AppError("Zarf henüz açılmadı.", code="packet_not_open")
    if as_utc(packet.expires_at) <= now or packet.refunded_at is not None:
        raise AppError("Zarfın süresi doldu.", code="packet_expired")
    if await db.scalar(select(RedPacketClaim.id).where(RedPacketClaim.packet_id == packet.id, RedPacketClaim.user_id == user_id)):
        raise ConflictError("Bu zarftan zaten kaptın.", code="already_claimed")

    for _attempt in range(5):
        await db.refresh(packet)
        if packet.remaining_count <= 0:
            raise ConflictError("Zarf bitti, herkes kaptı.", code="packet_empty")
        share = split_share(packet.remaining_coins, packet.remaining_count)
        # Tek komut: başka biri araya girdiyse (kalan kişi sayısı değiştiyse) 0 satır değişir, yeniden dene
        result = await db.execute(
            update(RedPacket)
            .where(RedPacket.id == packet.id, RedPacket.remaining_count == packet.remaining_count,
                   RedPacket.remaining_coins >= share)
            .values(remaining_coins=RedPacket.remaining_coins - share, remaining_count=RedPacket.remaining_count - 1)
            .execution_options(synchronize_session=False)
        )
        if result.rowcount == 1:
            break
        await db.rollback()
    else:
        raise ConflictError("Çok kalabalık, tekrar dene.", code="packet_busy")
    try:
        db.add(RedPacketClaim(packet_id=packet.id, user_id=user_id, coins=share))
        balance = await wallet_service.change_balance(
            db, user_id=user_id, currency="coin", delta=share, type="red_packet_claim",
            label="Kırmızı zarftan kaptın", room_id=room_id, counterparty_id=packet.sender_id,
            idempotency_key=f"rp:{packet.id}",
        )
        await db.commit()
    except IntegrityError:
        await db.rollback()   # aynı kişi iki cihazdan aynı anda bastı: ikincisi geri alınır
        raise ConflictError("Bu zarftan zaten kaptın.", code="already_claimed") from None
    await db.refresh(packet)
    audit("red_packet_claimed", room_id=room_id, packet_id=packet.id, coins=share)
    claimer = await user_service.present_user(db, await user_service.get_user(db, user_id), viewer_id=None)
    await room_hub.publish(room_id, events.ROOM_RED_PACKET_CLAIMED, {
        "packet_id": packet.id, "user": claimer.model_dump(mode="json"), "coins": share,
        "remaining_count": packet.remaining_count,
    })
    return RedPacketClaimResult(packet_id=packet.id, coins=share, coin_balance=balance, remaining_count=packet.remaining_count)


async def refund_expired(db: AsyncSession) -> int:
    """Süresi dolan zarfların kalan coinini gönderene geri verir (bir kez). Dönüş: iade edilen zarf sayısı."""
    rows = list(await db.scalars(select(RedPacket).where(
        RedPacket.expires_at <= utcnow(), RedPacket.refunded_at.is_(None))))
    refunded = 0
    for packet in rows:
        marked = await db.execute(
            update(RedPacket).where(RedPacket.id == packet.id, RedPacket.refunded_at.is_(None))
            .values(refunded_at=utcnow()).execution_options(synchronize_session=False))
        if marked.rowcount != 1:
            await db.rollback()
            continue
        await db.refresh(packet)
        if packet.remaining_coins > 0:
            await wallet_service.change_balance(
                db, user_id=packet.sender_id, currency="coin", delta=packet.remaining_coins, type="red_packet_refund",
                label="Kırmızı zarf: kapılmayan coin iadesi", room_id=packet.room_id,
                idempotency_key=f"rp-refund:{packet.id}",
            )
        await db.commit()
        audit("red_packet_refunded", packet_id=packet.id, coins=packet.remaining_coins)
        refunded += 1
    return refunded

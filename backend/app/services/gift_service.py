"""
Hediyeler: katalog, hediye gönderme (şanslı hediye dahil).
"""
import secrets

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import AppError, NotFoundError
from app.models import Gift, Room, Transaction, User
from app.realtime import events
from app.realtime.hub import room_hub
from app.schemas.economy import GiftOut, GiftSendRequest, GiftSendResult
from app.services import (
    activity_service, engagement_service, level_service, notification_service, revenue_service, treasure_service,
    user_service, wallet_service,
)

# ŞANSLI HEDİYE ÇARPAN TABLOSU: (çarpan, 1000 çekilişte kaç kez çıkar)
# Her şanslı hediye adedi için ayrı çekiliş yapılır; çıkan çarpan × hediye fiyatı kadar coin
# gönderene geri döner. Beklenen geri dönüş: (150·1 + 50·2 + 25·5 + 10·10 + 4·50 + 1·100) / 1000
# = %77,5. Kalan %22,5'in %10'u alıcıya (bkz. lucky_gift_receiver_share_percent), gerisi
# uygulamanın payı. Tabloyu değiştirirken bu hesabı güncelle: geri dönüş %100'ü geçerse
# kullanıcılar hediye göndererek bedava coin üretir.
LUCKY_TABLE = ((0, 760), (1, 150), (2, 50), (5, 25), (10, 10), (50, 4), (100, 1))
LUCKY_TABLE_TOTAL = sum(weight for _, weight in LUCKY_TABLE)


def _draw_multiplier() -> int:
    ticket = secrets.randbelow(LUCKY_TABLE_TOTAL)
    for multiplier, weight in LUCKY_TABLE:
        if ticket < weight:
            return multiplier
        ticket -= weight
    return 0


def draw_lucky_win(price: int, quantity: int) -> tuple[int, int]:
    """Şanslı hediye çekilişi. Dönüş: (gönderene geri dönen toplam coin, çıkan en büyük çarpan)."""
    multipliers = [_draw_multiplier() for _ in range(quantity)]
    return sum(multipliers) * price, max(multipliers)


async def list_gifts(db: AsyncSession) -> list[GiftOut]:
    gifts = await db.scalars(select(Gift).where(Gift.is_active).order_by(Gift.price))
    return [GiftOut.model_validate(gift) for gift in gifts]


async def _build_result(
    db: AsyncSession, sender_id: int, gift: Gift, receiver: User, quantity: int, coin_balance: int,
) -> GiftSendResult:
    return GiftSendResult(
        coin_balance=coin_balance,
        gift=GiftOut.model_validate(gift),
        receiver=await user_service.present_user(db, receiver, viewer_id=sender_id),
        quantity=quantity,
    )


async def _replay(db: AsyncSession, sender_id: int, previous: Transaction) -> GiftSendResult:
    """
    Aynı idempotency anahtarı tekrar geldi: işlemi yeniden yapma, ilk sonucu dön.
    Şanslı hediyenin kazancı tekrar gösterilmez (lucky_win 0); bakiye yine de doğrudur.
    """
    gift = await db.get(Gift, previous.gift_id)
    receiver = await db.get(User, previous.counterparty_id)
    balance = await wallet_service.get_coin_balance(db, sender_id)
    return await _build_result(db, sender_id, gift, receiver, previous.quantity, balance)


async def send_gift(
    db: AsyncSession, sender_id: int, data: GiftSendRequest, idempotency_key: str | None,
) -> GiftSendResult:
    """
    Hediye gönderir: gönderenden coin düşer, alana elmas eklenir, odaya animasyon yayınlanır.

    Fiyatı ve toplam tutarı HER ZAMAN sunucu hesaplar. İstemci yalnızca "şu hediyeden
    şu kadar" der; istemciden gelen bir fiyata asla güvenilmez.
    """
    previous = await wallet_service.find_by_idempotency_key(db, sender_id, idempotency_key)
    if previous:
        return await _replay(db, sender_id, previous)

    if data.receiver_id == sender_id:
        raise AppError("Kendine hediye gönderemezsin.", code="cannot_gift_self")

    gift = await db.get(Gift, data.gift_id)
    if gift is None or not gift.is_active:
        raise NotFoundError("Hediye bulunamadı.")
    receiver = await user_service.get_user(db, data.receiver_id)
    await user_service.require_not_blocked(db, sender_id, receiver.id)
    if data.room_id is not None and await db.get(Room, data.room_id) is None:
        raise NotFoundError("Oda bulunamadı.")

    total_coins = gift.price * data.quantity
    # Alıcının kazancı ve (ajans yayıncısıysa) ajansın payı: bağımsız %50, ajans yayıncısı %60 + ajans
    # komisyonu. Oranların tek yeri revenue_service.
    source = "lucky_gift" if gift.is_lucky else "gift"
    split = await revenue_service.split_income(db, receiver.id, total_coins, source)
    receiver_diamonds = split.host_diamonds
    # Şanslı hediyede sonucu SUNUCU çeker; istemci sonucu etkileyemez.
    lucky_win, lucky_multiplier = draw_lucky_win(gift.price, data.quantity) if gift.is_lucky else (0, 0)

    async def debit_sender() -> int:
        return await wallet_service.change_balance(
            db, user_id=sender_id, currency="coin", delta=-total_coins, type="gift_sent",
            label=f"Hediye: {gift.name} x{data.quantity} → {receiver.display_name}",
            counterparty_id=receiver.id, gift_id=gift.id, room_id=data.room_id,
            quantity=data.quantity, idempotency_key=idempotency_key,
        )

    async def credit_receiver() -> None:
        if receiver_diamonds > 0:
            await wallet_service.change_balance(
                db, user_id=receiver.id, currency="diamond", delta=receiver_diamonds, type="gift_received",
                label=f"Hediye alındı: {gift.name} x{data.quantity}",
                counterparty_id=sender_id, gift_id=gift.id, room_id=data.room_id, quantity=data.quantity,
            )

    try:
        # KİLİT SIRASI: İki satırı (gönderen, alan) her zaman küçük id'den büyüğe doğru
        # güncelliyoruz. Neden? Ali ile Veli aynı anda birbirine hediye gönderirse ve
        # her işlem "önce kendi satırım" deseydi; biri Ali'yi kilitleyip Veli'yi,
        # diğeri Veli'yi kilitleyip Ali'yi beklerdi → sonsuz bekleme (deadlock).
        # Herkes aynı sırayı izleyince bu olamaz.
        if sender_id < receiver.id:
            coin_balance = await debit_sender()
            await credit_receiver()
        else:
            await credit_receiver()
            coin_balance = await debit_sender()
        if lucky_win:
            # Gönderenin satırı yukarıda zaten kilitlendi; yeniden güncellemek kilit sırasını bozmaz.
            coin_balance = await wallet_service.change_balance(
                db, user_id=sender_id, currency="coin", delta=lucky_win, type="lucky_win",
                label=f"Şanslı hediye: {gift.name} x{lucky_multiplier}", gift_id=gift.id, room_id=data.room_id,
            )
        # Ajansın payı hediyeyle aynı transaction'da kayda geçer (ay sonu panelden ödenir).
        revenue_service.record_agency_share(db, split, receiver.id, total_coins, source)
        # Günlük görev sayacı ("3 kez hediye gönder") hediyeyle birlikte kalıcı olur.
        await engagement_service.record(db, sender_id, engagement_service.METRIC_GIFT_SENT)
        # Harcanan her coin 1 deneyim puanı: seviye hediyeyle aynı transaction'da artar.
        level_up = await level_service.add_experience(db, sender_id, total_coins)
        # İki adım da başarılı → ikisini birlikte kalıcı yap.
        await db.commit()
    except IntegrityError:
        # Aynı anahtarla eşzamanlı ikinci istek: bizimkini geri al, ilk sonucu dön.
        await db.rollback()
        previous = await wallet_service.find_by_idempotency_key(db, sender_id, idempotency_key)
        if previous is None:
            raise
        return await _replay(db, sender_id, previous)
    except Exception:
        # Yetersiz bakiye dahil herhangi bir hata: yarım kalan her şeyi geri al.
        await db.rollback()
        raise

    result = await _build_result(db, sender_id, gift, receiver, data.quantity, coin_balance)
    result.lucky_win, result.lucky_multiplier = lucky_win, lucky_multiplier

    sender = await user_service.get_user(db, sender_id)
    await notification_service.notify(
        db, receiver.id, "gift_received",
        f"{sender.display_name} sana {gift.emoji} {gift.name} x{data.quantity} gönderdi (+{receiver_diamonds} elmas).",
        actor_id=sender_id, data={"room_id": data.room_id} if data.room_id else {},
    )
    if level_up:
        await notification_service.notify(db, sender_id, "level_up", f"Tebrikler! Lv.{level_up[1]} oldun 🎉")

    # Para işi bitti; şimdi odadakilere animasyonu göster. Yayını commit'ten SONRA
    # yapıyoruz ki gerçekleşmemiş bir hediyenin animasyonu hiç görünmesin.
    if data.room_id is not None:
        people = await user_service.load_users_out(db, {sender_id, receiver.id}, viewer_id=None)
        await room_hub.publish(data.room_id, events.GIFT_SENT, {
            "sender": people[sender_id].model_dump(mode="json"),
            "receiver": people[receiver.id].model_dump(mode="json"),
            "gift": result.gift.model_dump(),
            "quantity": data.quantity,
            "lucky_win": lucky_win,
            "lucky_multiplier": lucky_multiplier,
        })
        await treasure_service.add_gift_coins(data.room_id, total_coins)
        await activity_service.add_gift(data.room_id, receiver.id, people[sender_id].model_dump(mode="json"), total_coins)
    return result


async def gift_wall(db: AsyncSession, user_id: int) -> list[dict]:
    """
    Profildeki hediye duvarı: kişinin bugüne kadar aldığı hediyeler, tür başına adet (çoktan aza).
    Defterden hesaplanır (ayrı sayaç yok).
    """
    count = func.sum(func.coalesce(Transaction.quantity, 1))
    rows = await db.execute(
        select(Gift.id, Gift.name, Gift.emoji, Gift.price, count.label("count"))
        .join(Transaction, Transaction.gift_id == Gift.id)
        .where(Transaction.user_id == user_id, Transaction.type == "gift_received")
        .group_by(Gift.id, Gift.name, Gift.emoji, Gift.price).order_by(count.desc(), Gift.price.desc())
    )
    return [{"id": r.id, "name": r.name, "emoji": r.emoji, "price": r.price, "count": int(r.count)} for r in rows]

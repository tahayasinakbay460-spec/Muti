"""
Özel mesajlar (iki kişi arası sohbet).

Mesaj REST ile gönderilir (POST). Kaydedildikten sonra karşı tarafa kişiye özel
WebSocket'ten (/ws/me) `message:new` olayı itilir; böylece sohbet açıksa mesaj anında
görünür, değilse bildirim çıkar. Uygulama kapalıyken bildirim (push notification)
mobil aşamanın işi.

Onaylı yayıncıya yazmak ücretlidir: kurallar paid_message_service.py'de, kesinti mesajla aynı transaction'da.
"""
from datetime import datetime

from sqlalchemy import case, func, or_, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import SessionLocal, utcnow
from app.core.errors import AppError, NotFoundError
from app.core.logs import audit
from app.core.timefmt import as_utc, clock_label
from app.models import Call, Conversation, Gift, Message, RoomMessage, User
from app.realtime import events
from app.realtime.hub import user_hub
from app.schemas.economy import GiftOut, GiftSendRequest
from app.schemas.message import (
    ConversationDetail, ConversationGiftRequest, ConversationGiftResult, ConversationSummary, MessageOut,
    MessageSendResult,
)
from app.services import engagement_service, gift_service, media_service, paid_message_service, user_service, wallet_service
from app.services.media_storage import media_storage

# Sesli mesajda kabul edilen ses biçimleri → dosya uzantısı. Tarayıcılar MediaRecorder ile
# çoğunlukla webm (Chrome, Firefox) ya da mp4 (Safari) üretir.
VOICE_CONTENT_TYPES = {"audio/webm": "webm", "audio/ogg": "ogg", "audio/mp4": "m4a"}
EXTENSION_MEDIA_TYPES = {
    **{ext: content_type for content_type, ext in VOICE_CONTENT_TYPES.items()},
    "jpg": "image/jpeg", "png": "image/png", "webp": "image/webp",
}


# ── Küçük yardımcılar ─────────────────────────────────────────────────────────

def _other_user_id(conversation: Conversation, me: int) -> int:
    """Sohbetteki karşı tarafın id'si."""
    return conversation.user_high_id if conversation.user_low_id == me else conversation.user_low_id


def _my_unread(conversation: Conversation, me: int) -> int:
    return conversation.unread_low if conversation.user_low_id == me else conversation.unread_high


def _side(conversation: Conversation, me: int) -> str:
    """Ben bu sohbette hangi taraftayım? Kişiye özel kolonların adı bununla başlar (low_... / high_...)."""
    return "low" if conversation.user_low_id == me else "high"


def _visible_to(conversation: Conversation, me: int) -> list:
    """Bu sohbette benim görebildiğim mesajların SQL şartları: geri alınmamış, benden silinmemiş."""
    side = _side(conversation, me)
    return [
        Message.conversation_id == conversation.id, Message.deleted_at.is_(None),
        getattr(Message, f"hidden_{side}").is_(False),
        Message.id > (getattr(conversation, f"{side}_cleared_id") or 0),
    ]


def _message_out(sender_id: int, text: str, created_at: datetime, me: int, message_id: int | None = None) -> MessageOut:
    """Sohbet listesindeki "son mesaj" satırı: yalnızca önizleme yazısı."""
    return MessageOut(
        id=message_id, from_me=sender_id == me, text=text,
        created_at=as_utc(created_at), time=clock_label(created_at),
    )


def _present(message: Message, me: int, gifts: dict[int, Gift], calls: dict[int, Call]) -> MessageOut:
    """Bir mesaj satırını, bakan kişinin (`me`) gözünden JSON'a hazırlar."""
    out = _message_out(message.sender_id, message.text, message.created_at, me, message.id)
    out.kind = message.kind
    out.duration_seconds = message.duration_seconds
    if message.kind in ("voice", "image"):
        out.media_url = f"/conversations/{message.conversation_id}/messages/{message.id}/media"
    elif message.kind == "gift":
        gift = gifts.get(message.gift_id)
        out.gift = GiftOut.model_validate(gift) if gift else None
        out.quantity = message.quantity
    elif message.kind == "call":
        call = calls.get(message.call_id)
        if call is not None:
            out.call_kind = call.kind
            out.call_status = call.status if call.status in ("ended", "missed", "declined") else "ended"
    return out


async def _present_many(db: AsyncSession, messages: list[Message], me: int) -> list[MessageOut]:
    """Mesaj listesi: hediye ve arama bilgileri, kaç mesaj olursa olsun ikişer sorguyla gelir."""
    gift_ids = {m.gift_id for m in messages if m.gift_id}
    call_ids = {m.call_id for m in messages if m.call_id}
    gifts = {g.id: g for g in await db.scalars(select(Gift).where(Gift.id.in_(gift_ids)))} if gift_ids else {}
    calls = {c.id: c for c in await db.scalars(select(Call).where(Call.id.in_(call_ids)))} if call_ids else {}
    return [_present(m, me, gifts, calls) for m in messages]


async def _get_conversation(db: AsyncSession, me: int, conversation_id: int) -> Conversation:
    conversation = await db.get(Conversation, conversation_id)
    # Sohbet var ama ben üyesi değilsem de "bulunamadı" diyoruz. "Yetkin yok" deseydik
    # başkasına ait bir sohbetin var olduğunu ele vermiş olurduk.
    if conversation is None or me not in (conversation.user_low_id, conversation.user_high_id):
        raise NotFoundError("Sohbet bulunamadı.")
    return conversation


async def _mark_read(db: AsyncSession, conversation: Conversation, me: int) -> None:
    """
    Okunmamış sayacımı sıfırlar ve "şu mesaja kadar okudum" bilgisini yazar; karşı taraf "Görüldü"yü anında görür.
    Neden yalnızca saat değil de mesaj id'si? Ben sohbeti açarken yolda olan bir mesaj, henüz görmediğim halde
    saate bakılırsa "görüldü" sayılabilirdi.
    """
    side = "low" if conversation.user_low_id == me else "high"
    read_id, read_at = f"{side}_read_message_id", f"{side}_read_at"
    last_id = await db.scalar(select(func.max(Message.id)).where(
        Message.conversation_id == conversation.id, Message.sender_id != me))
    now = utcnow()
    await db.execute(update(Conversation).where(Conversation.id == conversation.id).values({f"unread_{side}": 0}))
    is_new = False
    if last_id is not None:
        # Yalnızca yeni bir şey okunduysa: sohbeti ikinci kez açmak "Görüldü 14:05" saatini değiştirmesin.
        result = await db.execute(
            update(Conversation)
            .where(Conversation.id == conversation.id, func.coalesce(getattr(Conversation, read_id), 0) < last_id)
            .values({read_id: last_id, read_at: now})
        )
        is_new = result.rowcount == 1
    await db.commit()
    if is_new:
        await user_hub.publish(_other_user_id(conversation, me), events.MESSAGE_READ, {
            "conversation_id": conversation.id, "message_id": last_id, "read_at": now.isoformat(),
        })


# ── İşlemler ──────────────────────────────────────────────────────────────────

async def list_conversations(db: AsyncSession, me: int, limit: int = 50) -> list[ConversationSummary]:
    """Benim sohbetlerim, en son yazışılan en üstte."""
    i_am_low = Conversation.user_low_id == me
    pinned_at = case((i_am_low, Conversation.low_pinned_at), else_=Conversation.high_pinned_at)
    cleared_id = case((i_am_low, Conversation.low_cleared_id), else_=Conversation.high_cleared_id)
    # Listede görünecek son mesaj kişiye göre değişebilir (benden silinen, geri alınan). Sohbet başına
    # indeksten tek satır okunur (ix_messages_conversation_id_id), bütün mesajlar taranmaz.
    last_id = (
        select(Message.id).where(
            Message.conversation_id == Conversation.id, Message.deleted_at.is_(None),
            Message.id > func.coalesce(cleared_id, 0),
            case((i_am_low, Message.hidden_low), else_=Message.hidden_high).is_(False),
        ).order_by(Message.id.desc()).limit(1).correlate(Conversation).scalar_subquery()
    )
    rows = (await db.execute(
        select(Conversation, last_id)
        .where(
            or_(i_am_low, Conversation.user_high_id == me),
            # Sildiğim sohbet, yeni mesaj gelene kadar listemde çıkmaz.
            or_(cleared_id.is_(None), last_id.is_not(None)),
        )
        # Sabitler en üstte; hiç mesajı olmayan yeni sohbetler oluşturulma zamanına göre.
        .order_by(case((pinned_at.is_(None), 1), else_=0), pinned_at.desc(),
                  func.coalesce(Conversation.last_message_at, Conversation.created_at).desc())
        .limit(limit)
    )).all()
    conversations = [row[0] for row in rows]
    last_ids = {row[0].id: row[1] for row in rows}
    last_messages = {m.id: m for m in await db.scalars(
        select(Message).where(Message.id.in_([i for i in last_ids.values() if i])))}
    users = await user_service.load_users_out(db, {_other_user_id(c, me) for c in conversations}, me)
    my_user = await user_service.get_user(db, me)

    def next_price(c: Conversation) -> int:
        price, free_left = paid_message_service.terms(c, my_user, users[_other_user_id(c, me)].is_host)
        return 0 if free_left else price

    def seen(c: Conversation, last: Message | None) -> bool:
        if last is None or last.sender_id != me:
            return False
        other = _other_user_id(c, me)
        side = _side(c, other)
        # Okuma kaydı eklenmeden önceki sohbetlerde id yoktur; orada okunmamış sayacına bakılır.
        return (getattr(c, f"{side}_read_message_id") or 0) >= last.id or (
            getattr(c, f"{side}_read_message_id") is None and getattr(c, f"{side}_cleared_id") is None
            and _my_unread(c, other) == 0)

    return [
        ConversationSummary(
            id=c.id,
            user_id=_other_user_id(c, me),
            user=users[_other_user_id(c, me)],
            unread_count=_my_unread(c, me),
            last_message=(
                _message_out(last.sender_id, last.text, last.created_at, me, last.id) if last else None
            ),
            last_message_seen=seen(c, last),
            is_pinned=getattr(c, f"{_side(c, me)}_pinned_at") is not None,
            message_price=next_price(c),
        )
        for c in conversations if _other_user_id(c, me) in users
        for last in [last_messages.get(last_ids[c.id])]
    ]


async def get_conversation(
    db: AsyncSession, me: int, conversation_id: int, limit: int = 50, before_id: int | None = None,
) -> ConversationDetail:
    """
    Sohbeti açar: son `limit` mesajı döner ve okunmamış sayacımı sıfırlar.
    Daha eski mesajlar için `before_id` (ekrandaki en eski mesajın id'si) gönderilir.
    """
    conversation = await _get_conversation(db, me, conversation_id)

    statement = (
        select(Message).where(*_visible_to(conversation, me)).order_by(Message.id.desc()).limit(limit)
    )
    if before_id is not None:
        statement = statement.where(Message.id < before_id)
    # Veritabanından yeniden eskiye çektik (son mesajları almak için); ekranda
    # eskiden yeniye görünmesi gerektiğinden ters çeviriyoruz.
    messages = list(await db.scalars(statement))[::-1]

    # Sohbeti açtım → benim tarafımdaki okunmamış sayacı sıfırla.
    await _mark_read(db, conversation, me)

    other_id = _other_user_id(conversation, me)
    other_is_low = conversation.user_low_id == other_id
    peer_read_at = conversation.low_read_at if other_is_low else conversation.high_read_at
    other = await user_service.present_user(db, await user_service.get_user(db, other_id), me)
    price, free_left = paid_message_service.terms(conversation, await user_service.get_user(db, me), other.is_host)
    return ConversationDetail(
        id=conversation.id,
        user_id=other_id,
        user=other,
        unread_count=0,
        messages=await _present_many(db, messages, me),
        is_pinned=getattr(conversation, f"{_side(conversation, me)}_pinned_at") is not None,
        pinned_messages=await _pinned(db, conversation, me),
        peer_read_message_id=conversation.low_read_message_id if other_is_low else conversation.high_read_message_id,
        peer_read_at=as_utc(peer_read_at) if peer_read_at else None,
        message_price=price,
        free_messages_left=free_left,
    )


async def open_conversation(db: AsyncSession, me: int, other_id: int) -> int:
    """Bu kişiyle sohbetim varsa onun id'sini döner, yoksa yeni bir sohbet açar."""
    if other_id == me:
        raise AppError("Kendine mesaj gönderemezsin.", code="cannot_message_self")
    await user_service.get_user(db, other_id)
    await user_service.require_not_blocked(db, me, other_id)

    low, high = min(me, other_id), max(me, other_id)
    find = select(Conversation.id).where(Conversation.user_low_id == low, Conversation.user_high_id == high)

    existing_id = await db.scalar(find)
    if existing_id is not None:
        return existing_id

    conversation = Conversation(user_low_id=low, user_high_id=high)
    db.add(conversation)
    try:
        await db.commit()
    except IntegrityError:
        # Karşı taraf tam aynı anda bana sohbet açmış; onunkini kullan.
        await db.rollback()
        return await db.scalar(find)
    return conversation.id


async def _store_message(
    db: AsyncSession, conversation: Conversation, me: int, *, preview: str,
    paid: tuple[User, User] | None = None, **fields,
) -> tuple[Message, paid_message_service.Charge | None]:
    """
    Her türden mesajın ortak yolu: satırı yazar, sohbet satırındaki "son mesaj" kopyasını ve karşı
    tarafın okunmamış sayacını günceller, commit eder, sonra iki tarafa `message:new` yayınlar.
    `preview`: sohbet listesinde görünen kısa yazı (yazılı mesajda metnin kendisi).
    `paid`: (gönderen, yayıncı) verilirse mesaj ücretlidir; kesinti de bu transaction'ın içindedir.
    """
    now = utcnow()
    number = await paid_message_service.count(db, conversation.id) if paid else 0
    message = Message(conversation_id=conversation.id, sender_id=me, created_at=now, **fields)
    db.add(message)
    charge = None
    if paid:
        await db.flush()   # mesajın id'si ücret kaydında kullanılıyor
        charge = await paid_message_service.charge(db, conversation.id, message.id, number, *paid)

    # Sayaç "şu anki değere +1" şeklinde, veritabanında artıyor (aynı anda iki mesajda kayıp olmaz).
    other_unread = Conversation.unread_high if conversation.user_low_id == me else Conversation.unread_low
    await db.execute(
        update(Conversation).where(Conversation.id == conversation.id).values({
            "last_message_text": preview[:1000],
            "last_message_sender_id": me,
            "last_message_at": now,
            other_unread.key: other_unread + 1,
        })
    )
    await db.commit()

    # Anlık bildirim: karşı tarafa ve (başka sekmede/cihazda açık olabilir diye) bana.
    # Her iki taraf `from_me` alanını kendi gözünden görür. Yayın commit'ten SONRA.
    sender = await user_service.present_user(db, await user_service.get_user(db, me), viewer_id=None)
    for receiver_id in (_other_user_id(conversation, me), me):
        presented = (await _present_many(db, [message], receiver_id))[0]
        await user_hub.publish(receiver_id, events.MESSAGE_NEW, {
            "conversation_id": conversation.id,
            "sender": sender.model_dump(mode="json"),
            "message": presented.model_dump(mode="json"),
        })
    if charge and charge.coins:
        audit("paid_message", conversation_id=conversation.id, message_id=message.id, coins=charge.coins)
    return message, charge


async def _find_sent(db: AsyncSession, me: int, conversation_id: int, client_key: str | None) -> MessageSendResult | None:
    """Bu istek daha önce işlendiyse o mesajı döner (ikinci kez yazılmaz, ikinci kez ücret kesilmez)."""
    if client_key is None:
        return None
    message = await db.scalar(select(Message).where(
        Message.conversation_id == conversation_id, Message.sender_id == me, Message.client_key == client_key))
    if message is None:
        return None
    return MessageSendResult(**(await _present_many(db, [message], me))[0].model_dump())


async def _send(
    db: AsyncSession, me: int, conversation: Conversation, client_key: str | None, *, preview: str, **fields,
) -> MessageSendResult:
    """Kişinin yazdığı mesajın (yazı, ses, fotoğraf) ortak yolu: gerekiyorsa ücret, tekrar eden istek kontrolü."""
    conversation_id = conversation.id
    sender = await user_service.get_user(db, me)
    receiver = await user_service.get_user(db, _other_user_id(conversation, me))
    paid = (sender, receiver) if paid_message_service.applies(sender, receiver.is_host) else None
    try:
        message, charge = await _store_message(
            db, conversation, me, preview=preview, paid=paid, client_key=client_key, **fields)
    except IntegrityError:
        # Aynı anahtarla iki istek aynı anda geldi, diğeri önce yazdı: bizimki (ücretiyle) geri alınır.
        await db.rollback()
        sent = await _find_sent(db, me, conversation_id, client_key)
        if sent is None:
            raise
        return sent
    except Exception:
        await db.rollback()   # yetersiz bakiye dahil: mesaj da sayaç da yazılmamış olur
        raise
    result = MessageSendResult(**(await _present_many(db, [message], me))[0].model_dump())
    if charge:
        result.charged_coins, result.coin_balance, result.free_messages_left = (
            charge.coins, charge.coin_balance, charge.free_left)
    return result


async def send_message(
    db: AsyncSession, me: int, conversation_id: int, text: str, client_key: str | None = None,
) -> MessageSendResult:
    conversation = await _get_conversation(db, me, conversation_id)
    await user_service.require_not_blocked(db, me, _other_user_id(conversation, me))
    if sent := await _find_sent(db, me, conversation_id, client_key):
        return sent
    return await _send(db, me, conversation, client_key, preview=text, text=text, kind="text")


# ── Sesli mesaj ───────────────────────────────────────────────────────────────

async def send_voice(
    db: AsyncSession, me: int, conversation_id: int, content_type: str, data: bytes, duration_seconds: int,
    client_key: str | None = None,
) -> MessageSendResult:
    """
    Sesli mesaj: ses dosyası diske, mesaj satırı veritabanına yazılır.
    Sınırlar sunucuda: tür, boyut, süre. (Süreyi istemci söyler, üst sınırı biz koyarız.
    Dosyanın gerçek süresini ölçmek sesi çözümlemeyi gerektirir; boyut sınırı kaba bir güvencedir.)
    """
    conversation = await _get_conversation(db, me, conversation_id)
    await user_service.require_not_blocked(db, me, _other_user_id(conversation, me))
    if sent := await _find_sent(db, me, conversation_id, client_key):
        return sent
    extension = VOICE_CONTENT_TYPES.get(content_type.split(";")[0].strip().lower())
    if extension is None:
        raise AppError("Bu ses biçimi desteklenmiyor.", code="unsupported_audio")
    if not data:
        raise AppError("Ses kaydı boş.", code="empty_audio")
    if len(data) > settings.voice_message_max_bytes:
        raise AppError("Ses kaydı çok büyük.", code="audio_too_large")
    if not 1 <= duration_seconds <= settings.voice_message_max_seconds:
        raise AppError(f"Sesli mesaj en fazla {settings.voice_message_max_seconds} saniye olabilir.", code="audio_too_long")

    key = await media_storage.save("voice", extension, data)
    try:
        return await _send(
            db, me, conversation, client_key, preview="🎤 Sesli mesaj", text="🎤 Sesli mesaj", kind="voice",
            media_path=key, duration_seconds=duration_seconds,
        )
    except Exception:
        # Mesaj yazılamadıysa sahipsiz dosya diskte kalmasın.
        await media_storage.delete(key)
        raise


async def send_image(
    db: AsyncSession, me: int, conversation_id: int, content_type: str, data: bytes, client_key: str | None = None,
) -> MessageSendResult:
    """Sohbette fotoğraf. Doğrulama ve saklama media_service'te (tür, boyut, sihirli bayt, sıklık)."""
    conversation = await _get_conversation(db, me, conversation_id)
    await user_service.require_not_blocked(db, me, _other_user_id(conversation, me))
    if sent := await _find_sent(db, me, conversation_id, client_key):
        return sent
    user = await user_service.get_user(db, me)
    upload = await media_service.store_image(db, user, "chat", content_type, data)
    upload_key = upload.key
    try:
        return await _send(
            db, me, conversation, client_key, preview="📷 Fotoğraf", text="📷 Fotoğraf", kind="image", media_path=upload_key,
        )
    except Exception:
        await media_service.discard(db, upload_key)
        raise


async def voice_file(db: AsyncSession, me: int, conversation_id: int, message_id: int) -> tuple[str, str]:
    """Sesli mesaj ya da sohbet fotoğrafının yolu ve türü. Yalnızca sohbetin iki üyesi alabilir."""
    conversation = await _get_conversation(db, me, conversation_id)
    message = await _get_message(db, conversation, me, message_id)
    if not message.media_path:
        raise NotFoundError("Kayıt bulunamadı.")
    path = media_storage.local_path(message.media_path)
    if not path.is_file():
        raise NotFoundError("Kayıt bulunamadı.")
    return str(path), EXTENSION_MEDIA_TYPES[path.suffix.lstrip(".")]


# ── Sohbette hediye ───────────────────────────────────────────────────────────

async def send_gift(
    db: AsyncSession, me: int, conversation_id: int, data: ConversationGiftRequest, idempotency_key: str | None,
) -> ConversationGiftResult:
    """
    Sohbetteki kişiye hediye: para kuralları odadaki hediyeyle aynıdır (gift_service.send_gift,
    oda yok). Para işi bittikten sonra sohbete hediye mesajı düşer.
    Aynı Idempotency-Key ikinci kez gelirse para da mesaj da tekrarlanmaz.
    """
    conversation = await _get_conversation(db, me, conversation_id)
    other_id = _other_user_id(conversation, me)
    is_replay = await wallet_service.find_by_idempotency_key(db, me, idempotency_key) is not None
    result = await gift_service.send_gift(
        db, me, GiftSendRequest(receiver_id=other_id, gift_id=data.gift_id, quantity=data.quantity), idempotency_key,
    )
    message_out = None
    if not is_replay:
        preview = f"🎁 {result.gift.name} x{result.quantity}"
        message, _ = await _store_message(
            db, conversation, me, preview=preview, text=preview,
            kind="gift", gift_id=result.gift.id, quantity=result.quantity,
        )
        message_out = (await _present_many(db, [message], me))[0]
        audit("conversation_gift_sent", conversation_id=conversation.id, gift_id=result.gift.id, quantity=result.quantity)
    return ConversationGiftResult(
        coin_balance=result.coin_balance, message=message_out,
        lucky_win=result.lucky_win, lucky_multiplier=result.lucky_multiplier,
    )


# ── Arama izi ─────────────────────────────────────────────────────────────────

CALL_LABELS = {"voice": "Sesli arama", "video": "Görüntülü arama"}


async def add_call_message(db: AsyncSession, call: Call) -> None:
    """
    Arama bitince ikisinin sohbetine iz bırakır ("📞 Sesli arama · 3 dk", "Cevapsız arama").
    Mesajın göndereni arayandır. Sohbet yoksa açılır.
    """
    conversation_id = await open_conversation(db, call.caller_id, call.callee_id)
    conversation = await db.get(Conversation, conversation_id)
    label = CALL_LABELS[call.kind]
    if call.status == "ended":
        preview = f"📞 {label} · {max(1, call.billed_minutes)} dk"
    elif call.status == "declined":
        preview = f"📞 {label} reddedildi"
    else:
        preview = f"📞 Cevapsız {label.lower()}"
    seconds = None
    if call.started_at and call.ended_at:
        seconds = int((as_utc(call.ended_at) - as_utc(call.started_at)).total_seconds())
    await _store_message(
        db, conversation, call.caller_id, preview=preview, text=preview, kind="call",
        call_id=call.id, duration_seconds=seconds,
    )


async def mark_read(db: AsyncSession, me: int, conversation_id: int) -> None:
    """Sohbet ekranı açıkken gelen mesajı okundu say (sayaç sıfırlanır)."""
    conversation = await _get_conversation(db, me, conversation_id)
    await _mark_read(db, conversation, me)


# ── Silme ve sabitleme ────────────────────────────────────────────────────────

MAX_PINNED_MESSAGES = 3
MAX_PINNED_CONVERSATIONS = 3
# Geri alınabilen türler. Hediye ve arama para hareketinin izidir; iki taraftan birden silinemez.
UNSENDABLE_KINDS = ("text", "voice", "image")


async def _get_message(db: AsyncSession, conversation: Conversation, me: int, message_id: int) -> Message:
    """Bu sohbette benim görebildiğim mesaj; değilse "bulunamadı"."""
    message = await db.scalar(select(Message).where(Message.id == message_id, *_visible_to(conversation, me)))
    if message is None:
        raise NotFoundError("Mesaj bulunamadı.")
    return message


async def _pinned(db: AsyncSession, conversation: Conversation, me: int) -> list[MessageOut]:
    rows = list(await db.scalars(
        select(Message).where(*_visible_to(conversation, me), Message.pinned_at.is_not(None))
        .order_by(Message.pinned_at.desc(), Message.id.desc())
    ))
    return await _present_many(db, rows, me)


async def _publish_pinned(db: AsyncSession, conversation: Conversation) -> None:
    for user_id in (conversation.user_low_id, conversation.user_high_id):
        pinned = await _pinned(db, conversation, user_id)
        await user_hub.publish(user_id, events.MESSAGE_PINNED, {
            "conversation_id": conversation.id, "pinned": [m.model_dump(mode="json") for m in pinned],
        })


async def delete_message(
    db: AsyncSession, me: int, conversation_id: int, message_id: int, for_everyone: bool,
) -> None:
    """
    Benden sil: yalnızca benim ekranımdan kalkar. Geri al: yalnızca kendi mesajım, iki taraftan da kalkar.
    Geri alınan ücretli mesajın coin'i iade edilmez: mesaj iletilmiş, okunmuş olabilir.
    """
    conversation = await _get_conversation(db, me, conversation_id)
    message = await _get_message(db, conversation, me, message_id)
    if not for_everyone:
        await db.execute(update(Message).where(Message.id == message.id)
                         .values({f"hidden_{_side(conversation, me)}": True}))
        await db.commit()
        await user_hub.publish(me, events.MESSAGE_DELETED, {"conversation_id": conversation_id, "message_id": message_id})
        return

    if message.sender_id != me:
        raise AppError("Yalnızca kendi mesajını geri alabilirsin.", code="not_your_message")
    if message.kind not in UNSENDABLE_KINDS:
        raise AppError("Hediye ve arama kayıtları geri alınamaz.", code="cannot_unsend")
    was_pinned = message.pinned_at is not None
    created_at = message.created_at
    done = await db.execute(update(Message).where(Message.id == message_id, Message.deleted_at.is_(None))
                            .values(deleted_at=utcnow(), pinned_at=None))
    if done.rowcount != 1:      # aynı anda ikinci istek: sayaç iki kez düşmesin
        await db.rollback()
        return

    # Karşı taraf bu mesajı henüz okumadıysa okunmamış sayısı bir azalır.
    side = _side(conversation, _other_user_id(conversation, me))
    unread = getattr(Conversation, f"unread_{side}")
    read_id = func.coalesce(getattr(Conversation, f"{side}_read_message_id"), 0)
    cleared_id = func.coalesce(getattr(Conversation, f"{side}_cleared_id"), 0)
    await db.execute(update(Conversation).where(
        Conversation.id == conversation_id, unread > 0, read_id < message_id, cleared_id < message_id,
    ).values({unread.key: unread - 1}))

    # Sohbetin "son mesaj" kopyası bu mesajsa bir öncekiyle değişir. Tarih şartı: o arada yeni mesaj
    # geldiyse onun kopyasını ezmeyelim.
    previous = await db.scalar(select(Message).where(
        Message.conversation_id == conversation_id, Message.deleted_at.is_(None)).order_by(Message.id.desc()).limit(1))
    await db.execute(update(Conversation).where(
        Conversation.id == conversation_id, Conversation.last_message_at <= created_at,
    ).values(
        last_message_text=previous.text if previous else None,
        last_message_sender_id=previous.sender_id if previous else None,
        last_message_at=previous.created_at if previous else None,
    ))
    await db.commit()
    audit("message_unsent", conversation_id=conversation_id, message_id=message_id)
    for user_id in (conversation.user_low_id, conversation.user_high_id):
        await user_hub.publish(user_id, events.MESSAGE_DELETED,
                               {"conversation_id": conversation_id, "message_id": message_id})
    if was_pinned:
        await _publish_pinned(db, conversation)


async def pin_message(db: AsyncSession, me: int, conversation_id: int, message_id: int, pinned: bool) -> None:
    """Sabitlenen mesajı iki taraf da görür; ikisi de sabitleyebilir ve kaldırabilir."""
    conversation = await _get_conversation(db, me, conversation_id)
    await user_service.require_not_blocked(db, me, _other_user_id(conversation, me))
    message = await _get_message(db, conversation, me, message_id)
    if pinned == (message.pinned_at is not None):
        return
    if pinned:
        count = await db.scalar(select(func.count(Message.id)).where(
            Message.conversation_id == conversation_id, Message.pinned_at.is_not(None)))
        if count >= MAX_PINNED_MESSAGES:
            raise AppError(f"En fazla {MAX_PINNED_MESSAGES} mesaj sabitlenebilir. Önce birini kaldır.", code="too_many_pins")
    message.pinned_at = utcnow() if pinned else None
    await db.commit()
    await _publish_pinned(db, conversation)


async def pin_conversation(db: AsyncSession, me: int, conversation_id: int, pinned: bool) -> None:
    conversation = await _get_conversation(db, me, conversation_id)
    column = f"{_side(conversation, me)}_pinned_at"
    if pinned == (getattr(conversation, column) is not None):
        return
    if pinned:
        count = await db.scalar(select(func.count(Conversation.id)).where(or_(
            (Conversation.user_low_id == me) & Conversation.low_pinned_at.is_not(None),
            (Conversation.user_high_id == me) & Conversation.high_pinned_at.is_not(None),
        )))
        if count >= MAX_PINNED_CONVERSATIONS:
            raise AppError(f"En fazla {MAX_PINNED_CONVERSATIONS} sohbet sabitlenebilir.", code="too_many_pins")
    setattr(conversation, column, utcnow() if pinned else None)
    await db.commit()


async def clear_conversation(db: AsyncSession, me: int, conversation_id: int) -> None:
    """
    Sohbeti yalnızca benim listemden siler. Karşı tarafa "Görüldü" gitmez: okumadan silmiş olabilirim.
    Ücretsiz mesaj hakkı da sıfırlanmaz (sayaç sohbette durur): silip yeniden açarak bedava yazılamaz.
    """
    conversation = await _get_conversation(db, me, conversation_id)
    side = _side(conversation, me)
    last_id = await db.scalar(select(func.max(Message.id)).where(Message.conversation_id == conversation_id))
    await db.execute(update(Conversation).where(Conversation.id == conversation_id).values({
        f"{side}_cleared_id": last_id or 0, f"unread_{side}": 0, f"{side}_pinned_at": None,
    }))
    await db.commit()


async def total_unread(db: AsyncSession, me: int) -> int:
    """Bütün sohbetlerimdeki okunmamış mesaj toplamı (alt çubuktaki "Mesajlar" rozeti)."""
    # Tek sorgu: ben "low" taraftaysam low sayacı, değilsem high sayacı. (Kişi kendisiyle sohbet açamaz.)
    mine = case((Conversation.user_low_id == me, Conversation.unread_low), else_=Conversation.unread_high)
    return await db.scalar(
        select(func.coalesce(func.sum(mine), 0))
        .where(or_(Conversation.user_low_id == me, Conversation.user_high_id == me))
    )


# ── Oda sohbeti kaydı ─────────────────────────────────────────────────────────

async def save_room_message(room_id: int, user_id: int, public_id: str, text: str) -> None:
    """
    Oda sohbetine yazılan mesajı kalıcı olarak kaydeder ve günlük görev sayacını artırır;
    ikisi tek veritabanı işleminde. WebSocket'in açık veritabanı oturumu olmadığı için kendi
    oturumunu açar. DEMO KISAYOLU: her mesaj bir yazım; kalabalık odalarda toplu yazım (kuyruk) gerekir.
    """
    async with SessionLocal() as db:
        db.add(RoomMessage(room_id=room_id, user_id=user_id, public_id=public_id, text=text))
        await engagement_service.record(db, user_id, engagement_service.METRIC_CHAT_MESSAGE)
        await db.commit()


"""
Ücretli mesaj: onaylı yayıncıya yazan öder, yayıncı kazanır.

KURAL
  - Yalnızca alan kişi ONAYLI YAYINCI ise ücret vardır (başvuru + panel onayı, bkz. host_service).
    Normal kullanıcılar birbirine ücretsiz yazar.
  - Her yayıncıya ilk N mesaj ücretsiz, sonra mesaj başı coin (panel: VIP & Mesaj Ayarları).
    Yazı, sesli mesaj ve fotoğraf aynı ücret. Hediye ve arama kendi ücretini öder, burada sayılmaz.
  - Yayıncının kendi yazdıkları (cevaplar dahil) ve personelin yazdıkları ücretsizdir.

KÜSURAT: Fiyat 5 coin ise %50'si 2,5 eder; elmas tamsayıdır. Her mesajda aşağı yuvarlasak yayıncı %50 yerine %40
alır, %10'luk ajans hiç almazdı. Bunun yerine sohbette BUGÜNE KADAR ödenen toplamın payını hesaplayıp
öncekinden farkını veriyoruz: yayıncı sırayla 2, 3, 2, 3 ... alır, toplam tam %50 olur.

Ücret mesajla AYNI transaction'da kesilir: mesaj yazılamadıysa para da gitmez.
"""
from dataclasses import dataclass

from sqlalchemy import update
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Conversation, User
from app.services import revenue_service, settings_service, wallet_service


@dataclass(frozen=True)
class Charge:
    coins: int                  # bu mesaj için kesilen (0 = ücretsiz hak kullanıldı)
    coin_balance: int | None    # gönderenin yeni bakiyesi (kesinti olduysa)
    free_left: int


def applies(sender: User, receiver_is_host: bool) -> bool:
    return receiver_is_host and not sender.is_host and sender.staff_role is None and settings_service.messages().price > 0


def terms(conversation: Conversation, sender: User, receiver_is_host: bool) -> tuple[int, int]:
    """Ekranda gösterilecek (mesaj başı coin, kalan ücretsiz mesaj). Ücret yoksa (0, 0)."""
    if not applies(sender, receiver_is_host):
        return 0, 0
    config = settings_service.messages()
    return config.price, max(0, config.free_messages - conversation.host_message_count)


async def count(db: AsyncSession, conversation_id: int) -> int:
    """
    Bu mesajı sayar, yeni sayıyı döner. Sohbet satırını da kilitler: aynı anda gönderilen iki mesaj
    sırayla işlenir, ikisi birden "son ücretsiz hak" sayılamaz.
    """
    return (await db.execute(
        update(Conversation).where(Conversation.id == conversation_id)
        .values(host_message_count=Conversation.host_message_count + 1)
        .returning(Conversation.host_message_count).execution_options(synchronize_session=False)
    )).scalar_one()


async def charge(db: AsyncSession, conversation_id: int, message_id: int, number: int, sender: User, host: User) -> Charge:
    """`number`. mesajın ücretini keser, yayıncının payını yazar. commit YAPMAZ (mesajla birlikte edilir)."""
    config = settings_service.messages()
    if number <= config.free_messages:
        return Charge(coins=0, coin_balance=None, free_left=config.free_messages - number)
    price = config.price
    paid = (await db.execute(
        update(Conversation).where(Conversation.id == conversation_id)
        .values(host_message_coins=Conversation.host_message_coins + price)
        .returning(Conversation.host_message_coins).execution_options(synchronize_session=False)
    )).scalar_one()
    split = revenue_service.difference(
        await revenue_service.split_income(db, host.id, paid, "message"),
        await revenue_service.split_income(db, host.id, paid - price, "message"),
    )

    async def debit() -> int:
        return await wallet_service.change_balance(
            db, user_id=sender.id, currency="coin", delta=-price, type="message_charge",
            label=f"Mesaj → {host.display_name}", counterparty_id=host.id, quantity=1,
            idempotency_key=f"msg:{message_id}",
        )

    async def credit() -> None:
        if split.host_diamonds > 0:
            await wallet_service.change_balance(
                db, user_id=host.id, currency="diamond", delta=split.host_diamonds, type="message_income",
                label=f"Mesaj geliri · {sender.display_name}", counterparty_id=sender.id, quantity=1,
            )

    # KİLİT SIRASI hediyedeki gibi: küçük id önce (iki işlem birbirini beklerken kilitlenmesin).
    if sender.id < host.id:
        balance = await debit()
        await credit()
    else:
        await credit()
        balance = await debit()
    revenue_service.record_agency_share(db, split, host.id, price, "message")
    return Charge(coins=price, coin_balance=balance, free_left=0)

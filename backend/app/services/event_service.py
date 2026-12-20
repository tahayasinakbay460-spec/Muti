"""
Süreli etkinlikler (kampanyalar).

TÜRLER (Event.metric):
  gifts_sent     → en çok hediye GÖNDEREN kişiler (coin değeri)
  gifts_received → en çok hediye ALAN kişiler / yayıncılar (elmas değeri)
  gift_count     → belirli bir hediyeden en çok gönderenler (adet; ör. "Gül etkinliği")
  room_gifts     → en çok hediye toplanan odalar (ödül oda sahibine)

ÖDÜLLER:
  - `prizes`: sıra aralığı başına coin ve/veya mağaza eşyası (çerçeve, giriş efekti... kaç günlük).
    Eski etkinliklerde yalnızca `rewards` (sıraya göre coin listesi) vardır; ikisi de okunur.
  - `goal` + `goal_prize`: herkese açık hedef. Puanı hedefe ulaşan HERKES ödül alır (yalnızca kişi türleri).

DAĞITIM: Etkinlik bitince bir kez. Sunucudaki dakikalık iş (`jobs.py`) bitenleri dağıtır; ayrıca biri
listeye bakınca da denenir. "Henüz dağıtılmadıysa dağıtıldı olarak işaretle" adımı tek komut olduğu için
aynı anda gelen iki istekten yalnızca biri dağıtır; para hareketlerinde de idempotency anahtarı var.

Etkinlikleri yönetim panelinden personel açar (`admin_events_*`, yetki `events.manage`).
"""
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import utcnow
from app.core.errors import AppError, NotFoundError
from app.core.logs import audit
from app.core.timefmt import as_utc
from app.models import EVENT_USER_METRICS, Event, Gift, StoreItem
from app.schemas.engagement import AdminEventOut, EventDetail, EventOut, EventPrizeOut, EventWrite
from app.services import leaderboard_service, notification_service, staff_service, store_service, wallet_service

MAX_PRIZE_RANK = 100


def _status(event: Event) -> str:
    now = utcnow()
    if as_utc(event.starts_at) > now:
        return "upcoming"
    return "active" if as_utc(event.ends_at) > now else "ended"


def _tiers(event: Event) -> list[dict]:
    """Ödül tablosu; eski etkinliklerde `rewards` listesinden üretilir (1., 2., 3. ... sıraya coin)."""
    if event.prizes:
        return list(event.prizes)
    return [{"rank_from": i, "rank_to": i, "coins": coins} for i, coins in enumerate(event.rewards or [], 1)]


async def _items(db: AsyncSession, events: list[Event]) -> dict[int, StoreItem]:
    ids = {t.get("item_id") for e in events for t in _tiers(e)} | {(e.goal_prize or {}).get("item_id") for e in events}
    ids.discard(None)
    if not ids:
        return {}
    return {item.id: item for item in await db.scalars(select(StoreItem).where(StoreItem.id.in_(ids)))}


def _prize_out(prize: dict, items: dict[int, StoreItem]) -> EventPrizeOut:
    item = items.get(prize.get("item_id"))
    return EventPrizeOut(
        rank_from=prize.get("rank_from"), rank_to=prize.get("rank_to"), coins=prize.get("coins", 0),
        item={"id": item.id, "name": item.name, "emoji": item.emoji, "kind": item.kind, "style": item.style,
              "days": prize.get("item_days", 7)} if item else None,
    )


async def _out(db: AsyncSession, event: Event, items: dict[int, StoreItem] | None = None, cls=EventOut, **extra):
    items = items if items is not None else await _items(db, [event])
    gift = await db.get(Gift, event.gift_id) if event.gift_id else None
    return cls(
        id=event.id, title=event.title, description=event.description, emoji=event.emoji, metric=event.metric,
        gift={"id": gift.id, "name": gift.name, "emoji": gift.emoji} if gift else None,
        starts_at=as_utc(event.starts_at), ends_at=as_utc(event.ends_at), rewards=list(event.rewards or []),
        prizes=[_prize_out(t, items) for t in _tiers(event)],
        goal=event.goal, goal_prize=_prize_out(event.goal_prize, items) if event.goal_prize else None,
        status=_status(event), **extra,
    )


# ── Sıralama ──────────────────────────────────────────────────────────────────

async def _ranking(db: AsyncSession, event: Event, limit: int | None) -> list[tuple[int, int]]:
    """[(ödülü alacak kullanıcı id, puan)] sıraya göre. Oda/ailede ödül sahibine/reisine gider."""
    since, until = as_utc(event.starts_at), as_utc(event.ends_at)
    if event.metric in EVENT_USER_METRICS:
        return await leaderboard_service.user_scores(db, event.metric, since, until, limit=limit, gift_id=event.gift_id)
    rows = await leaderboard_service.room_scores(db, since, until, limit=limit)   # room_gifts
    return [(row.host_id, row.score) for row in rows]


async def _give(db: AsyncSession, user_id: int, prize: dict, items: dict[int, StoreItem], label: str, key: str) -> None:
    if prize.get("coins"):
        await wallet_service.change_balance(
            db, user_id=user_id, currency="coin", delta=prize["coins"], type="event_reward", label=label,
            idempotency_key=key,   # aynı etkinlikten aynı ödül aynı kişiye ikinci kez yazılamaz
        )
    item = items.get(prize.get("item_id"))
    if item is not None:
        await store_service.grant_item(db, user_id, item, days=prize.get("item_days", 7), equip=False)


async def finalize(db: AsyncSession, event: Event) -> None:
    """Bitmiş etkinliğin ödüllerini bir kez dağıtır."""
    if _status(event) != "ended" or event.finalized_at is not None:
        return
    claimed = await db.execute(
        update(Event).where(Event.id == event.id, Event.finalized_at.is_(None)).values(finalized_at=utcnow())
        .execution_options(synchronize_session=False)
    )
    if claimed.rowcount != 1:
        # Başka bir istek bizden önce dağıttı. rollback değil commit: rollback oturumdaki bütün etkinlikleri
        # "bayat" sayar, listeyi çizen kod alanlarını okurken hata verirdi (değişen satır zaten yok).
        await db.commit()
        return
    tiers = _tiers(event)
    items = await _items(db, [event])
    deepest = max((t["rank_to"] for t in tiers), default=0)
    ranking = await _ranking(db, event, limit=deepest or None) if deepest else []
    paid: list[tuple[int, int, dict]] = []   # (kullanıcı, sıra, ödül)
    for tier in tiers:
        for rank in range(tier["rank_from"], tier["rank_to"] + 1):
            if rank <= len(ranking):
                paid.append((ranking[rank - 1][0], rank, tier))
    for user_id, rank, tier in paid:
        # Eski etkinliklerin anahtarı (event:<id>) aynen: daha önce yazılmış ödül iki kez yazılmasın
        key = f"event:{event.id}" if not event.prizes else f"event:{event.id}:r{rank}"
        await _give(db, user_id, tier, items, f"{event.title}: {rank}. sıra ödülü", key)
    goal_winners: list[int] = []
    if event.goal and event.goal_prize and event.metric in EVENT_USER_METRICS:
        everyone = await leaderboard_service.user_scores(
            db, event.metric, as_utc(event.starts_at), as_utc(event.ends_at), limit=None, gift_id=event.gift_id)
        goal_winners = [uid for uid, score in everyone if score >= event.goal]
        for user_id in goal_winners:
            await _give(db, user_id, event.goal_prize, items, f"{event.title}: hedef ödülü", f"event:{event.id}:goal")
    await db.commit()
    await db.refresh(event)
    audit("event_finalized", event_id=event.id, winners=[uid for uid, _rank, _t in paid], goal_winners=len(goal_winners))
    for user_id, rank, tier in paid:
        await notification_service.notify(
            db, user_id, "event_reward", f"🏆 {event.title} etkinliğinde {rank}. oldun! Ödülün hesabına eklendi.",
        )
    for user_id in goal_winners:
        await notification_service.notify(db, user_id, "event_reward", f"🎯 {event.title} hedefini tamamladın, ödülün eklendi!")


async def finalize_due(db: AsyncSession) -> int:
    """Bitmiş ama ödülü dağıtılmamış etkinlikleri dağıtır (sunucudaki dakikalık iş). Dönüş: dağıtılan sayısı."""
    due = list(await db.scalars(select(Event).where(Event.finalized_at.is_(None), Event.ends_at <= utcnow())))
    for event in due:
        await finalize(db, event)
    return len(due)


# ── Uygulama ──────────────────────────────────────────────────────────────────

async def list_events(db: AsyncSession) -> list[EventOut]:
    """Süren ve yaklaşan etkinlikler önce, bitenlerden son 5'i sonra."""
    events = list(await db.scalars(select(Event).order_by(Event.ends_at.desc())))
    for event in events:
        await finalize(db, event)
    items = await _items(db, events)
    order = {"active": 0, "upcoming": 1, "ended": 2}
    outs = sorted([await _out(db, event, items) for event in events], key=lambda e: (order[e.status], e.ends_at))
    ended = [e for e in outs if e.status == "ended"][:5]
    return [e for e in outs if e.status != "ended"] + ended


async def get_event(db: AsyncSession, viewer_id: int, event_id: int) -> EventDetail:
    event = await db.get(Event, event_id)
    if event is None:
        raise NotFoundError("Etkinlik bulunamadı.")
    await finalize(db, event)
    since, until = as_utc(event.starts_at), as_utc(event.ends_at)
    me = None
    if event.metric in EVENT_USER_METRICS:
        entries, me = await leaderboard_service.user_entries(db, viewer_id, event.metric, since, until, gift_id=event.gift_id)
    else:   # room_gifts
        entries = leaderboard_service.room_entries(await leaderboard_service.room_scores(db, since, until))
    return await _out(db, event, cls=EventDetail, entries=entries, me=me)


# ── Yönetim paneli ────────────────────────────────────────────────────────────

async def _validate(db: AsyncSession, data: EventWrite) -> None:
    if as_utc(data.ends_at) <= as_utc(data.starts_at):
        raise AppError("Bitiş, başlangıçtan sonra olmalı.", code="invalid_event_dates")
    if data.metric == "gift_count":
        if data.gift_id is None or await db.get(Gift, data.gift_id) is None:
            raise AppError("Bu tür için sayılacak hediyeyi seç.", code="event_gift_required")
    if not data.prizes and not data.goal_prize:
        raise AppError("En az bir ödül ekle.", code="event_prize_required")
    taken: set[int] = set()
    for tier in data.prizes:
        if tier.rank_to < tier.rank_from:
            raise AppError("Sıra aralığı hatalı.", code="invalid_prize_ranks")
        ranks = set(range(tier.rank_from, tier.rank_to + 1))
        if ranks & taken:
            raise AppError("Ödül sıraları çakışıyor.", code="overlapping_prize_ranks")
        taken |= ranks
    prizes = [*data.prizes, *([data.goal_prize] if data.goal_prize else [])]
    for prize in prizes:
        if not prize.coins and prize.item_id is None:
            raise AppError("Her ödülde coin ya da eşya olmalı.", code="empty_prize")
        if prize.item_id is not None and await db.get(StoreItem, prize.item_id) is None:
            raise AppError("Ödül eşyası bulunamadı.", code="prize_item_not_found")
    if (data.goal is None) != (data.goal_prize is None):
        raise AppError("Hedef ve hedef ödülü birlikte girilir.", code="goal_needs_prize")
    if data.goal is not None and data.metric not in EVENT_USER_METRICS:
        raise AppError("Hedef yalnızca kişi etkinliklerinde olur.", code="goal_user_metric_only")


def _apply(event: Event, data: EventWrite) -> None:
    event.title, event.description, event.emoji, event.metric = data.title, data.description, data.emoji, data.metric
    event.gift_id = data.gift_id if data.metric == "gift_count" else None
    event.starts_at, event.ends_at = data.starts_at, data.ends_at
    event.prizes = [tier.model_dump() for tier in data.prizes]
    event.rewards = []
    event.goal = data.goal
    event.goal_prize = data.goal_prize.model_dump() if data.goal_prize else None


async def admin_list(db: AsyncSession) -> list[AdminEventOut]:
    events = list(await db.scalars(select(Event).order_by(Event.starts_at.desc()).limit(100)))
    items = await _items(db, events)
    return [await _out(db, e, items, cls=AdminEventOut, gift_id=e.gift_id, finalized_at=e.finalized_at) for e in events]


async def admin_create(db: AsyncSession, staff_id: int, data: EventWrite) -> AdminEventOut:
    await _validate(db, data)
    event = Event(title=data.title, metric=data.metric, starts_at=data.starts_at, ends_at=data.ends_at)
    _apply(event, data)
    db.add(event)
    await db.flush()
    await staff_service.record(db, staff_id, "event_created", "event", event.id, detail=data.title)
    await db.commit()
    audit("event_created", event_id=event.id, metric=data.metric)
    return await _out(db, event, cls=AdminEventOut, gift_id=event.gift_id, finalized_at=None)


async def admin_update(db: AsyncSession, staff_id: int, event_id: int, data: EventWrite) -> AdminEventOut:
    event = await db.get(Event, event_id)
    if event is None:
        raise NotFoundError("Etkinlik bulunamadı.")
    if event.finalized_at is not None:
        raise AppError("Ödülleri dağıtılmış etkinlik değiştirilemez.", code="event_finalized")
    await _validate(db, data)
    _apply(event, data)
    await staff_service.record(db, staff_id, "event_updated", "event", event.id, detail=data.title)
    await db.commit()
    audit("event_updated", event_id=event.id)
    return await _out(db, event, cls=AdminEventOut, gift_id=event.gift_id, finalized_at=None)


async def admin_delete(db: AsyncSession, staff_id: int, event_id: int) -> None:
    event = await db.get(Event, event_id)
    if event is None:
        raise NotFoundError("Etkinlik bulunamadı.")
    if event.finalized_at is not None:
        raise AppError("Ödülleri dağıtılmış etkinlik silinemez.", code="event_finalized")
    await staff_service.record(db, staff_id, "event_deleted", "event", event.id, detail=event.title)
    await db.delete(event)
    await db.commit()
    audit("event_deleted", event_id=event_id)

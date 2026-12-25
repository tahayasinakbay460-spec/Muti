"""
Sıralamalar: zenginler (en çok hediye gönderen), çekiciler (en çok hediye alan), odalar; günlük / haftalık / aylık. Etkinlik sıralaması da aynı hesabı kullanır.

Puanlar para defterinden (transactions) hesaplanır: ayrı sayaç yok, defterle hiç çelişmez.

HAFTALIK ÖDÜL: her pazartesi geçen haftanın Zengin ve Çekici ilk 3'ü coin + yalnızca ödül olarak
verilen çerçeve alır (`award_last_week`, sunucudaki dakikalık iş çağırır). `leaderboard_awards`
tablosunda (hafta, tür, sıra) benzersiz: aynı hafta iki kez ödüllendirilemez.
DEMO KISAYOLU: Her istekte defter toplanıyor. Kalabalıkta her hediyede Redis sorted set'e
(ZINCRBY) puan eklenir, sıralama oradan okunur.
"""
from datetime import datetime, timedelta

from sqlalchemy import and_, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.logs import audit
from app.core.timefmt import period_start
from app.models import DailyCheckIn, GameResult, LeaderboardAward, Room, StoreItem, Transaction
from app.schemas.engagement import Leaderboard, LeaderboardEntry, WeeklyWinner
from app.services import notification_service, store_service, user_service, wallet_service

LIMIT = 30


def _score_filter(metric: str, since: datetime, until: datetime | None, gift_id: int | None = None):
    """
    (kişi kolonu, puan ifadesi, süzgeçler). metric: "gifts_sent" (coin), "gifts_received" (elmas),
    "gift_count" (gift_id hediyesinden gönderilen adet); para harcamadan katılınan etkinlikler için
    "games_won" (kazanılan maç) ve "checkin_days" (günlük ödül alınan gün sayısı).
    """
    if metric in ("games_won", "checkin_days"):
        table = GameResult if metric == "games_won" else DailyCheckIn
        conditions = [table.created_at >= since]
        if metric == "games_won":
            conditions.append(GameResult.outcome == "win")
        if until is not None:
            conditions.append(table.created_at < until)
        return table.user_id, func.count(table.id), conditions
    if metric == "gifts_sent":
        score, kind = func.sum(-Transaction.amount), "gift_sent"
    elif metric == "gift_count":
        score, kind = func.sum(func.coalesce(Transaction.quantity, 1)), "gift_sent"
    else:
        score, kind = func.sum(Transaction.amount), "gift_received"
    conditions = [Transaction.type == kind, Transaction.created_at >= since]
    if metric == "gift_count":
        conditions.append(Transaction.gift_id == gift_id)
    if until is not None:
        conditions.append(Transaction.created_at < until)
    return Transaction.user_id, score, conditions


async def user_scores(
    db: AsyncSession, metric: str, since: datetime, until: datetime | None = None, limit: int | None = LIMIT,
    gift_id: int | None = None,
) -> list[tuple[int, int]]:
    """[(kullanıcı id, puan)] büyükten küçüğe. `limit=None` herkesi döner (etkinlik ödülü dağıtımı)."""
    user_id, score, conditions = _score_filter(metric, since, until, gift_id)
    statement = (
        select(user_id, score.label("score"))
        .where(*conditions)
        .group_by(user_id)
        # Eşitlikte önce o puana ilk ulaşan değil, küçük id üstte: sıra her istekte aynı kalsın.
        .order_by(score.desc(), user_id)
    )
    if limit is not None:
        statement = statement.limit(limit)
    return [(row.user_id, row.score) for row in await db.execute(statement)]


async def _viewer_rank(
    db: AsyncSession, viewer_id: int, metric: str, since: datetime, until: datetime | None, gift_id: int | None = None,
) -> tuple[int, int] | None:
    """
    Kişinin (sıra, puan) değeri; dönemde hiç hareketi yoksa None.
    Herkesi çekip Python'da aramak yerine iki küçük sorgu: kendi puanı, sonra önünde kaç kişi var.
    "Önünde" tanımı `user_scores` sıralamasıyla aynı: puanı büyük olan ya da puanı eşit ve id'si küçük olan.
    """
    user_id, score, conditions = _score_filter(metric, since, until, gift_id)
    mine = await db.scalar(select(score).where(*conditions, user_id == viewer_id))
    if not mine:
        return None
    scores = (
        select(user_id, score.label("score")).where(*conditions).group_by(user_id).subquery()
    )
    ahead = await db.scalar(
        select(func.count()).select_from(scores).where(
            or_(scores.c.score > mine, and_(scores.c.score == mine, scores.c.user_id < viewer_id))
        )
    )
    return 1 + (ahead or 0), mine


async def user_entries(
    db: AsyncSession, viewer_id: int, metric: str, since: datetime, until: datetime | None = None,
    gift_id: int | None = None,
) -> tuple[list[LeaderboardEntry], LeaderboardEntry | None]:
    """Kişi sıralaması ve isteği atanın kendi sırası (ilk 30'da olmasa da)."""
    top = await user_scores(db, metric, since, until, gift_id=gift_id)
    mine = next(((rank, score) for rank, (uid, score) in enumerate(top, 1) if uid == viewer_id), None)
    if mine is None:
        mine = await _viewer_rank(db, viewer_id, metric, since, until, gift_id)
    users = await user_service.load_users_out(db, {uid for uid, _ in top} | {viewer_id}, viewer_id)
    entries = [
        LeaderboardEntry(rank=rank, score=score, user=users[uid])
        for rank, (uid, score) in enumerate(top, 1) if uid in users
    ]
    me = LeaderboardEntry(rank=mine[0], score=mine[1], user=users.get(viewer_id)) if mine else None
    return entries, me


async def get_leaderboard(db: AsyncSession, viewer_id: int, kind: str, period: str) -> Leaderboard:
    since = period_start(period)
    me = None
    if kind in ("rich", "charm"):
        entries, me = await user_entries(db, viewer_id, "gifts_sent" if kind == "rich" else "gifts_received", since)

    else:   # rooms
        entries = room_entries(await room_scores(db, since))

    return Leaderboard(kind=kind, period=period, entries=entries, me=me)


async def room_scores(db: AsyncSession, since: datetime, until: datetime | None = None, limit: int | None = LIMIT):
    """Odada gönderilen hediyelerin coin toplamı; satırlar (id, title, cover_url, host_id, score)."""
    score = func.sum(-Transaction.amount)
    conditions = [Transaction.type == "gift_sent", Transaction.created_at >= since, Room.is_active]
    if until is not None:
        conditions.append(Transaction.created_at < until)
    statement = (
        select(Room.id, Room.title, Room.cover_url, Room.host_id, score.label("score"))
        .join(Transaction, Transaction.room_id == Room.id).where(*conditions)
        .group_by(Room.id, Room.title, Room.cover_url, Room.host_id).order_by(score.desc(), Room.id)
    )
    return (await db.execute(statement.limit(limit) if limit else statement)).all()


def room_entries(rows) -> list[LeaderboardEntry]:
    return [
        LeaderboardEntry(rank=rank, score=row.score, room={"id": row.id, "title": row.title, "cover_url": row.cover_url})
        for rank, row in enumerate(rows, 1)
    ]


# ── Haftalık sıralama ödülü ───────────────────────────────────────────────────

# Sıra → (coin, ödül çerçevesinin stili). Çerçeveler mağazada satılmaz (catalog_service.REWARD_ITEMS).
WEEKLY_PRIZES = {1: (20_000, "frame-week-gold"), 2: (10_000, "frame-week-silver"), 3: (5_000, "frame-week-bronze")}
WEEKLY_PRIZE_DAYS = 7
WEEKLY_KINDS = {"rich": ("gifts_sent", "Haftanın Zengini"), "charm": ("gifts_received", "Haftanın Yıldızı")}


async def award_last_week(db: AsyncSession) -> int:
    """
    Geçen haftanın (pazartesi-pazartesi) Zengin ve Çekici ilk 3'ünü ödüllendirir. O hafta için zaten
    dağıtıldıysa hiçbir şey yapmaz. Dönüş: bu çağrıda ödül alan kişi sayısı.
    """
    this_week = period_start("week")
    last_week = this_week - timedelta(days=7)
    week_key = last_week.date().isoformat()
    styles = [style for _coins, style in WEEKLY_PRIZES.values()]
    items = {item.style: item for item in await db.scalars(select(StoreItem).where(StoreItem.style.in_(styles)))}
    awarded = 0
    for kind, (metric, title) in WEEKLY_KINDS.items():
        done = await db.scalar(
            select(LeaderboardAward.id).where(LeaderboardAward.week == week_key, LeaderboardAward.kind == kind).limit(1))
        if done:
            continue
        winners = await user_scores(db, metric, last_week, this_week, limit=len(WEEKLY_PRIZES))
        try:
            # Önce kayıtlar: benzersizlik "bir kez" garantisi. Başka sunucu önce yazdıysa burada düşeriz.
            for rank, (user_id, score) in enumerate(winners, 1):
                db.add(LeaderboardAward(week=week_key, kind=kind, rank=rank, user_id=user_id, score=score))
            if not winners:
                # Kimse hediye göndermediyse de "bu hafta bakıldı" işareti: her dakika yeniden aranmasın
                db.add(LeaderboardAward(week=week_key, kind=kind, rank=0, user_id=None, score=0))
            await db.flush()
        except IntegrityError:
            await db.rollback()
            continue
        for rank, (user_id, _score) in enumerate(winners, 1):
            coins, style = WEEKLY_PRIZES[rank]
            await wallet_service.change_balance(
                db, user_id=user_id, currency="coin", delta=coins, type="leaderboard_reward",
                label=f"{title}: {rank}. sıra ödülü", idempotency_key=f"weekly:{week_key}:{kind}",
            )
            if style in items:
                await store_service.grant_item(db, user_id, items[style], days=WEEKLY_PRIZE_DAYS, equip=False)
            awarded += 1
        await db.commit()
        audit("leaderboard_awarded", week=week_key, kind=kind, winners=[uid for uid, _ in winners])
        for rank, (user_id, _score) in enumerate(winners, 1):
            await notification_service.notify(
                db, user_id, "leaderboard_reward",
                f"🏆 Geçen hafta {title} sıralamasında {rank}. oldun! +{WEEKLY_PRIZES[rank][0]} coin ve 7 günlük çerçeve",
            )
    return awarded


async def recent_winners(db: AsyncSession, viewer_id: int, weeks: int = 2) -> list[WeeklyWinner]:
    """Son haftaların ödül alanları (en yeni hafta önce)."""
    rows = list(await db.scalars(
        select(LeaderboardAward).where(LeaderboardAward.rank > 0)
        .order_by(LeaderboardAward.week.desc(), LeaderboardAward.kind, LeaderboardAward.rank).limit(weeks * 6)
    ))
    users = await user_service.load_users_out(db, {row.user_id for row in rows}, viewer_id)
    return [
        WeeklyWinner(week=row.week, kind=row.kind, rank=row.rank, score=row.score, user=users[row.user_id])
        for row in rows if row.user_id in users
    ]

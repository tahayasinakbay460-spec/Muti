"""
Bağlılık (kullanıcıyı geri getiren) tabloları: günlük giriş ödülü, görev sayaçları,
alınmış görev ödülleri, süreli etkinlikler.
"""
from datetime import date, datetime

from sqlalchemy import JSON, Date, DateTime, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base, BigIntPk, utcnow


class DailyCheckIn(Base):
    """Günlük giriş ödülü alındı kaydı. Bir kullanıcı bir günde yalnızca bir satır yazabilir."""
    __tablename__ = "daily_checkins"
    __table_args__ = (UniqueConstraint("user_id", "day"),)

    id: Mapped[int] = mapped_column(BigIntPk, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    day: Mapped[date] = mapped_column(Date)            # kullanıcının yerel takvimine göre
    # Art arda kaçıncı gün (1-7); 7'den sonra 1'e döner, bir gün atlanırsa 1'den başlar.
    streak_day: Mapped[int] = mapped_column(Integer)
    coins: Mapped[int] = mapped_column(Integer)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class TaskCounter(Base):
    """
    Görev sayacı: "bu kullanıcı bugün şu işi kaç kez yaptı" (ör. gift_sent = 2).
    Görevler (services/engagement_service.py TASKS) bu sayaçlara bakarak ilerler.
    DEMO KISAYOLU: Her sohbet mesajında bir veritabanı yazımı olur. Canlıda sayaçlar Redis'te
    (INCR, gün sonunda kendiliğinden silinen anahtar) tutulmalı.
    """
    __tablename__ = "task_counters"

    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    metric: Mapped[str] = mapped_column(String(32), primary_key=True)
    day: Mapped[date] = mapped_column(Date, primary_key=True)
    count: Mapped[int] = mapped_column(Integer, default=0)


class TaskClaim(Base):
    """Alınmış görev ödülü. Birincil anahtar sayesinde bir görevin ödülü günde bir kez alınır."""
    __tablename__ = "task_claims"

    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    task_id: Mapped[str] = mapped_column(String(32), primary_key=True)
    day: Mapped[date] = mapped_column(Date, primary_key=True)
    coins: Mapped[int] = mapped_column(Integer)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


# Etkinlikte sıralamanın neye göre yapıldığı:
#   gifts_sent     → kişinin gönderdiği hediyelerin coin değeri
#   gifts_received → kişinin aldığı hediyelerin elmas değeri (yayıncılar)
#   gift_count     → belirli bir hediyeden (gift_id) kaç adet gönderdiği ("Gül etkinliği")
#   room_gifts     → odada gönderilen hediyeler (ödül oda sahibine)
EVENT_METRICS = ("gifts_sent", "gifts_received", "gift_count", "games_won", "checkin_days", "room_gifts")
# Bu türlerde kişiler yarışır: "senin sıran" ve herkese açık hedef yalnızca bunlarda var
EVENT_USER_METRICS = ("gifts_sent", "gifts_received", "gift_count", "games_won", "checkin_days")


class Event(Base):
    """
    Süreli etkinlik (kampanya): ör. "Hafta Sonu Hediye Yarışı". Başlangıç ile bitiş arasında
    en çok hediye gönderen (ya da alan) ilk sıralar ödül kazanır. Ödüller etkinlik bitince bir
    kez dağıtılır (bkz. services/event_service.py finalize).
    """
    __tablename__ = "events"

    id: Mapped[int] = mapped_column(BigIntPk, primary_key=True)
    title: Mapped[str] = mapped_column(String(80))
    description: Mapped[str] = mapped_column(String(500), default="")
    emoji: Mapped[str] = mapped_column(String(16), default="🎉")
    metric: Mapped[str] = mapped_column(String(32))
    starts_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    ends_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    # ESKİ biçim: sıraya göre yalnızca coin ödülü [1., 2., 3. ...]. Yeni etkinlikler `prizes` kullanır.
    rewards: Mapped[list] = mapped_column(JSON, default=list)
    # gift_count türünde hangi hediye sayılıyor
    gift_id: Mapped[int | None] = mapped_column(ForeignKey("gifts.id"))
    # Ödül tablosu: [{"rank_from": 1, "rank_to": 1, "coins": 10000, "item_id": 3, "item_days": 7}, ...]
    prizes: Mapped[list | None] = mapped_column(JSON)
    # Herkese açık hedef: puanı `goal`'a ulaşan HERKES `goal_prize`'ı alır ({"coins", "item_id", "item_days"})
    goal: Mapped[int | None] = mapped_column(Integer)
    goal_prize: Mapped[dict | None] = mapped_column(JSON)
    # Basamaklı ödül yolu: [{"goal": 500, "coins": 50, "item_id": null, "item_days": 7}, ...]. Kişi basamağa
    # ulaşınca ödülünü hemen alır; almadan bitenlerinki bitişte kendiliğinden eklenir. (`goal` eski tek hedef.)
    steps: Mapped[list | None] = mapped_column(JSON)
    # Afişin görünümü (renk + süsler, frontend css/events.css)
    theme: Mapped[str] = mapped_column(String(16), default="default", server_default="default")
    # Ödüller dağıtıldıysa dağıtım anı. Boşsa henüz dağıtılmadı.
    finalized_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class EventClaim(Base):
    """
    Etkinlikte alınan basamak ödülü. (etkinlik, kişi, basamak) benzersiz: aynı ödül iki kez verilemez.
    Basamak sıra numarasıyla değil hedef puanıyla tutulur; panelden araya basamak eklenirse kayıtlar kaymaz.
    """
    __tablename__ = "event_claims"
    __table_args__ = (UniqueConstraint("event_id", "user_id", "goal"),)

    id: Mapped[int] = mapped_column(BigIntPk, primary_key=True)
    event_id: Mapped[int] = mapped_column(ForeignKey("events.id", ondelete="CASCADE"))
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    goal: Mapped[int] = mapped_column(Integer)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class LeaderboardAward(Base):
    """
    Haftalık sıralama ödülü kaydı: geçen haftanın Zengin / Çekici ilk 3'ü (bkz. leaderboard_service).
    (hafta, tür, sıra) benzersiz: aynı haftanın ödülü iki kez dağıtılamaz (iki sunucu aynı anda denese bile).
    "Geçen haftanın kazananları" listesi de buradan okunur.
    """
    __tablename__ = "leaderboard_awards"
    __table_args__ = (UniqueConstraint("week", "kind", "rank"),)

    id: Mapped[int] = mapped_column(BigIntPk, primary_key=True)
    week: Mapped[str] = mapped_column(String(10))          # haftanın pazartesisi, ör. "2026-11-16"
    kind: Mapped[str] = mapped_column(String(16))          # rich | charm
    rank: Mapped[int] = mapped_column(Integer)   # 0 = o hafta kimse hediye göndermedi (yalnızca "bakıldı" işareti)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    score: Mapped[int] = mapped_column(Integer)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

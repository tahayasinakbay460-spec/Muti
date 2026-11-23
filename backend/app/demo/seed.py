"""
DEMO KISAYOLU — örnek veri.

Uygulama ilk açıldığında ekranlar boş görünmesin diye örnek kullanıcılar, odalar,
hediyeler ve sohbetler yükler. Veriler frontend'deki js/mock-data.js ile aynıdır.

Yalnızca DEMO_MODE=true iken çalışır. İki parçadır:
  seed_database    → veritabanı boşsa kalıcı verileri bir kez ekler
  seed_live_state  → koltuklarda kimin oturduğu gibi canlı verileri HER açılışta
                     yeniden kurar (bellekte tutulduğu için sunucu kapanınca silinir)

Bütün örnek hesapların parolası: demo1234   (ör. kullanıcı adı: muti)
Sıfırdan başlamak için sunucuyu durdurup backend/app.db dosyasını silmek yeterli.

Not: Burada satırlara elle id veriyoruz. PostgreSQL'de bu otomatik id sayaçlarını geride
bırakır; o yüzden en sonda `sync_id_sequences` sayaçları ileri alır.

Hediye, mağaza ve paket listesi örnek veri değildir: services/catalog_service.py.
"""
import random
from datetime import timedelta

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import sync_id_sequences, utcnow
from app.core.security import hash_password
from app.models import (
    Agency, AgencyEarning, AgencyMember, Report, Conversation, Couple, Event, Family, FamilyMember, FamilyMessage, Follow, Message, Moment,
    MomentLike, ProfileVisit, Room, RoomFollow, RoomMessage, StoreItem, Transaction, User,
)
from app.services import catalog_service, store_service, vip_service
from app.realtime.state import InMemoryRoomStateStore, RoomStateStore

DEMO_PASSWORD = "demo1234"
MAIN_USER_ID = 102938   # "muti": web demodaki ana kullanıcı

# (id, username, display_name, age, city, avatar, cover, bio, vip, level, verified, online,
#  joined_days, followers, following, friends, visitors)
USERS = [
    (MAIN_USER_ID, "muti", "Muti", 26, "Ankara", "m1", "profile", "Güzel insanlar, güzel sohbetler... 🌿", 6, 28, True, False, 428, 1200, 328, 56, 12),
    (2001, "merve", "Merve", 25, "İzmir", "w1", "coast", "Havuz Sohbeti her akşam 21:00 🌴", 8, 41, True, True, 610, 8400, 210, 132, 94),
    (2002, "kaan", "Kaan", 27, "Bursa", "m2", "city", "Gitar, kahve, gece sohbeti.", 3, 19, False, True, 201, 640, 180, 44, 8),
    (2003, "selin", "Selin", 23, "İstanbul", "w2", "sky", "Müzik olmadan olmaz 🎵", 5, 33, True, True, 390, 3100, 402, 88, 31),
    (2004, "emre", "Emre", 26, "İstanbul", "m3", "night", "Okey ve tavla ustası.", 2, 15, False, True, 120, 410, 256, 37, 5),
    (2005, "ada", "Ada", 22, "Antalya", "w3", "beach", "Yeni insanlarla tanışmayı severim.", 4, 22, False, True, 95, 980, 150, 61, 17),
    (2006, "burak", "Burak", 29, "Ankara", "m4", "mountain", "Dağ, kamp, sohbet.", 1, 9, False, False, 60, 150, 90, 20, 3),
    (2007, "ece", "Ece", 24, "Eskişehir", "w4", "canal", "Kitap kulübü odasının sahibi 📚", 3, 17, False, True, 240, 720, 310, 52, 9),
    (2008, "zeynep", "Zeynep", 24, "Ankara", "w5", "terrace", "Kahve ve uzun sohbetler ☕", 2, 12, False, True, 75, 530, 204, 40, 11),
    (2009, "defne", "Defne", 23, "İzmir", "w6", "lighthouse", "Şarkı söylemeyi çok severim.", 4, 25, True, True, 310, 2200, 180, 73, 26),
    (2010, "can", "Can", 28, "Adana", "m5", "canyon", "Her akşam oyun odasındayım 🎲", 5, 30, False, True, 280, 1500, 260, 69, 14),
    (2011, "elif", "Elif", 25, "Muğla", "w7", "coast", "Deniz, güneş, müzik.", 1, 8, False, False, 40, 210, 120, 18, 4),
    (2012, "mert", "Mert", 30, "İstanbul", "m6", "guitar", "Canlı müzik odası, her cuma.", 7, 38, True, True, 520, 5600, 300, 110, 48),
    (2013, "irem", "İrem", 22, "Konya", "w8", "sky", "Yeni buradayım, selam 👋", 0, 3, False, True, 6, 45, 60, 7, 2),
    (2014, "onur", "Onur", 27, "Trabzon", "m7", "mountain", "Futbol ve tavla.", 2, 14, False, True, 150, 380, 220, 33, 6),
    (2015, "naz", "Naz", 24, "İstanbul", "w9", "night", "Gece kuşu 🌙", 6, 35, True, True, 400, 4300, 190, 95, 39),
]

# Örnek hesapların ülkesi: çoğu Türkiye; Keşfet'teki bayrak filtresi görünsün diye iki yayıncı başka ülkede.
DEMO_COUNTRIES = {2010: "DE", 2005: "AZ"}
# Onaylı yayıncılar: oda sahipleri ve ajans üyeleri. Ana kullanıcı yayıncı değil: demoda "Yayıncı ol"
# başvurusu gösterilebilsin.
DEMO_HOSTS = {2001, 2002, 2003, 2005, 2007, 2008, 2009, 2010, 2012, 2015}

# (id, title, category, cover, is_live, demo dinleyici sayısı, host_id, announcement,
#  koltuklar: sırayla oturan kullanıcı id'si | None=boş | "locked"=kilitli;  eksi id = mikrofonu kapalı)
ROOMS = [
    (102938, "Havuz Sohbeti 🌴", "chat", "beach", False, 28, 2001, "Yeni gelenler kendini tanıtsın, herkese saygı şart.",
     [2001, -2002, 2003, 2004, 2005, -2006, 2007, "locked"]),
    (104211, "Gece Muhabbeti", "chat", "night", True, 18, 2015, "Gece 3'e kadar buradayız.",
     [2015, 2008, -2014, None, 2011, None, None, "locked"]),
    (105876, "Canlı Müzik", "music", "music", False, 32, 2012, "İstek parça için sohbete yazın.",
     [2012, 2009, -2003, 2002, None, None, None, None]),
    (107340, "Oyun Odası", "game", "game", True, 21, 2010, "Zar turnuvası 22:00'de başlıyor.",
     [2010, 2004, 2014, -2006, None, None, None, None]),
    (108102, "Kahve Molası ☕", "new_people", "cafe", False, 14, 2008, "Yeni gelenlere özel tanışma odası.",
     [2008, 2013, None, None, 2005, None, None, None]),
    (109455, "Akustik Akşamlar", "music", "guitar", True, 26, 2002, "Bu akşam Türkçe akustik.",
     [2002, 2009, 2007, None, None, None, None, "locked"]),
    (110027, "Kitap Kulübü 📚", "chat", "terrace", False, 9, 2007, "Bu hafta: Kürk Mantolu Madonna.",
     [2007, 2013, None, None, None, None, None, None]),
    (111390, "Yeni Tanışanlar", "new_people", "city", True, 37, 2005, "Herkes kısaca kendini tanıtsın.",
     [2005, 2011, 2014, 2013, 2006, None, None, None]),
]

# Aileler: (id, ad, rozet, slogan, kurucu, [(üye, rol)]). Ana kullanıcı hiçbirinde değil:
# demoda aileye katılma ya da aile kurma gösterilebilsin.
FAMILIES = [
    (1, "Gece Kuşları", "🦉", "Sabaha kadar sohbet, oyun ve müzik.", 2001,
     [(2003, "admin"), (2008, "member"), (2011, "member"), (2015, "member")]),
    (2, "Aslanlar", "🦁", "Hediyede, oyunda, sohbette bir numara.", 2012,
     [(2010, "admin"), (2004, "member"), (2014, "member")]),
    (3, "Müzik Kulübü", "🎵", "Her akşam canlı müzik odası.", 2009, [(2007, "member"), (2013, "member")]),
]
FAMILY_MESSAGES = [
    (1, 2001, "Bu akşam 21:00'de aile odasında buluşuyoruz 🎉", 180),
    (1, 2003, "Ben geliyorum, şarkı listesini hazırladım 🎵", 170),
    (1, 2015, "Haftalık sıralamada ilk 3'e girelim!", 60),
]
# CP: (kullanıcı, kullanıcı, durum, teklif eden). Ada'nın ana kullanıcıya bekleyen teklifi var.
COUPLES = [(2002, 2003, "active", 2002), (2005, MAIN_USER_ID, "pending", 2005)]

# Yönetim paneli için demo personel hesapları (parola: demo1234). Her rolü denemek için birer hesap.
ADMIN_USER_ID = 1
STAFF_ACCOUNTS = [   # (id, kullanıcı adı, görünen ad, rol)
    (ADMIN_USER_ID, "admin", "Muti Yönetim", "admin"),
    (2, "moderator", "Muti Moderatör", "moderator"),
    (3, "finance", "Muti Finans", "finance"),
]
# Ajans: (id, ad, sahibi, komisyon %, [(yayıncı, durum, aylık elmas hedefi)]). Ana kullanıcıya davet bekliyor.
AGENCIES = [
    (1, "Yıldız Ajans", 2012, 15, [(2001, "active", 200_000), (2003, "active", 100_000), (MAIN_USER_ID, "invited", 0)]),
]
# İnceleme bekleyen şikâyetler: (şikâyet eden, tür, hedef, sebep, açıklama)
REPORTS = [
    (2004, "user", 2006, "spam", "Odada sürekli aynı reklam mesajını atıyor."),
    (2007, "user", 2006, "harassment", "Özel mesajdan rahatsız edici mesajlar gönderdi."),
    (2005, "room", 108102, "inappropriate", "Oda başlığı ve duyurusu uygunsuz."),
]

# Oda sohbet geçmişi (yönetim panelinde görünsün): (oda, kullanıcı, mesaj, kaç dakika önce)
ROOM_CHAT = [
    (104211, 2015, "Herkese iyi geceler, hoş geldiniz 🌙", 95), (104211, 2001, "Bu akşamki şarkı listesi harika", 90),
    (104211, 2004, "Koltuğa oturabilir miyim?", 70), (104211, 2015, "Tabii, 3. koltuk boş 🎤", 68),
    (102938, 2001, "Yeni gelenler kendini tanıtsın lütfen", 50), (102938, 2005, "Merhaba ben Ada, Antalya'dan 👋", 48),
    (102938, 2006, "Ucuz coin için profilime bakın!!!", 40), (102938, 2001, "Reklam yasak, lütfen dikkat", 39),
    (107340, 2010, "Zar turnuvası 22:00'de başlıyor", 30), (107340, 2014, "Ben varım, takım kuralım", 25),
]
# Yönetim panelinin grafikleri dolu görünsün diye son 45 günün örnek satış ve hediye geçmişi.
# Sabit tohumlu rastgelelik: her kurulumda aynı sayılar çıkar. Bakiyeler bu geçmişten
# hesaplanmaz (örnek veri), yalnızca grafik ve listeler için.
HISTORY_DAYS = 45
# Ajans yayıncılarının ajansa katılalı kaç gün olduğu (geçmiş ayın da ajans kazancı olsun diye > 31)
AGENCY_JOINED_DAYS = 40
HISTORY_USERS = [2001, 2002, 2003, 2004, 2005, 2007, 2008, 2010, 2012, 2015]

# Ana kullanıcının sohbetleri: (karşıdaki kişi, okunmamış sayısı, [(ben mi yazdım, metin, kaç dakika önce)])
CONVERSATIONS = [
    (2001, 2, [(False, "Bu akşam odaya gelecek misin?", 14), (True, "Gelirim, 10 dakikaya oradayım.", 11), (False, "Süper, koltuk ayırıyorum 🎤", 10)]),
    (2010, 1, [(False, "Zar turnuvasına takım lazım, var mısın?", 150)]),
    (2003, 0, [(True, "Dünkü şarkının adı neydi?", 1500), (False, "Listeyi sana atıyorum 🎵", 1490)]),
    (2008, 0, [(False, "Hediye için teşekkürler 🌹", 4400), (True, "Rica ederim 🙂", 4390)]),
]

# Liderlik tablosu dolu görünsün diye geçmiş hediye toplamları: (kullanıcı, toplam coin)
TOP_GIFTERS = [(2001, 184500), (2012, 126300), (2015, 98750), (2003, 61200), (2010, 40800)]
# Bu hediyeleri kim aldı, hangi odada (sıralamaların "Çekiciler" ve "Odalar" sekmeleri dolsun):
# gönderen → (alan, oda). Hepsi birkaç saat önce: "bugün / bu hafta / bu ay" dönemlerinin hepsinde görünür.
GIFT_TARGETS = {2001: (2015, 104211), 2012: (2003, 102938), 2015: (2001, 104211), 2003: (2012, 102938), 2010: (2005, 107340)}


async def seed_database(db: AsyncSession, with_admin: bool = True) -> None:
    """
    Veritabanı boşsa örnek veriyi ekler. Doluysa hiçbir şey yapmaz.
    with_admin=False: vitrin yayını; parolası demo1234 olan personel hesapları (admin, moderator, finance) eklenmez.
    """
    if await db.scalar(select(func.count(User.id))):
        return

    now = utcnow()
    # Parolayı bir kez hash'leyip herkese aynı hash'i veriyoruz (bcrypt yavaş, 16 kez beklemeyelim).
    password_hash = await hash_password(DEMO_PASSWORD)

    for (uid, username, name, age, city, avatar, cover, bio, vip, level, verified, _online,
         joined_days, followers, following, friends, visitors) in USERS:
        # Örnek verideki eski VIP sayıları (1-8) üç kademeye indirilir. Ana kullanıcı VIP
        # değildir: demoda VIP satın alma gösterilebilsin.
        vip = 0 if uid == MAIN_USER_ID or not vip else 1 if vip <= 2 else 2 if vip <= 5 else 3
        db.add(User(
            id=uid, username=username, email=f"{username}@demo.local", password_hash=password_hash,
            display_name=name, age=age, city=city, country=DEMO_COUNTRIES.get(uid, "TR"),
            is_host=uid in DEMO_HOSTS, host_since=now - timedelta(days=joined_days // 2) if uid in DEMO_HOSTS else None,
            avatar_url=f"assets/avatars/{avatar}.jpg", cover_url=f"assets/covers/{cover}.jpg",
            bio=bio, vip_level=vip, level=level, is_verified=verified,
            followers_count=followers, following_count=following, friends_count=friends, visitors_count=visitors,
            coin_balance=12450 if uid == MAIN_USER_ID else 5000,
            created_at=now - timedelta(days=joined_days),
        ))
    if with_admin:
        for uid, username, name, role in STAFF_ACCOUNTS:
            db.add(User(
                id=uid, username=username, email=f"{username}@demo.local", password_hash=password_hash,
                display_name=name, staff_role=role, is_verified=True, created_at=now - timedelta(days=500),
            ))
    await db.flush()   # kullanıcılar önce yazılsın; aşağıdaki satırlar onlara bağlı

    for rid, title, category, cover, is_live, _listeners, host_id, announcement, seats in ROOMS:
        db.add(Room(
            id=rid, title=title, category=category, cover_url=f"assets/covers/{cover}.jpg",
            is_live=is_live, host_id=host_id, announcement=announcement, seat_count=len(seats),
        ))
    await catalog_service.ensure_starter_catalog(db)

    # Kozmetikler: ana kullanıcı birkaç eşyaya sahip; VIP örnek kullanıcılar kademe eşyalarını takıyor.
    items = {item.id: item for item in await db.scalars(select(StoreItem))}
    for item_id, days, equip in ((2, 30, True), (1, 7, False), (102, 30, True), (201, 7, True)):
        await store_service.grant_item(db, MAIN_USER_ID, items[item_id], days=days, equip=equip)
    for user in await db.scalars(select(User).where(User.vip_level > 0)):
        for item_id in vip_service.VIP_TIERS[user.vip_level].item_ids:
            await store_service.grant_item(db, user.id, items[item_id], days=365)

    # Ana kullanıcı Merve ve Selin'i takip ediyor.
    db.add_all([Follow(follower_id=MAIN_USER_ID, followee_id=uid) for uid in (2001, 2003)])

    # Ana kullanıcının cüzdan geçmişi (son bakiye 12450 olacak şekilde).
    db.add_all([
        Transaction(user_id=MAIN_USER_ID, type="purchase", currency="coin", amount=3680, balance_after=12699,
                    label="Coin satın alma (₺149,99)", package_id=3, created_at=now - timedelta(days=3)),
        Transaction(user_id=MAIN_USER_ID, type="gift_sent", currency="coin", amount=-299, balance_after=12400,
                    label="Hediye: Taç x1 → Merve", counterparty_id=2001, gift_id=6, quantity=1,
                    created_at=now - timedelta(days=2)),
        Transaction(user_id=MAIN_USER_ID, type="reward", currency="coin", amount=50, balance_after=12450,
                    label="Günlük giriş ödülü", created_at=now - timedelta(days=1)),
    ])
    for hours, (uid, total) in enumerate(TOP_GIFTERS, start=1):
        receiver_id, room_id = GIFT_TARGETS[uid]
        sent_at = now - timedelta(hours=hours)
        db.add(Transaction(user_id=uid, type="gift_sent", currency="coin", amount=-total, balance_after=5000,
                           label="Hediyeler (örnek veri)", counterparty_id=receiver_id, room_id=room_id, created_at=sent_at))
        db.add(Transaction(user_id=receiver_id, type="gift_received", currency="diamond", amount=total // 2,
                           balance_after=total // 2, label="Hediyeler (örnek veri)", counterparty_id=uid,
                           room_id=room_id, created_at=sent_at))

    # Aileler, CP ve etkinlikler
    for fid, name, badge, slogan, owner_id, members in FAMILIES:
        db.add(Family(id=fid, name=name, badge=badge, slogan=slogan, owner_id=owner_id, member_count=len(members) + 1))
    await db.flush()
    for fid, _name, _badge, _slogan, owner_id, members in FAMILIES:
        db.add(FamilyMember(user_id=owner_id, family_id=fid, role="owner"))
        db.add_all([FamilyMember(user_id=uid, family_id=fid, role=role) for uid, role in members])
    db.add_all([
        FamilyMessage(family_id=fid, sender_id=uid, text=text, created_at=now - timedelta(minutes=minutes))
        for fid, uid, text, minutes in FAMILY_MESSAGES
    ])
    for a, b, status, requested_by in COUPLES:
        low, high = min(a, b), max(a, b)
        db.add(Couple(user_low_id=low, user_high_id=high, requested_by=requested_by, status=status,
                      accepted_at=now - timedelta(days=12) if status == "active" else None))
        if status == "active":
            for uid, partner in ((a, b), (b, a)):
                (await db.get(User, uid)).cp_partner_id = partner
        else:
            # Teklif edenin yüzük bedeli ödenmiş olsun (reddedilirse iade defterle tutarlı kalsın).
            db.add(Transaction(user_id=requested_by, type="cp_proposal", currency="coin", amount=-520,
                               balance_after=5000 - 520, label="CP teklifi → Muti", counterparty_id=MAIN_USER_ID,
                               created_at=now - timedelta(hours=3)))
    db.add_all([
        Event(title="Hafta Sonu Hediye Yarışı", emoji="🏆", metric="gifts_sent", rewards=[5000, 3000, 1000],
              description="Etkinlik süresince en çok hediye gönderen ilk 3 kişi coin kazanır.",
              starts_at=now - timedelta(days=1), ends_at=now + timedelta(days=6)),
        Event(title="Yıldızlar Gecesi", emoji="⭐", metric="gifts_received", rewards=[3000, 2000, 1000],
              description="En çok hediye alan yayıncılar ödüllendirildi.",
              starts_at=now - timedelta(days=10), ends_at=now - timedelta(days=1)),
    ])

    # Son 30 günün örnek satış ve hediye geçmişi (bugün hariç; bugünün hareketleri yukarıda)
    rng = random.Random(42)
    packages = {pid: coins + bonus for pid, coins, bonus, *_ in catalog_service.COIN_PACKAGES}
    gift_prices = [price for _gid, _name, _emoji, price in catalog_service.GIFTS]
    # Ajans yayıncısı → (ajans, oran): geçmiş hediyelerinden ajansa kazanç kaydı yazılsın
    agency_hosts = {uid: (aid, commission) for aid, _n, _o, commission, members in AGENCIES
                         for uid, status, _t in members if status == "active"}
    seed_earnings = []
    for days_ago in range(1, HISTORY_DAYS):
        day = now - timedelta(days=days_ago)
        # Hafta sonu daha hareketli
        activity = 1.6 if day.weekday() >= 5 else 1.0
        for _ in range(int(rng.randint(2, 6) * activity)):
            pid = rng.choice(list(packages))
            db.add(Transaction(user_id=rng.choice(HISTORY_USERS), type="purchase", currency="coin", amount=packages[pid],
                               balance_after=5000, label="Coin satın alma (örnek veri)", package_id=pid,
                               created_at=day - timedelta(minutes=rng.randint(0, 600))))
        for _ in range(int(rng.randint(6, 16) * activity)):
            sender, receiver = rng.sample(HISTORY_USERS, 2)
            price = rng.choice(gift_prices[:8]) * rng.choice([1, 1, 1, 5, 10])
            at = day - timedelta(minutes=rng.randint(0, 600))
            db.add(Transaction(user_id=sender, type="gift_sent", currency="coin", amount=-price, balance_after=5000,
                               label="Hediye (örnek veri)", counterparty_id=receiver, created_at=at))
            agency_id, commission = agency_hosts.get(receiver, (None, 0))
            # Ajans yayıncısı ajansa katıldıktan sonra (AGENCY_JOINED_DAYS gün önce) daha yüksek pay alır, ajans da
            # komisyon. 31 günden uzun olmalı: yoksa ayın 20'sinden sonra geçen aya hiç ajans kazancı düşmez
            # (panelde "geçen ayı kapat" boş kalır, test de ayın gününe göre kırılırdı).
            joined = agency_id is not None and days_ago < AGENCY_JOINED_DAYS
            diamonds = price * (60 if joined else 50) // 100
            db.add(Transaction(user_id=receiver, type="gift_received", currency="diamond", amount=diamonds,
                               balance_after=diamonds, label="Hediye alındı (örnek veri)", counterparty_id=sender,
                               created_at=at))
            if joined:
                seed_earnings.append(AgencyEarning(
                    agency_id=agency_id, host_id=receiver, source="gift", coins=price, host_diamonds=diamonds,
                    commission_percent=commission, commission_diamonds=price * commission // 100, created_at=at))
        if rng.random() < 0.35:
            db.add(Transaction(user_id=rng.choice(HISTORY_USERS), type="vip_purchase", currency="coin",
                               amount=-rng.choice([3000, 8000]), balance_after=5000, label="VIP (örnek veri)",
                               created_at=day - timedelta(minutes=rng.randint(0, 600))))
    db.add_all([
        RoomMessage(room_id=rid, user_id=uid, public_id=f"seed{index}", text=text,
                    created_at=now - timedelta(minutes=minutes))
        for index, (rid, uid, text, minutes) in enumerate(ROOM_CHAT)
    ])

    # Ajans ve şikâyetler (yönetim paneli demoda dolu görünsün)
    for aid, name, owner_id, commission, members in AGENCIES:
        db.add(Agency(id=aid, name=name, owner_id=owner_id, commission_percent=commission))
        await db.flush()
        db.add_all([
            AgencyMember(user_id=uid, agency_id=aid, status=status, monthly_target=target,
                         joined_at=now - timedelta(days=AGENCY_JOINED_DAYS) if status == "active" else None)
            for uid, status, target in members
        ])
    await db.flush()
    db.add_all(seed_earnings)
    db.add_all([
        Report(reporter_id=reporter, target_type=kind, target_id=target, reason=reason, details=details,
               created_at=now - timedelta(hours=index + 1))
        for index, (reporter, kind, target, reason, details) in enumerate(REPORTS)
    ])

    for other_id, unread, messages in CONVERSATIONS:
        low, high = min(MAIN_USER_ID, other_id), max(MAIN_USER_ID, other_id)
        last_from_me, last_text, last_minutes = messages[-1]
        conversation = Conversation(
            user_low_id=low, user_high_id=high,
            unread_low=unread if low == MAIN_USER_ID else 0,
            unread_high=unread if high == MAIN_USER_ID else 0,
            last_message_text=last_text,
            last_message_sender_id=MAIN_USER_ID if last_from_me else other_id,
            last_message_at=now - timedelta(minutes=last_minutes),
        )
        db.add(conversation)
        await db.flush()
        db.add_all([
            Message(conversation_id=conversation.id, sender_id=MAIN_USER_ID if from_me else other_id,
                    text=text, created_at=now - timedelta(minutes=minutes))
            for from_me, text, minutes in messages
        ])

    await sync_id_sequences(db)
    await db.commit()


async def seed_live_state(state: RoomStateStore) -> None:
    """Örnek odaların koltuklarını doldurur ve örnek kullanıcıları çevrimiçi gösterir."""
    # Bu "sahte kalabalık" yalnızca bellek içi demo deposunda var; Redis sürümünde olmayacak.
    if not isinstance(state, InMemoryRoomStateStore):
        return

    for rid, _title, _category, _cover, _is_live, listeners, _host_id, _announcement, seats in ROOMS:
        await state.ensure_room(rid, len(seats))
        state.demo_listener_base[rid] = listeners
        for index, occupant in enumerate(seats):
            if occupant == "locked":
                state.demo_set_seat(rid, index, is_locked=True)
            elif occupant is not None:
                # Eksi id = "bu kişi oturuyor ama mikrofonu kapalı" (yukarıdaki ROOMS notuna bak).
                state.demo_set_seat(rid, index, user_id=abs(occupant), is_muted=occupant < 0)

    state.demo_always_online = {user[0] for user in USERS if user[11]}


# ── Anılar, ziyaretçiler ve ana kullanıcının yayın odası ──────────────────────
# Bu tablolar sonradan eklendi; seed_database yalnızca BOŞ veritabanında çalıştığı için bunlar
# ayrı bir adımda, "anı tablosu boşsa" eklenir. Böylece eski demo veritabanları da dolar.

# (yazan, metin, görsel adı | None, kaç saat önce)
MOMENTS = [
    (2001, "Havuz Sohbeti'nde bu akşam rekor kalabalık vardı, hepinize teşekkürler 🌴", "beach", 2),
    (2012, "Cuma canlı müzik listesi hazır, istek parçalarınızı yorumlara değil odaya yazın 🎸", "guitar", 5),
    (2015, "Gece kuşları burada mı? 🌙", "night", 7),
    (2003, "Yeni şarkı keşfi: bu hafta hep akustik dinledim", "music", 11),
    (2009, "Deniz feneri manzarasında karaoke gecesi hayal edin", "lighthouse", 20),
    (2010, "Zar turnuvasında finale kaldım 🎲 izlemeye gelin", None, 26),
    (2005, "Antalya'dan herkese selamlar ☀️", "coast", 30),
    (2008, "Kahve molası odasında yeni tanıştığım herkese sevgiler ☕", "coffee", 40),
    (2007, "Kitap kulübünün bu haftaki kitabı: Kürk Mantolu Madonna 📚", "terrace", 52),
    (2002, "Bursa'da akşam yürüyüşü", "city", 70),
    (2014, "Tavla ustası kim? Meydan okuyorum 😄", None, 90),
    (MAIN_USER_ID, "Muti'de ilk anım! Odama herkesi beklerim 🎙️", "sky", 100),
]
# Ana kullanıcının profiline bakanlar: (kim, kaç saat önce)
MAIN_USER_VISITORS = [(2001, 1), (2015, 3), (2005, 6), (2009, 12), (2013, 30)]
# Ana kullanıcının odası: (başlık, kategori, kapak, takip edenler, [(gönderen, elmas, kaç gün önce)])
MAIN_USER_ROOM = ("Muti'nin Odası 🎙️", "chat", "sky", [2001, 2003, 2005, 2008, 2013],
                  [(2001, 1200, 0), (2005, 300, 2), (2015, 2500, 5), (2003, 600, 12)])


async def seed_social(db: AsyncSession) -> None:
    """Anılar boşsa örnek anıları, beğenileri, ziyaretçileri ve ana kullanıcının odasını ekler."""
    if await db.scalar(select(func.count(Moment.id))):
        return
    main_user = await db.get(User, MAIN_USER_ID)
    if main_user is None:
        return
    now = utcnow()
    rng = random.Random(7)
    likers = [user[0] for user in USERS]

    # Eskiden yeniye ekliyoruz: akış id'ye göre sıralı, en yeni anı en büyük id'yi alsın
    for author, text, image, hours in sorted(MOMENTS, key=lambda m: -m[3]):
        fans = [uid for uid in rng.sample(likers, rng.randint(2, 9)) if uid != author]
        moment = Moment(user_id=author, text=text, image_url=f"assets/covers/{image}.jpg" if image else None,
                        like_count=len(fans), created_at=now - timedelta(hours=hours))
        db.add(moment)
        await db.flush()
        db.add_all([MomentLike(moment_id=moment.id, user_id=uid) for uid in fans])

    db.add_all([
        ProfileVisit(visitor_id=uid, visited_id=MAIN_USER_ID, visited_at=now - timedelta(hours=hours))
        for uid, hours in MAIN_USER_VISITORS
    ])
    # Sayaç listeyle aynı olsun (örnek verideki uydurma sayı yerine)
    main_user.visitors_count = len(MAIN_USER_VISITORS)

    if not await db.scalar(select(Room.id).where(Room.host_id == MAIN_USER_ID)):
        title, category, cover, followers, gifts = MAIN_USER_ROOM
        room = Room(title=title, category=category, cover_url=f"assets/covers/{cover}.jpg", host_id=MAIN_USER_ID,
                    announcement="Herkese hoş geldiniz, koltuklar açık!", is_live=True)
        db.add(room)
        await db.flush()
        db.add_all([RoomFollow(user_id=uid, room_id=room.id) for uid in followers])
        # Odada ana kullanıcıya gelen hediyeler: defter ile bakiye tutarlı olsun diye elmas bakiyesi de artar.
        balance = main_user.diamond_balance
        for sender, diamonds, days in sorted(gifts, key=lambda g: -g[2]):
            balance += diamonds
            db.add(Transaction(user_id=MAIN_USER_ID, type="gift_received", currency="diamond", amount=diamonds,
                               balance_after=balance, label="Hediye alındı (örnek veri)", counterparty_id=sender,
                               room_id=room.id, quantity=1, created_at=now - timedelta(days=days, hours=1)))
        main_user.diamond_balance = balance
    await db.commit()

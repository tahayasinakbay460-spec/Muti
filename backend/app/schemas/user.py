"""
Kullanıcıyla ilgili JSON şemaları.

"Şema" = API'nin aldığı ya da döndüğü JSON'un kalıbı. Model (tablo) ile şema ayrıdır:
tabloda `password_hash` vardır ama şemada yoktur, böylece yanlışlıkla dışarı sızmaz.
"""
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator

from app.schemas.animation import AnimationRef


class EntryEffect(BaseModel):
    """Odaya girişte herkese gösterilen efekt."""
    name: str
    style: str
    emoji: str
    animation: AnimationRef | None = None


class UserOut(BaseModel):
    """Bir kullanıcının dışarıya gösterilen hali."""
    id: int
    username: str
    display_name: str
    age: int | None
    city: str | None
    country: str | None = None   # ISO iki harfli ülke kodu ("TR"); bayrağı istemci çizer
    avatar_url: str | None
    cover_url: str | None
    bio: str
    vip_level: int
    level: int
    experience: int           # deneyim puanı (bkz. services/level_service.py)
    next_level_experience: int  # bir sonraki seviye için gereken toplam deneyim
    is_verified: bool
    is_host: bool = False     # onaylı yayıncı (rozet; ajansa katılabilir)
    is_dealer: bool = False   # resmi coin bayisi ("Resmi bayi" rozeti)
    is_guest: bool
    is_online: bool
    # ── Takılı kozmetikler (mağaza / VIP) ─────────────────────────────────────
    # Frontend'in kullanacağı CSS sınıfı adları; takılı eşya yoksa null.
    frame: str | None = None
    entry_effect: EntryEffect | None = None
    chat_bubble: str | None = None
    name_color: str | None = None       # renkli isim (CSS sınıfı)
    mic_wave: str | None = None         # koltukta konuşurken halka (CSS sınıfı)
    room_theme: str | None = None       # sahibi olduğu odaların arka planı (CSS sınıfı)
    badge: EntryEffect | None = None    # isim yanındaki rozet (ad, stil, emoji)
    vanity_id: str | None = None        # özel ID (VIP 7); varsa profilde gerçek ID yerine görünür
    cp_partner_id: int | None = None     # CP (çift) eşi; ayrıntısı /couples ile alınır
    joined_days: int          # kaç gündür üye
    created_at: datetime
    followers_count: int
    following_count: int
    friends_count: int
    visitors_count: int

    # ── Bakan kişiye göre değişen alanlar ─────────────────────────────────────
    is_me: bool               # bu profil, isteği atan kişinin kendisi mi?
    is_following: bool        # isteği atan kişi bu kullanıcıyı takip ediyor mu?
    is_blocked: bool = False  # isteği atan kişi bu kullanıcıyı engelledi mi?
    staff_role: str | None = None   # yönetim paneli rolü; yalnızca kişi kendi profiline bakarken dolu (panel bağlantısı için)
    # Bakiye özeldir: yalnızca kişi kendi profiline bakarken dolu gelir, başkası için null.
    coin_balance: int | None = None
    diamond_balance: int | None = None


class FollowResult(BaseModel):
    is_following: bool


class ProfileUpdateRequest(BaseModel):
    """
    "Profili Düzenle" formu. PATCH isteğidir: yalnızca gönderilen alanlar değişir,
    gönderilmeyenler olduğu gibi kalır. (Servis bunu `model_fields_set` ile ayırt eder.)
    """
    display_name: str | None = Field(default=None, min_length=1, max_length=40)
    bio: str | None = Field(default=None, max_length=300)
    age: int | None = Field(default=None, ge=13, le=99)
    city: str | None = Field(default=None, max_length=60)
    country: str | None = Field(default=None, pattern=r"^[A-Za-z]{2}$")
    # Yalnızca kişinin kendi yüklediği fotoğraf (POST /media) ya da zaten profilde olan adres; kontrol serviste.
    avatar_url: str | None = Field(default=None, max_length=500)
    cover_url: str | None = Field(default=None, max_length=500)

    @field_validator("display_name", "bio", "city", mode="before")
    @classmethod
    def strip_text(cls, value):
        # Baştaki/sondaki boşlukları at; "   " gibi boş bir ad min_length kontrolüne takılsın.
        return value.strip() if isinstance(value, str) else value

    @field_validator("country")
    @classmethod
    def upper_country(cls, value):
        # "tr" ile "TR" aynı ülke: veritabanında hep büyük harf dursun.
        return value.upper() if isinstance(value, str) else value


class Achievement(BaseModel):
    """Profildeki başarı rozeti. Kazanılmamış olanlar da gelir (soluk gösterilir, hedef olsun diye)."""
    id: str
    name: str
    emoji: str
    detail: str               # nasıl kazanılır / ne kadarı tamam ("10 / 50 takipçi")
    is_unlocked: bool


class ProfileStats(BaseModel):
    moments_count: int        # paylaştığı anı sayısı
    rooms_count: int          # açık odası
    gifts_sent_coins: int     # bugüne kadar hediyeye harcadığı coin
    gifts_received_diamonds: int  # bugüne kadar hediyelerden kazandığı elmas


class ProfileRoom(BaseModel):
    """Profildeki "Odada" şeridi: kişinin şu an bulunduğu oda (dokununca oraya gidilir)."""
    id: int
    title: str
    cover_url: str | None
    kind: str                 # "voice" (sesli oda) ya da "live" (kameralı yayın): hangi ekranın açılacağı


class TopGifter(BaseModel):
    """Bu kişiye en çok hediye gönderenlerden biri (profildeki Hediyeler sekmesi)."""
    user: UserOut
    coins: int                # bugüne kadar bu kişiye hediyeye harcadığı coin


class ProfileExtras(BaseModel):
    """Profilin alt sekmeleri: veritabanındaki gerçek sayılardan hesaplanır (bkz. profile_service)."""
    stats: ProfileStats
    achievements: list[Achievement]
    current_room: ProfileRoom | None = None
    top_gifters: list[TopGifter] = []


class VisitorOut(BaseModel):
    """Profilime bakan kişi ve en son ne zaman baktığı."""
    user: UserOut
    visited_at: datetime


# Mesajlar ekranındaki kısayol bölümleri (models/social.py INBOX_SECTIONS ile aynı)
InboxSection = Literal["requests", "events", "visitors"]


class InboxBadges(BaseModel):
    """Son bakıştan beri yeni olanların sayısı. 0 ise rozet gösterilmez."""
    requests: int
    events: int
    visitors: int

"""
Uygulama ayarları.

Bütün ayarlar tek bir yerde (bu dosyada) durur. Değerler `backend/.env`
dosyasından veya ortam değişkenlerinden okunur; kodun içine şifre/anahtar yazılmaz.

Kullanımı:
    from app.core.config import settings
    settings.access_token_minutes
"""
from pathlib import Path
from typing import Literal

from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

# backend/ klasörünün tam yolu (bu dosya backend/app/core/config.py içinde)
BACKEND_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    # .env dosyasını nereden okuyacağını söylüyoruz. Tanımadığı satırları yok sayar.
    model_config = SettingsConfigDict(env_file=BACKEND_DIR / ".env", extra="ignore")

    # "development" → geliştirme kolaylıkları açık (tabloları otomatik oluşturma gibi)
    # "production"  → canlı ortam, kolaylıklar kapalı
    environment: Literal["development", "production"] = "development"

    # ── Sunucu adresi ─────────────────────────────────────────────────────────
    # "127.0.0.1" → yalnızca bu bilgisayardan erişilir (en güvenlisi).
    # "0.0.0.0"   → aynı Wi-Fi'daki cihazlar da (ör. telefon) erişebilir.
    host: str = "127.0.0.1"
    port: int = 8200                    # geliştirme portu (8000 EVA projesinde); canlıda Dockerfile kendi portunu verir

    # ── Kimlik doğrulama ──────────────────────────────────────────────────────
    # JWT'leri imzalayan gizli anahtar. Varsayılanı YOK: .env'de yoksa uygulama açılmaz.
    secret_key: str = Field(min_length=32)
    jwt_algorithm: str = "HS256"
    # Access token kısa ömürlüdür: çalınsa bile en fazla bu kadar dakika işe yarar.
    access_token_minutes: int = 15
    # Refresh token uzun ömürlüdür: mobil kullanıcı her gün yeniden giriş yapmasın diye.
    refresh_token_days: int = 30
    # Yönetim paneli oturumu (bkz. core/security.py "Panel oturumu"). Uygulama oturumundan
    # ayrıdır ve daha sıkıdır: panelde bir kişinin hesabı bütün kullanıcılara dokunabilir.
    # Bu kadar dakika hiç istek gelmezse panel kilitlenir, şifre yeniden sorulur.
    staff_idle_minutes: int = Field(default=15, ge=1)
    # Ban, bakiye, rol verme gibi kritik işlemler için şifrenin en fazla bu kadar dakika önce
    # girilmiş olması gerekir; daha eskiyse şifre yeniden sorulur.
    staff_reauth_minutes: int = Field(default=5, ge=1)
    # Panel hiç boş kalmasa bile en fazla bu kadar saat sonra şifre yeniden sorulur (bir vardiya).
    staff_session_max_hours: int = Field(default=12, ge=1)

    # ── Veritabanı ────────────────────────────────────────────────────────────
    # DEMO KISAYOLU: SQLite. Canlıda "postgresql+asyncpg://..." olacak.
    database_url: str = "sqlite+aiosqlite:///./app.db"

    # ── CORS ──────────────────────────────────────────────────────────────────
    # Tarayıcıdan API'ye istek atmasına izin verilen adresler.
    cors_origins: list[str] = ["http://127.0.0.1:5500", "http://localhost:5500"]
    # DEMO KISAYOLU: Geliştirmede ev/ofis ağındaki adreslerden (192.168.x.x, 10.x.x.x,
    # 172.16-31.x.x) açılan frontend'e de izin verilir; telefondan denemek için.
    # Canlıda kullanılmaz (bkz. main.py).
    cors_lan_origin_regex: str = (
        r"^http://(192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}"
        r"|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}):5500$"
    )

    # ── Demo ──────────────────────────────────────────────────────────────────
    # true ise: açılışta örnek veri yüklenir ve coin satın alma ödeme doğrulaması
    # olmadan çalışır. Canlıda false olmak ZORUNDA.
    demo_mode: bool = True

    # ── Açık beta ─────────────────────────────────────────────────────────────
    # BETA KISAYOLU: true ise coin paketleri ödeme alınmadan verilir ("beta, coinler ücretsiz").
    # DEMO_MODE'dan ayrı tutuldu: canlıda örnek veri ve demo hesapları KAPALI, yalnızca bu açık.
    # Gerçek ödeme gelince false yapılır.
    free_coin_purchase: bool = False
    # VİTRİN (gösterim) yayını: canlıda da örnek odalar ve kullanıcılar yüklenir; örnek hesaplara
    # herkes demo1234 ile girebilir, giriş ekranında yazar. Demo yönetici hesabı YÜKLENMEZ
    # (yönetici yalnızca ADMIN_USERNAME/ADMIN_PASSWORD). Koltuklar boş başlar (sahte kalabalık yok).
    # Gerçek kullanıcılara açılırken false yapılır.
    showcase_data: bool = False
    # Sunucudaki dakikalık arka plan işleri (biten etkinliğin ödülü, haftalık sıralama ödülü).
    # Testlerde kapalı: testler bu işleri kendisi çağırır.
    background_jobs: bool = True
    # Canlıda ilk yönetici hesabı. Parola koda/repoya yazılmaz, yalnızca sunucudaki ortam
    # değişkeninden (Railway → Variables) okunur. Hesap yoksa açılışta oluşturulur.
    admin_username: str = ""
    admin_password: str = ""
    # Yöneticinin özel mesajları ve oda sohbet geçmişini okuyabilmesi. Gerçek kullanıcıların
    # yazışmasını okumak KVKK açısından risklidir; canlıda kapalı tutulur.
    admin_can_read_messages: bool = True

    # ── Frontend'i sunma ──────────────────────────────────────────────────────
    # Doluysa backend bu klasördeki web sayfalarını da kendisi sunar. Site ve API aynı
    # adresten açılır: CORS ayarı gerekmez, https/wss kendiliğinden uyar.
    frontend_dir: str = ""

    # ── Hız sınırı (rate limit) ───────────────────────────────────────────────
    # Aynı IP adresinden 1 dakikada en fazla bu kadar giriş/kayıt denemesi. Parola
    # tahmin saldırısını ve sahte hesap yağmurunu yavaşlatır.
    auth_attempts_per_minute: int = Field(default=10, ge=1)

    # ── Kayıt (log) ───────────────────────────────────────────────────────────
    # DEBUG | INFO | WARNING | ERROR. INFO: her istek ve güvenlik/para olayları yazılır.
    log_level: str = "INFO"
    # true: her satır JSON (canlıda log toplama servisleri için), false: okunabilir tek satır.
    log_json: bool = False
    # Doluysa kayıtlar ayrıca bu dosyaya da yazılır (10 MB'da bir yeni dosya). Boş: yalnızca ekrana.
    log_file: str = ""

    # ── Ekonomi ───────────────────────────────────────────────────────────────
    # Yeni kayıt olan kullanıcıya verilen hoş geldin coini.
    signup_bonus_coins: int = 500
    # ── Yayıncı geliri ve ajans payı (bkz. services/revenue_service.py) ──────
    # Hediyenin coin değerinin yüzde kaçı alıcıya elmas (diamond) olarak geçer: BAĞIMSIZ yayıncı
    # (ajansı olmayan) ve hediye alan sıradan kullanıcı.
    gift_receiver_share_percent: int = Field(default=50, ge=0, le=100)
    # Ajansa bağlı yayıncının payı. Bağımsızdan yüksek: ajansa katılmak yayıncıya da kazandırır.
    agency_host_share_percent: int = Field(default=60, ge=0, le=100)
    # Ajans komisyonu HEDİYE DEĞERİ üzerinden hesaplanır ve yayıncının payından kesilmez (bizim
    # payımızdan çıkar). Her ajansın oranını panel belirler; bu sayı üst sınırdır.
    # Örnek (100 coin hediye, ajans %10): yayıncı 60, ajans 10, uygulama 30.
    agency_commission_max_percent: int = Field(default=15, ge=0, le=50)
    # Uygulamaya her hediyede en az bu kadar pay kalmalı. Ayarlar bunu bozarsa uygulama açılmaz
    # (yoksa ajans kendi hesaplarından kendi yayıncısına hediye gönderip kâr edebilirdi).
    platform_min_share_percent: int = Field(default=20, ge=0, le=100)
    # Yayıncı geliri: 1 elmas çevrilince kaç coin olur.
    diamond_to_coin_rate: int = Field(default=1, ge=1)
    # Elmasların gerçek paraya çevrilip çekilmesi. Ödeme altyapısı ve kimlik doğrulama
    # (KYC) olmadan açılmaz; şimdilik kapalı.
    withdrawals_enabled: bool = False
    # Şanslı hediyede alıcının payı. Gönderen coin geri kazanabildiği için normal hediyeden düşük.
    lucky_gift_receiver_share_percent: int = Field(default=10, ge=0, le=100)

    # ── Birebir arama (özel mesajlarda) ───────────────────────────────────────
    # Arayan dakika başı öder; her dakikanın başında peşin düşülür. Aranan, ödenen coinin
    # bu yüzdesini elmas olarak kazanır (hediyedeki gibi).
    call_voice_price_per_minute: int = Field(default=30, ge=0)
    call_video_price_per_minute: int = Field(default=60, ge=0)
    call_receiver_share_percent: int = Field(default=50, ge=0, le=100)
    # Aranan bir ajansın yayıncısıysa payı (hediyedeki gibi bağımsızdan yüksek; ajans komisyonu da eklenir).
    call_agency_host_share_percent: int = Field(default=60, ge=0, le=100)
    # Aranan bu kadar saniye içinde açmazsa arama "cevapsız" olur.
    call_ring_seconds: int = Field(default=30, ge=5)

    # ── Medya dosyaları (sesli mesaj) ─────────────────────────────────────────
    # Yüklenen dosyaların klasörü. Boşsa backend/media. Docker'da kalıcı bir volume'a bağlanır,
    # yoksa her güncellemede sesli mesajlar silinir.
    media_dir: str = ""
    # Sesli mesaj sınırları: en uzun süre (saniye) ve en büyük dosya (bayt).
    voice_message_max_seconds: int = Field(default=60, ge=1)
    voice_message_max_bytes: int = Field(default=1_000_000, ge=1000)
    # Fotoğraf: en büyük dosya (bayt). Uygulama yüklemeden önce küçültür; bu sınır kaba güvencedir.
    image_max_bytes: int = Field(default=5_000_000, ge=1000)
    # Fotoğraf denetimi (çıplaklık/erotik; bkz. app/moderation). "local": kendi sunucumuzdaki model, "off": kapalı.
    image_moderation: Literal["local", "off"] = "local"
    # Uygunsuz olma olasılığı bunun üstündeyse yükleme reddedilir. Düşürmek daha çok yakalar ama normal
    # fotoğrafları da reddetmeye başlar (denemede normal bir portre 0,72 aldı).
    image_moderation_threshold: float = Field(default=0.9, gt=0, le=1)
    # Bir kişi bir saatte en fazla kaç fotoğraf yükleyebilir (diski doldurmaya çalışana karşı).
    image_uploads_per_hour: int = Field(default=60, ge=1)
    # Oda/yayın müziği (kullanıcının yüklediği şarkılar): dosya sınırı, saatlik yükleme ve kişi başı şarkı sayısı.
    music_max_bytes: int = Field(default=15_000_000, ge=1000)
    music_uploads_per_hour: int = Field(default=20, ge=1)
    music_tracks_per_user: int = Field(default=30, ge=1)

    # ── Müşteri hizmetleri ────────────────────────────────────────────────────
    # "Müşteri hizmetlerine yaz" tuşu bu kullanıcı adıyla sohbet açar (ajans olmak isteyenler vb.).
    # Boşsa ADMIN_USERNAME kullanılır; o da yoksa tuş görünmez.
    support_username: str = ""

    # ── Hazine sandığı (oda içi) ──────────────────────────────────────────────
    # Odada gönderilen hediyelerin coin toplamı bu sayıya ulaşınca sandık açılır.
    chest_target_coins: int = Field(default=10_000, ge=1)
    # Açılan sandıkta dağıtılan coin: hedefin yüzde kaçı.
    chest_reward_percent: int = Field(default=10, ge=0, le=100)
    # Sandık açık kalma süresi (saniye); süre dolunca kalan coin dağıtılmaz.
    chest_open_seconds: int = Field(default=60, ge=5)

    # ── Sesli görüşme (WebRTC) ────────────────────────────────────────────────
    # "mesh":    tarayıcılar birbirine doğrudan bağlanır, ek sunucu gerekmez (küçük odalar).
    # "livekit": açık kaynak medya sunucusu (SFU); kalabalık odalar için. Bkz. app/voice/.
    # "agora":   ücretli bulut SFU; sunucu kurmadan kalabalık oda ve sıkı ağlar.
    voice_provider: Literal["mesh", "livekit", "agora"] = "mesh"
    # STUN: tarayıcının dışarıdan nasıl göründüğünü öğrenmesi için. Varsayılan Google'ın
    # ücretsiz sunucusu; kendi coturn sunucumuz kurulunca onun adresi yazılır.
    voice_stun_urls: list[str] = ["stun:stun.l.google.com:19302"]
    # TURN: doğrudan bağlantı kurulamayan ağlar için ses aktarıcı (ör. coturn).
    # Örnek: ["turn:turn.ornek.com:3478?transport=udp", "turns:turn.ornek.com:5349"]
    voice_turn_urls: list[str] = []
    # coturn'deki "static-auth-secret" ile aynı olmalı. Boşsa TURN kullanılmaz.
    voice_turn_secret: str = ""
    voice_turn_ttl_seconds: int = 3600
    # Yalnızca VOICE_PROVIDER=livekit iken: wss://ses.ornek.com ve API anahtar çifti.
    livekit_url: str = ""
    livekit_api_key: str = ""
    livekit_api_secret: str = ""
    # Yalnızca VOICE_PROVIDER=agora iken: Agora konsolu → proje → App ID ve App Certificate.
    # Certificate gizlidir (token'ları imzalar); App ID tarayıcıya gider, gizli değildir.
    agora_app_id: str = ""
    agora_app_certificate: str = ""
    # İsteğe bağlı: atılan kişiyi sesten de anında çıkarmak için (konsol → RESTful API).
    agora_customer_id: str = ""
    agora_customer_secret: str = ""

    # ── Görüntüleme ───────────────────────────────────────────────────────────
    # DEMO KISAYOLU: "21:05" gibi saat etiketlerini sunucu üretiyor (Türkiye = UTC+3).
    # Mobil uygulamada istemci `created_at` alanını kendi saat dilimine çevirmeli.
    display_utc_offset_hours: int = 3

    # ── Coin fiyatı ve bayiler ────────────────────────────────────────────────
    # Coinin liste fiyatı: 1000 coin kaç kuruş (3000 = 30,00 TL). Tutarlar kuruş olarak tamsayı
    # tutulur (float yok). Panel bu sayıyla hediyelerin ve payların TL karşılığını gösterir.
    coin_price_per_1000_kurus: int = Field(default=3000, ge=1)
    # Bayi (coin satıcısı) bizden coin'i liste fiyatından bu kadar indirimli alır; aradaki fark
    # bayinin kazancıdır. Panel stok yüklerken önerilen tutarı bununla hesaplar.
    dealer_discount_percent: int = Field(default=15, ge=0, le=90)
    # Yeni bayinin varsayılan günlük satış sınırı (coin). Çalıntı kartla alınmış stoğun bir günde
    # dağıtılmasını sınırlar; panel bayi başına değiştirebilir.
    dealer_default_daily_limit: int = Field(default=500_000, ge=1)

    # ── Kameralı canlı yayın ──────────────────────────────────────────────────
    # Yayın görüntüsünün kalitesi (Agora ön ayarı). Yüksek kalite = yüksek ücret (bkz. YOL_HARITASI).
    live_video_profile: str = "480p_1"
    # Mesh (Agora'sız) kipte yayıncının telefonu görüntüyü her izleyiciye ayrı gönderir;
    # bu kadar izleyiciden sonra yeni izleyici yalnızca sesi duyar.
    live_mesh_max_viewers: int = Field(default=8, ge=1)

    @model_validator(mode="after")
    def _payouts_leave_platform_share(self) -> "Settings":
        # Ajans komisyonu + ajans yayıncısının payı hediyenin tamamını yutmasın.
        for host_share in (self.agency_host_share_percent, self.call_agency_host_share_percent):
            if host_share + self.agency_commission_max_percent > 100 - self.platform_min_share_percent:
                raise ValueError("Ajans yayıncısı payı + ajans komisyonu, uygulama payına yer bırakmıyor.")
        if self.agency_host_share_percent < self.gift_receiver_share_percent:
            raise ValueError("Ajans yayıncısının payı bağımsız yayıncıdan düşük olamaz.")
        return self

    @field_validator("database_url")
    @classmethod
    def _use_async_driver(cls, value: str) -> str:
        # Railway gibi servisler adresi "postgresql://..." diye verir; SQLAlchemy'nin async
        # sürümü sürücü adını ister ("postgresql+asyncpg://"). Elle düzeltmek gerekmesin.
        for prefix in ("postgres://", "postgresql://"):
            if value.startswith(prefix):
                return "postgresql+asyncpg://" + value[len(prefix):]
        return value

    @property
    def is_production(self) -> bool:
        return self.environment == "production"


settings = Settings()

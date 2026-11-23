# Uygulama Dersleri: Muti'yi baştan sona öğrenmek

Bu dosya, 2026-10-25'te başlayan ders dizisinin defteri: ders planı, nerede kaldığımız, her derste ne öğrendiğin ve derslerden çıkan iş listesi. Kavramların genel haritası için: `learning/README.md`.

## Nerede kaldık

**2026-11-10: yeni dizi planlandı, henüz başlamadı.** Coin bayileri, gelir oranları ve tam ekran canlı yayın canlıya çıktı. Kullanıcı geliştirmeye ara verip "mantığını görmem gereken çok yer var, kod bile yazacağım" dedi; başlangıç günü kullanıcının kararı. İkinci dizi: **son eklenenlerin içine bakmak + kullanıcının kendi eliyle küçük kod yazması.** Önerilen konular (her oturumda tek konu):
1. Hediyenin parası nereye gider (`gift_service` → `revenue_service` → `change_balance`, ajans payı `agency_earnings`)
2. Bayi coin satışı (`dealer_service.sell`, günlük sınırın tek UPDATE ile kontrolü)
3. Canlı yayına biri girince (WebSocket, Agora token, `live_service`)
4. Admin paneli güvenliği (panel oturumu, roller, şifrenin ikinci kez sorulması)

**20 dersin hepsi bitti (2026-10-25/27). 🎉**

**Sıradaki (2026-10-28):** yönetim paneli + küçük değişiklikler (aşağıdaki iş listesinden). Ders 18'i (güncelleme akışı: commit → push → CI → sunucuda `git pull` + `docker compose up -d --build`) burada pratikte, kullanıcının kendi eliyle yapacağız. Kullanıcı Docker için ayrıca eğitim videosu izleyecek, sunucu türlerini (Ders 15) kendisi araştıracak.

Plan: ~~Ders 14–20'yi bitir~~ ✅ → bu projedeki küçük geliştirmeler ve hatalar (iş listesi) → kendi elinle küçük yerel proje (Muti'nin mini kopyası: FastAPI, kayıt/giriş, coin "yeterliyse düş", WebSocket sohbet, test; yapay zekâ yazmaz, öğretmenlik yapar).

Anlatım şekli (kullanıcının isteği):
- Önce **amaç** (hangi sorunu çözüyor), sonra **kavram mı, program mı**, sonra **adım adım hikâye**. Kod en sonda ya da hiç.
- Kod gösterilirse her yeni ifade tek cümleyle açıklanır.
- Frontend kavram düzeyinde kısa geçilir; backend, veritabanı ve yayın konularında derine inilir.
- Bir şey anlatılmadan önce kodda kontrol edilir; emin olunmayan yerde "kontrol etmedim" denir.
- DNS, IP, alan adı gibi ağ kavramlarını iyi biliyor; bunları baştan anlatma, doğrudan bizim kurulumdaki karşılığına geç.
- Bir mesajda tek kavram; kullanıcının sorduğu sorudan başla, tablo/ayrıntı yığma (Ders 14'te "çok kötü anlatıyorsun" dedi, tek dosya üzerinden adım adım gidince anladı).

## Ders planı

| # | Konu | Durum |
|---|---|---|
| 1 | Biri `mutishow.tech` adresini açınca ne oluyor (DNS, Caddy, backend, frontend, veritabanı, WebSocket, ses) | ✅ |
| 2 | Frontend ve backend; frontend'e güvenilmez; canlıda frontend'i backend veriyor | ✅ |
| 3 | HTML, CSS, JS; neden framework yok (asıl sebep: basitlik ve hız, web vitrin, mobil ayrı yazılacak) | ✅ |
| 4 | Tek sayfa uygulama ve `#` (hash) | ✅ |
| 5 | `api.js`: mock ile gerçek sunucu arasında geçiş | ✅ |
| 6 | FastAPI, REST, HTTP yöntemleri, durum kodları, `/api/v1`, Pydantic, `/docs` | ✅ |
| 7 | routers → services → models; `change_balance` tek para kapısı | ✅ |
| 8 | Veritabanı: tablo/satır/PK/FK, SQL, SQLite ve PostgreSQL, SQLAlchemy, `Mapped`, commit/rollback, Alembic ve migration | ✅ |
| 9 | Giriş sistemi: parola hash'i (bcrypt), JWT, access ve refresh token | ✅ |
| 10 | WebSocket: sohbet, hediye, oyunlar anında herkese nasıl gidiyor | ✅ |
| 11 | Ses: WebRTC, mesh, SFU, Agora, STUN, TURN | ✅ |
| 12 | Coin sistemi: atomik işlem, ACID, idempotency (ayrıntılı) | ✅ |
| 13 | Güvenlik: yetki, CORS, audit kaydı, `.env` sırları | ✅ |
| 14 | Testler, coverage, CI | ✅ |
| 15 | VPS, alan adı, DNS, https | ✅ |
| 16 | Docker ve docker-compose | ✅ |
| 17 | Caddy, PostgreSQL ve yedekleme | ✅ (yedekleme kısa geçildi) |
| 18 | Güncelleme akışı: `git push` sonrası sunucuda ne oluyor | ✅ |
| 19 | Sonrası: Redis, birden fazla sunucu, push bildirimi, gerçek ödeme | ✅ |
| 20 | Mobil uygulama: React Native/Flutter, App Store ve Google Play | ✅ |

## Öğrendiklerin (kısa notlar)

**Caddy ve reverse proxy**
- Caddy sitenin kapı görevlisi. https sertifikasını Let's Encrypt'ten kendisi alıp yeniliyor, http'den https'e yönlendiriyor, www'yu ana adrese çeviriyor, istekleri içerideki uvicorn'a (8000) iletiyor.
- Uvicorn Python kodumuzu çalıştıran sunucu (aşçı), Caddy önündeki kapı (görevli).
- Düz proxy kullanıcının vekili (VPN, okul proxy'si), ters proxy (reverse proxy) sunucunun vekili (Caddy, Nginx, Cloudflare).
- Caddy'yi kimse kurmadı: Docker, `caddy:2.8-alpine` hazır kutusunu indirip çalıştırıyor.

**https**
- http kartpostal, https kilitli kutu. TLS el sıkışmasında açık anahtarla ortak bir şifre üzerinde anlaşılıyor.
- Sertifika sitenin kimlik kartı. Let's Encrypt, alan adının bizde olduğunu doğrulayıp imzalıyor.
- "http'den https'e çevirme" aslında yönlendirme: 80'e geleni 443'e gönderiyor.

**Portlar**
- 80 http, 443 https, 22 SSH, 5432 PostgreSQL. 8000 ve 5500 standart değil.
- Sunucuda dışarıya sadece 80, 443 ve 22 açık. Veritabanı ve uvicorn dışarıya kapalı.

**PostgreSQL erişimi**
- Şifre var: sunucudaki `/root/Muti/deploy/.env` dosyasında (`POSTGRES_PASSWORD`). Kullanıcı ve veritabanı adı `muti`.
- Bakmak için: `ssh` → `cd /root/Muti/deploy` → `docker compose exec db psql -U muti muti`. Görsel program istenirse DBeaver/pgAdmin + SSH tüneli.
- Hostinger teknik olarak erişebilir ama sözleşme ve yasa (KVKK/GDPR) bağlıyor; bütün bulut dünyası böyle çalışıyor. Parolalar bcrypt ile hash'li, kart bilgisi hiç bizde olmayacak.

**Tek sunucu**
- Şu an için doğru seçim. Frontend dosyaları statik, yükü az. Veritabanı ayrı bir kutu, adresini değiştirerek başka makineye taşınabilir.
- Büyüyünce sıra: Cloudflare (CDN + koruma) → veritabanını ayırmak → birden fazla app sunucusu + Redis.

**Hash (`#`)**
- `#` sonrası sunucuya gitmez ve değişince sayfa yeniden yüklenmez. Ekranları tarayıcıdaki `app.js` seçiyor.
- Sunucuda `store.html` yok; mağaza ekranı `js/screens/store.js`. `mutishow.tech/store` 404 verir, `mutishow.tech/#/store` çalışır.

**API ve REST**
- İstek: yöntem (GET/POST/PATCH/DELETE) + adres + başlıklar (token) + gövde (JSON).
- Durum kodları: 2xx başarılı, 4xx istemcinin hatası (401 giriş yok, 403 izin yok, 402 bakiye yetersiz, 404 yok, 422 hatalı bilgi), 5xx sunucunun hatası.
- `/v1` mobil uygulama yüzünden: eski sürümü kullanan telefonlar bozulmasın.
- FastAPI: gelen bilgiyi kontrol ediyor (Pydantic), cevabı süzüyor (`response_model`), `/docs` sayfasını üretiyor.

**Idempotency**
- Para isteklerine benzersiz bir numara ekleniyor; sunucu aynı numarayı ikinci kez işlemiyor. Veritabanındaki `UniqueConstraint("user_id", "idempotency_key")` son kilit.
- ⚠️ Bizde aynı numara sadece token yenilemesinde (401) tekrar gidiyor. Kullanıcı tuşa tekrar basarsa yeni numara üretiliyor (iş listesinde).

**Katmanlar**
- Router garson, service şef, model depo rafı, schema sipariş formu.
- Coin'e dokunan her şey `wallet_service.change_balance`'tan geçer. Kullanmazsan bakiye yine değişir ama defter kaydı, güvenli kontrol ve idempotency kaybolur.
- Animasyon `commit`'ten sonra yayınlanıyor. Kilit sırası (küçük id önce) deadlock'u önlüyor.

**Veritabanı**
- Model tablonun şablonu (sütun başlıkları), veritabanı içindeki satırlar.
- Hediye fiyatları `services/catalog_service.py` içindeki `GIFTS` listesinden, sunucunun ilk açılışında bir kez yazıldı (`ensure_starter_catalog`, "doluysa dokunma"). Fiyat değiştirmek için yönetim paneli ya da SQL.
- `Mapped[int]` liste değil: "bu bir veritabanı sütunu, içinde tam sayı var". Zorunlu değil (eski yöntem `Column(...)`), editörün türü bilmesini sağlıyor.
- Foreign key: başka tablodaki satırı numarasıyla göstermek. SQLite'ta varsayılan olarak kapalı, biz açıyoruz.
- SQLAlchemy Python'u SQL'e çeviren tercüman; SQL injection'dan koruyor.
- rollback: `IntegrityError` sonrası oturumu kullanmaya devam edeceğimiz için şart; diğer yerde iyi alışkanlık (oturum kapanınca zaten geri alınıyor).

**Alembic ve migration**
- Migration bir kavram: veritabanı yapısını veriyi silmeden değiştirmek. Alembic bunu yapan araç (kütüphane, framework değil).
- İki komut: `alembic revision --autogenerate -m "..."` (bilgisayarında, elle; farkı bulup yeni bir .py dosyası yazar) ve `alembic upgrade head` (sunucuda, otomatik, Dockerfile'da; dosyaları uygular).
- Dosyalar `backend/migrations/versions/`. Her dosyada `revision` (benim numaram) ve `down_revision` (benden önceki) var, zincir buradan kuruluyor. Zincirin sonu "head".
- Veritabanı hangi numarada olduğunu Alembic'in kendi `alembic_version` tablosunda tutuyor (tek satır). Bakmak için `alembic current`, `alembic history`.
- Canlıda `create_all` çalışmıyor; bilgisayarında çalışıyor (`app.db`'de `alembic_version` yok).
- Kurallar: uygulanmış bir migration dosyasına asla dokunma (numarası değişirse site açılmaz, CI bunu yakalamaz). Sunucuda elle `ALTER TABLE` yazma (ilerideki bir migration "zaten var" hatasıyla siteyi kapatır). Sunucuda dosya değiştirme: atölye (bilgisayar) → depo (GitHub) → dükkân (sunucu).
- Birden fazla değişiklikte her `revision`'dan sonra yerelde `upgrade head` yapılmalı. Bunun için Alembic'in tanıdığı ayrı bir yerel veritabanı gerekiyor (ör. `migrate.db`). İlk gerçek sütunda birlikte yapılacak.

**Ders 9: Giriş sistemi**
- Parola düz değil bcrypt hash'i olarak saklanır (`users.password_hash`). Hash tek yönlü; girişte yazılanın hash'i karşılaştırılır. bcrypt bilerek yavaş (~0,2 sn) ve tuzlu (aynı parola → farklı hash). Yavaş olduğu için `asyncio.to_thread` ile ayrı iş parçacığında çalışır.
- Olmayan kullanıcıda da sahte hash kontrol edilir (zamanlama saldırısı). Bizde kullanıcı adları zaten açık olduğu için değeri düşük; telefon/e-posta ile girişte önemli olur.
- Access token = JWT, 15 dk. İçeriği (`sub`, `type`, `iat`, `exp`) herkes okuyabilir, şifreli değil; değiştirilemez çünkü `SECRET_KEY` ile imzalı. Doğrulamak için veritabanına gidilmez (stateless).
- Ban: asıl kayıt veritabanında (`is_active=False`). Bellekteki küme açılışta (`load_bans`) ve ban anında doldurulur; her istekte yalnızca belleğe bakılır. Ban anında bütün refresh token'lar da iptal. Tek süreç → çok sunucuda Redis gerekecek (Ders 19).
- Refresh token = rastgele yazı, 30 gün, veritabanında hash'i (SHA-256) durur → iptal edilebilir. Her cihazın kendi refresh token'ı var.
- Rotation: refresh token tek kullanımlık. İptal edilmiş token tekrar gelirse o hesabın bütün oturumları kapanır → hırsız da atılır. `api.js` aynı anda gelen 401'lerde tek yenileme yapar (`refreshPromise`).
- Boşluk: gerçek kullanıcı uygulamayı hiç açmazsa hırsız yenilemeye devam edebilir; parolayı değiştirmek hepsini kapatır.

**Ders 10: WebSocket**
- HTTP: istemci sorar, sunucu cevaplar, hat kapanır. WebSocket: hat açık kalır, sunucu istediği an mesaj iter. Benzetme: HTTP = danışmaya gidip sormak, WebSocket = masada açık duran telefon. İkisi aynı anda çalışır.
- İki hat: kişisel `/ws/me` (giriş yapılıyken her ekranda açık; mesaj, bildirim; tarayıcı sadece 2 dk'da bir `ping` gönderir) ve oda `/ws/rooms/{id}` (odadayken; sohbet, hediye, koltuk, oyun, ses sinyali).
- Kimse kimseye doğrudan bağlı değil, herkes sunucuya bağlı. RoomHub "hangi odada hangi hatlar açık" listesi; `publish` hepsine aynı anda gönderir. Herkes kendi internet hızında ama aynı sırayla görür. 5 sn'de gönderilemeyenin hattı düşer, tarayıcı yeniden bağlanır, son 50 sohbet mesajı gelir (kaçan animasyon gelmez).
- Mesaj biçimi `{event, payload}`; `events.py` etiket sabitleri (`GIFT_SENT = "gift:sent"`). `room_socket.py` içindeki `while True` santral gibi etikete göre yönlendirir; `continue` = bu mesajı bırak, sıradakini bekle.
- Sunucu otoritedir: kim yazdı token'dan alınır. Hediye ve özel mesaj HTTP'den gider (net cevap, idempotency, kopuk hatta da çalışır); sunucu kaydedip sonra WebSocket'ten haber verir. Tarayıcıdan gelen `gift:sent` yok sayılır, yoksa parasız sahte hediye duyurulabilirdi. Oda sohbeti ise WebSocket'ten gelir ve yine veritabanına kaydedilir: hangi kapının seçildiği tasarım tercihi.
- Saldırgan sadece F12 değil, kendi programıyla (Python, Postman, curl) doğrudan sunucuya istek atabilir; sunucu ayırt edemez.
- Uygulama kapalıyken WebSocket da kapalı; bildirimi ancak Apple (APNs) / Google (FCM) push iletir. Bizde yok (Ders 19, mobil uygulamayla).
- Açılış sırası: dosyalar (HTTP) → token var mı (localStorage) → `/ws/me` açılır → rozet sayıları (HTTP) → ana sayfa için 5 istek aynı anda (HTTP) → sessizlik: ping + gelen haberler. Token 15 dk'da dolunca açık hat çalışmaya devam eder, ilk HTTP isteğinde yenilenir.

**Ders 11: Ses**
- TCP (WebSocket'in altı): parçalara numara verir, kopyasını saklar, alındı gelmezse işletim sistemi kendisi tekrar gönderir; alan taraf eksik parça gelene kadar bekletir, ekrana yarım mesaj hiç çıkmaz. Eksiksiz ama bekletir → mesaj için. Benzetme: kargo.
- UDP: gönder ve unut, kaybolanı atlar → ses için (saniyenin 50'de biri kaybolsa kulak fark etmez, bekleme ise gecikme biriktirir). Benzetme: canlı radyo. WebRTC = tarayıcıdaki hazır ses teknolojisi, UDP'yi kendisi kullanır; kodumuzda UDP satırı yok (`443/udp` Caddy'nin HTTP/3'ü için).
- Modem (NAT): telefon sunucuyu kendisi aradığı için cevap ona gelir (santral benzetmesi). Bizim sunucunun herkesin bildiği adresi var; telefonların yok.
- Mesh: telefonlar sesi sunucusuz, birbirine ayrı ayrı gönderir. Bedava; ama kalabalıkta tıkanır ve telefonlar birbirini zor bulur.
- STUN: sadece "dışarıdan adresim ne?" sorusunu cevaplar, ses taşımaz ("numaram ne?" servisi). Adres diğerlerine bizim oda WebSocket'inden (`voice:signal`, yalnızca mesh'te) bildirilir.
- TURN: doğrudan bağlantı kurulamazsa sesi taşır ama çoğaltmaz (boru). Bizde yok.
- SFU (Agora, LiveKit): sesi 1 kez al, herkese dağıt (dağıtım merkezi). Herkes SFU'yu aradığı için modem sorunu da yok. **Canlıda Agora.** Bizim sunucu yalnızca imzalı bilet (token, "konuşabilir mi") verir. LiveKit kendi sunucumuza kurulursa sıkı ağlar için onun TURN'ü açılmalı (kurulumda belgesinden doğrulanacak).
- Sağlayıcı `.env` `VOICE_PROVIDER` ile tek satırda değişir (sözleşme: `voice/base.py`).

**Ders 12: Coin sistemi**
- Tehlike 1, yarım iş → ya hep ya hiç: `change_balance` commit yapmaz, hediye bütün adımlardan sonra tek commit eder.
- Tehlike 2, aynı anda iki istek (race condition) → "bakiye yeterliyse düş" tek SQL komutu; veritabanı sıraya sokar. "Önce bak sonra düş" çifte harcamaya yol açar (Flexcoin 2014 bu yüzden kapandı; Poloniex 2014, Starbucks 2015).
- Tehlike 3, aynı istek iki kez → idempotency anahtarı (fiş numarası). Tuşa basınca bir kez üretilir; cevap gelmeden bağlantı koparsa aynı anahtarla tekrar denenir; sunucu cevap verdiyse (başarı/hata) anahtar atılır. Veritabanında (kullanıcı, anahtar) tekil. Örnek: Mt. Gox, Stripe'ın `Idempotency-Key` standardı.
- Defter (`transactions`): her hareket silinmeyen bir satır, hareketten sonraki bakiyeyle. Tutarlar tam sayı (float hatası).
- ACID: bölünmezlik, tutarlılık, yalıtım, kalıcılık.
- Henüz yok: gerçek ödeme (coin bedava, beta), mobilde Apple/Google ödeme + makbuz doğrulama.

**Ders 13: Güvenlik**
- Yetki ≠ kimlik. Üç tür: uygulama admini (`is_admin`), oda rolü (host > admin > vip > dinleyici; kendinle aynı/yüksek rütbeye dokunamazsın; yönetici atama ve oda kapatma yalnızca host), sahiplik (yalnızca kendi sohbetin). Numara değiştirme açığı: başkasının sohbeti istenince "bulunamadı" denir. Tuşu gizlemek güvenlik değil.
- CORS: tarayıcıya "hangi siteler benimle konuşabilir" listesi; canlıda `*` olursa sunucu açılmaz. Yalnızca tarayıcıyı bağlar; curl/Python umursamaz. Token cookie'de değil localStorage'da.
- Audit: giriş, para, ban, şikâyet, admin'in mesaj okuması, refresh token tekrar kullanımı kaydedilir; parola/token asla.
- `.env`: SECRET_KEY, DB parolası, Agora certificate; git'e girmez (`.gitignore`), gitleaks tarar; sızarsa değiştirilir (SECRET_KEY değişince herkes çıkış yapar).
- Düzeltme: giriş/kayıt uçlarında IP başına hız sınırı VAR (`core/ratelimit.py`, bellekte); diğer HTTP uçlarında genel sınır yok.
- Admin mesajları teknik olarak okuyabilir (uçtan uca şifreleme yok); sınır hukuk (KVKK/GDPR), mağaza kuralları ve güven. Sektör: yalnızca şikâyet edilen sohbet, her okuma kayıtlı. Canlıda `ADMIN_CAN_READ_MESSAGES=false`.
- Sektörde yönetim paneli: ayrı alt alan adı, şirket hesabıyla giriş (SSO) + iki adımlı doğrulama, VPN/IP kısıtı, rol bazlı yetki, her personele ayrı hesap. Bizde: `mutishow.tech/admin.html` herkese açık sayfa, veriler sunucuda `is_admin` kontrolüyle korunuyor, 2FA yok.

**Ders 14: Testler ve CI**
- Test = "şunu yaparsam şu olmalı" diyen küçük fonksiyon (`tests/` klasörü). Testleri biz yazarız; kuralı (ör. bakiye eksiye düşmez) bilen biziz.
- `pytest` başkasının yazdığı paket, `venv\Lib\site-packages` içinde. `python -m pytest` = "pytest paketini bul ve çalıştır" (`-m` = module).
- pytest adı `test_` ile başlayan dosya ve fonksiyonları kendisi bulup çağırır; parantezdeki adlara (`client`, `guest`) bakıp `conftest.py`'deki fixture'ları (hazır malzeme) verir. FastAPI'nin uç fonksiyonlarını çağırması gibi: biz yazarız, o çağırır.
- `assert` = "bu doğru olmalı"; yanlışsa hata → test kırmızı (FAILED).
- Örnek `test_launch.py`: 4. yanlış parolada 401 yerine 429 (hız sınırı); `monkeypatch` ayarı test süresince değiştirip geri koyar.
- Coverage: testler kodun yüzde kaçını çalıştırdı; bizde %90 altı kırmızı. Çalışmış olması doğru olduğu anlamına gelmez.
- CI = GitHub Actions: GitHub'ın robotu, her push'ta boş bir bilgisayar açıp `.github/workflows/ci.yml` listesini uygular. Bağlamak için ayrı ayar yok; dosyanın o klasörde olması yeter. Testler iki kez koşar (bilgisayarında + robotta); robot unutmaz ve PostgreSQL'i de dener.
- Robotun işleri iki tür: bizim testlerimiz + başkalarının yazdığı hazır kontroller: `ruff` (kod yazım hatası), `pip-audit` (paketlerde bilinen güvenlik açığı), `gitleaks` (yanlışlıkla gönderilmiş şifre), `node --check` (JS yazım hatası).
- Bizde CI ile canlıya çıkış bağlı değil: önce ✅ gör, sonra sunucuyu güncelle.
- Pratik eksik: mini projede kendi testini ve kendi `ci.yml`'ını sıfırdan yazacaksın.

**Ders 15: Sunucu türleri** (DNS/https zaten biliniyordu, Caddy Ders 1'de)
- Sunucu bir bilgisayar; "sunucu" görev adı (hizmet sunan). Veri merkezindekiler ekransız, raf tipi, çok çekirdekli (ör. AMD EPYC), çok RAM'li; ekran kartı genelde yok.
- Fiziksel sunucu (bütün ev): makinenin tamamı senin; güçlü, pahalı, disk bozulursa yedek senin sorunun.
- VPS (apartman dairesi): hypervisor (KVM) makineyi böler; RAM ve dosyalar senin, işlemci/disk paylaşılır ("gürültülü komşu"). **Bizim Hostinger sunucusu.**
- Bulut (otel + hizmetler; AWS, Google Cloud, Azure): dakikalık ödeme, anında büyüme, hazır PostgreSQL/Redis gibi hizmetler; genelde daha pahalı, fatura sürprizi olabilir.
- Kiralama otomatik: makineler önceden rafta; uzaktan kumanda kartı (IPMI/iDRAC) ile açılır, ağdan (PXE) işletim sistemi kurulur, e-postayla IP ve şifre gelir. İnsan yalnızca parça takmak/değiştirmek için gider. Colocation: kendi makineni veri merkezine koymak.
- İç içe yapı: fiziksel makine → VPS → Docker kutuları (Ders 16).

**Ders 16: Docker** (kullanıcı ayrıca eğitim videosu izleyecek)
- Docker = her şeyi kapsayan venv: programı Python'u, paketleri, Linux parçalarıyla bir kutuya koyar. Sanal makineden hafif (sunucunun Linux'unu ortak kullanır). Sunucu programları için; pencereli programlar için değil.
- Image (kalıp) = çalışmayan, değişmeyen dosyalar (`main.py` diskte). Container (kutu) = kalıptan açılmış, çalışan program (`python -m app.main` çalışıyor). Docker Hub = hazır kalıp mağazası.
- Sunucuda 3 kalıp, 3 kutu: `deploy-app` (biz, 328 MB), `postgres:16-alpine`, `caddy:2.8-alpine`. Her kutuda yalnızca kendi programı; kutular birbirine ad ile ağdan bağlanır (`@db`).
- `Dockerfile` (`/root/Muti/`): yalnızca app kalıbının tarifi, `build` sırasında satır satır çalışır. `CMD` kalıba not olarak yazılır, kutu her açılınca çalışır (`alembic upgrade head && uvicorn`).
- `docker-compose.yml` (`/root/Muti/deploy/`): kelimeler Docker'ın (`services`, `build`, `image`, `restart`, `depends_on`, `ports`, `volumes`, `healthcheck`, `logging`), adlar bizim (`app`, `db`, `db_data`), `POSTGRES_*` PostgreSQL kalıbının ayarı. Yalnızca `services` ve `image`/`build` zorunlu; gerisi yazılmazsa varsayılan (ör. `restart` yoksa çöken kutu kapalı kalır, `logging` sınırı yoksa disk dolar). `&logs`/`*logs` YAML'ın "aynısını buraya koy" özelliği. `context: ..` = bir üst klasör. `ports` yalnızca caddy'de → app ve db dışarıya kapalı.
- Volume: kutu silinince program gider, veri kalır (`/var/lib/docker/volumes/deploy_db_data/_data`; kutu içinden `/var/lib/postgresql/data` diye görünür). `docker compose down -v` veriyi siler.
- Sunucu katmanları: fiziksel makine → hypervisor → VPS (Ubuntu 24.04) → Docker (`dockerd` servisi, açılışta başlar) → 3 kutu → programlar. Açılışta Docker `restart: unless-stopped` kutuları açar: db → sağlıklı → app → caddy.
- `docker compose up -d --build`: program `docker`, `compose up` komut, `-d` arka planda, `--build` kalıbı yeniden üret. `docker` komutu arka plandaki `dockerd`'ye mesaj gönderir.
- Bizde kalıp sunucuda üretiliyor (tarif gidiyor); büyük şirketlerde CI üretip depoya koyar, sunucu hazır kalıbı indirir.

**Ders 17: Yedekleme** (kullanıcı konuyla ilgilenmedi; "ileride bakarız ya da sen ayarlarsın" dedi)
- Her gece 04:00 cron → `deploy/backup.sh` → `db` kutusunda `pg_dump` → `backups/muti-TARİH.sql.gz`, 14 gün saklanır. Çalışıyor (2026-10-27'de son 3 gece kontrol edildi).
- Yedek = `CREATE TABLE` + `COPY ... FROM stdin` altında satırların kendisi (`INSERT` değil, daha hızlı). Veri klasörü 65 MB, yedek 0,3 MB (sıkışık 0,05 MB): indeksler, sistem dosyaları ve boş alan yedekte yok, geri yüklerken yeniden kurulur.
- Eksik: yedek aynı sunucuda (3-2-1 kuralı); hiç geri yükleme denenmedi.

**Ders 18: Güncelleme akışı**
- Bilgisayar (değiştir → test → commit → push) → GitHub (sakla + CI) → sunucu (`ssh` → `git pull` → `docker compose up -d --build`). Push sunucuyu değiştirmez; `git pull` sonrası bile çalışan kutu eski koddur, yeni kalıp + yeni kutu gerekir.
- Yalnızca kalıbı değişen kutu (app) yenilenir; db ve caddy'ye dokunulmaz. Açılışta `alembic upgrade head` yeni migration'ı uygular.
- Yan etki: birkaç saniye kesinti, WebSocket kopar (tarayıcı yeniden bağlanır), bellekteki oda durumu (koltuk, sandık, PK, karaoke, oyun) sıfırlanır; coin/hesap/mesaj veritabanında, etkilenmez.
- Geri dönüş: eski commit'e `git checkout` + aynı komut; migration veritabanını değiştirdiyse dikkat.

**Ders 19: Redis, push, ödeme**
- Bellekte duranlar (`realtime/state.py`, `hub.py`, ban listesi) → ikinci app kutusu açılamaz: Ali app-1'de, Ayşe app-2'de ise mesaj karşıya gitmez, koltuklar çelişir.
- Redis = veriyi RAM'de tutan ayrı program (4. kutu olurdu). İki işi: ortak depo (koltuklar) + pub/sub. pub = publish (yayınla), sub = subscribe (abone ol); WhatsApp grubu gibi. `SUBSCRIBE room:104211` / `PUBLISH room:104211 "..."`; Redis abone olan bütün kutulara iletir, mesajı saklamaz. Kodda sözleşme hazır: `state.py` sonundaki tek satır değişecek.
- Push: telefon Apple (APNs) / Google (FCM) ile sürekli tek hat tutar; uygulama cihaz numarası (device token) alıp bize verir, bizim sunucu Apple/Google'a "şu numaraya şu mesaj" der. Bizde yok (mobil ile).
- Ödeme: mobilde dijital ürün için Apple/Google ödeme sistemi zorunlu (komisyon %15–30). Makbuz → bizim sunucu Apple/Google'a doğrular → makbuz numarası tekil (idempotency) → `change_balance`. Uygulamanın "ödedim" demesine güvenilmez; saldırgan trafiği (F12, mitmproxy) izleyip isteği kendisi atar. Şu an `POST /wallet/purchase` bedava (beta) — gerçek ödemeden önce kapatılmalı.
- Para Apple'a ödenir, Apple komisyon/vergi düşüp ayda bir şirket banka hesabına yollar (1–2 ay gecikmeli). İadede kullanıcıya Apple öder, bizim 85'imiz sonraki ödemeden düşer. Risk: coin harcanmışsa → iade bildirimiyle coin geri düşülür, elmas çekiminde bekleme süresi.
- Web'den coin satışı olur (iyzico/PayTR, Apple komisyonu yok); uygulama içinde web'e yönlendiren link Apple/Google kuralına takılır (ABD/AB'de gevşedi; Türkiye yayın zamanı kontrol).
- Elmas çekimi: talep (IBAN + kimlik, sahibi aynı mı) → elmas atomik düşer, bekleyen talep → yönetici onayı → banka toplu ödeme (başta elle), büyüyünce banka API'si/ödeme sağlayıcısı. Vergi → mali müşavir. Sektörde çoğunlukla ajansa ödenir (bizim ajans sistemi).

**Ders 20: Mobil uygulama**
- Backend aynen kalır (`/api/v1`, WebSocket, token — baştan mobile uygun tasarlandı); ekranlar yeniden yazılır. Eklenecek: push, Apple/Google makbuz doğrulama.
- Seçenekler: native (Swift + Kotlin, iki kod), React Native (JS/TS), Flutter (Dart). Öneri: **React Native + Expo** (frontend zaten JS, Agora'nın kütüphanesi var, Expo bulutta derler → iPhone için Mac gerekmez).
- Telefonda token Keychain/Keystore'da (localStorage değil), ses Agora'nın telefon kütüphanesiyle, arka planda WebSocket kapanır → push.
- Mağaza: Apple yıllık 99 $, Google tek seferlik 25 $; şirket hesabı için D-U-N-S. Google'da bireysel yeni hesapta 12 test kullanıcısı × 14 gün kapalı test şart (şirkette yok). Derle (.ipa/.aab) → panel (açıklama, ekran görüntüsü, yaş anketi, gizlilik) → inceleme (insan dener; inceleyene `demo1234` vitrin hesabı) → yayın. İlk retler normal.
- Hazır: uygulama içi hesap silme (`auth_service.delete_account`), şikâyet/engelleme/ban, oda ruletinde coin bahsi yok. Taslak hazır: kullanım şartları + gizlilik metni `frontend/legal.html` (5 köşeli parantez yer doldurulacak).
- Dikkat: şanslı hediye "loot box" sayılır → olasılıklar satın almadan önce gösterilmeli (`gift_service.LUCKY_TABLE`: %76 0×, %15 1×, %5 2×, %2,5 5×, %1 10×, %0,4 50×, %0,1 100×; frontend'de gösterildiğine dair bir şey bulunamadı). Şanstan gelen hiçbir şey elmasa/paraya dönüşmemeli (kumar). Mikrofon izni açıklaması, yaş sınırı.
- Uygulama güncellemesi incelemeden geçer ve kullanıcılar eski sürümde kalır → backend eski sürümleri bozmamalı (`/v1`, gerekirse `/v2`).

**Animasyonlar**
- Şu an emoji + CSS animasyonu (17 `@keyframes`), resim dosyası yok.
- İleride: ikonlar PNG/WebP, küçük animasyonlar Lottie/SVGA, büyük hediyeler şeffaf video (MP4 + alfa, ör. VAP). Dosyaları tasarımcı yapar, adresleri `gifts` tablosunda durur (bu da bir migration olur).

## Tekrar bakılacaklar

- **Sunucu dünyası (Ders 15):** kullanıcı boş vaktinde fiziksel sunucu, VPS ve bulutu daha derin araştıracak.
- **HTTP + WebSocket birlikte (Ders 10):** F12 → Network → WS filtresi: `me` ve `rooms/...` hatlarının Messages sekmesinde canlı mesajları izle; Fetch/XHR filtresiyle HTTP isteklerini yan yana gör.

## Derslerden çıkan iş listesi (iş gününde yapılacak)

1. **Yedekler sunucu dışına** (kullanıcı 2026-10-27'de "sen ayarlarsın" dedi: rclone + Cloudflare R2/Backblaze B2 ücretsiz katman, `backup.sh` sonuna tek satır; bir de geri yükleme denemesi) (Backblaze B2 / Cloudflare R2 / Google Drive) ve gece yedeğinin (`crontab`) gerçekten çalıştığını kontrol et. Şu an yedekler aynı VPS'te.
2. **Mock'u kaldır:** `frontend/js/mock-data.js`, `api.js` içindeki `mockApi`, `realtime.js` mock kanalı, `USE_MOCK`. (`backend/app/demo/seed.py` kalıyor.)
3. **`/docs` canlıda kapansın mı?** Karar verilecek.
4. **Para isteklerinde idempotency:** bağlantı hatasında aynı anahtarla otomatik tekrar + istek sürerken tuşu kilitle.
5. **Aktif oturumlar ekranı:** hangi cihazlardan girildiğini göster, tek tek ya da hepsinden çıkış yap (refresh token satırları zaten var).
6. **Yönetim paneli rolleri (moderatör):** şu an tek seviye `is_admin` (her şeye yetkili). Sahip / moderatör (şikâyet, ban; bakiye yok) / finans / destek gibi roller, her personele ayrı hesap. Mesaj okuma yalnızca şikâyet edilen sohbette ve audit'li. Yayından önce KVKK ve gizlilik politikası için hukukçuya danış.
7. **Yönetim paneli sertleştirme:** admin girişinde iki adımlı doğrulama (2FA), admin uçlarına ayrı/sıkı hız sınırı, isteğe bağlı Caddy ile IP kısıtı ya da ayrı alt alan adı.
8. **Gerçek ödemeden önce:** `POST /wallet/purchase` bedava kapısını kapat; Apple/Google makbuz doğrulama + makbuz numarası tekil + iade bildirimi ucu (Ders 19).
9. **Şanslı hediye olasılıklarını göster** (Apple/Google loot box kuralı) ve elmas çekimi tasarlanırken şanstan gelen kazancın paraya dönüşmediğinden emin ol (Ders 20).
10. **`frontend/legal.html` köşeli parantezlerini doldur** (5 yer; mağaza için gizlilik politikası adresi şart).

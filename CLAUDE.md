# Top Top - Sesli Sohbet ve Oyun Ekosistemi

App Store ve Google Play'de bulunan "TopTop" uygulamasına benzeyen bir ürün geliştiriyoruz: kullanıcılar sesli sohbet odalarında bir araya gelir, oda içinde eşzamanlı mini oyunlar oynar ve birbirlerine sanal hediye gönderir. Sistem yüksek eşzamanlı (high-concurrency) ve gerçek zamanlı çalışacak şekilde tasarlanır.

Referans her zaman gerçek TopTop uygulamasıdır: ekran düzeni, akışlar ve özellikler ona benzemelidir (oda listesi, oda içi koltuk/mikrofon düzeni, hediye paneli, oyun girişi, cüzdan, profil). Marka varlıkları (logo, görseller, metinler) kopyalanmaz; kendi tasarımımızı üretiriz.

## Yol Haritası

1. **Web demo (şu anki aşama)** — tarayıcıda çalışan, gösterilebilir bir sürüm. Mobil uygulama görünümünde (telefon genişliğinde, mobile-first) HTML/CSS/JS.
   - **Önce frontend:** ekran çizilir, **sonra backend:** onu besleyen API ve WebSocket uçları yazılır. (Mock veri katmanı 2026-11-04'te kaldırıldı; frontend yalnızca gerçek backend ile çalışır.)
2. **Mobil uygulama** — iOS ve Android. Aynı backend API'sini kullanır; bu yüzden API baştan mobil istemciye uygun (token tabanlı, sürümlü, stateless) tasarlanır.

## Dil Kuralı (zorunlu)

- **Kod tamamen İngilizce:** dosya/klasör adları, değişken, fonksiyon, sınıf adları, route yolları, JSON alanları, Pydantic şemaları, veritabanı tablo/kolon adları, WebSocket event adları, commit mesajları.
- **Yalnızca açıklamalar Türkçe:** kod yorumları ve docstring'ler.
- **Arayüz metinleri Türkçe:** kullanıcının ekranda gördüğü yazılar (buton, başlık, bildirim) Türkçedir; bunlar kod değil içeriktir.
- Örnek: `POST /api/v1/wallet/purchase`, `class GiftSendRequest`, kolon `coin_balance` — yorum: `# Bakiyeyi atomik olarak düşür`.
- Mevcut kodda Türkçe adlar var (`/api/jeton/satin-al`, `/kullanicilar`, `mesaj` vb.). Bunlar dokunulan her yerde İngilizceye çevrilir; yeni Türkçe ad eklenmez.

## Mevcut Durum (repodaki kod)

Yapılan her işin kaydı kök dizindeki `GECMIS.md` dosyasındadır. **Her çalışma sonunda `GECMIS.md` içindeki "Kayıtlar" bölümünün en üstüne tarihli bir kayıt eklenir** (amaç, ne yapıldı, doğrulama, açık kalanlar) **ve dosyanın başındaki "Şu an neredeyiz" özeti güncellenir.** Yeni bir oturumda bağlam için önce o dosya okunur.

- `backend/` — FastAPI + async SQLAlchemy 2.0, SQLite (`backend/app.db`, aiosqlite), PyJWT + bcrypt. Frontend'in `httpApi` sözleşmesini (`/api/v1/...`) ve oda WebSocket'ini karşılar. Katmanlı yapı; istek `routers → services → models` yolunu izler:
  - `app/main.py` — uygulama girişi, lifespan (tablo oluşturma + demo seed), CORS, router bağlama
  - `app/core/` — `config.py` (`.env` ayarları), `database.py` (engine, `SessionLocal`, `Base`, `get_db`), `security.py` (bcrypt, JWT, refresh token), `errors.py` (`AppError` ve `{code, detail}` hata biçimi), `deps.py` (`DbSession`, `CurrentUserId` — banlı kontrolü dahil, `CurrentUser`, `CurrentStaff`, `Staff("yetki", recent_auth=...)` panel yetki kontrolü), `permissions.py` (panel rolleri `admin`/`moderator`/`finance` → yetkiler), `timefmt.py`, `logs.py` (kayıt: her isteğe `X-Request-ID`, `muti.access` erişim kaydı, `muti.audit` güvenlik/para/moderasyon kaydı — `audit("olay_adi", alan=...)`; parola/token asla yazılmaz; `.env` `LOG_LEVEL`, `LOG_JSON`, `LOG_FILE`)
  - `app/games/` — oyun motorları (yalnızca kurallar: `base.py` sözleşmesi, `connect4.py`, `rps.py`, `backgammon.py` = Türk tavlası tek el + mars, başlangıç zarı, zorunlu hamle kuralı, tur içinde geri al (son hamlede sıra kendiliğinden geçer), zar sunucuda; `okey101.py` = 101 Okey 4 kişi tek el: gösterge/okey/sahte okey, 101 ile açma ya da 5 çift, işleme, yan taş kuralı, cezalar, puanlama, bot `best_partition`; `ENGINES`; çok kişilik oyunda `abandoned` = yerine bot geçecek oyuncular); yeni oyun = yeni motor
  - `app/models/` — `game.py` (`GameResult` maç × oyuncu, `GameStat` kişi × oyun + Elo puanı), `animation.py` (`Animation`: panelden yüklenen Lottie/SVGA + isteğe bağlı mp3; `gifts.animation_id`, `store_items.animation_id`), `user.py` (`User`, `Follow`, `RefreshToken`), `room.py` (`Room`, `RoomFollow`, `RoomMember` = odaya özel `admin`/`vip` rolü), `economy.py` (`Gift` — `is_lucky` şanslı hediye, `CoinPackage` — eşyalı hediye paketi alanları, `Transaction`), `store.py` (`StoreItem` kozmetik katalog, `UserItem` kimde ne var / süresi / takılı mı), `engagement.py` (`DailyCheckIn`, `TaskCounter`, `TaskClaim`, `Event`), `couple.py` (`Couple`; kullanıcıda `cp_partner_id`) — aile sistemi 2026-11-23'te kaldırıldı, `agency.py` (`Agency`, `AgencyMember`), `staff.py` (`StaffAction` personel işlem kaydı; kullanıcıda `staff_role`), `social.py` `Report` karar alanları (`resolved_by`, `action`, `resolution_note`), `music.py` (`MusicTrack` kullanıcının yüklediği şarkı), `message.py` (`Conversation`, `Message` — `kind`: text/voice/gift/call, `RoomMessage` = oda sohbetinin kalıcı kaydı, odadan silinen `deleted_at` ile işaretlenir), `call.py` (`Call` birebir ücretli arama), `media.py` (`MediaUpload` yüklenen fotoğrafın sahibi ve türü), `host.py` (`HostApplication` yayıncı başvurusu; kullanıcıda `is_host`), `agency.py` içinde `AgencySettlement` (ajansın ay sonu komisyonu) ve `AgencyEarning` (her hediyeden ajans payı), `dealer.py` (`CoinDealer` bayi stoğu, `DealerStockOrder` toptan satış kaydı), `room.py` içinde `RoomVisit` (son girilen odalar), kullanıcıda `country` (ISO kodu), `social.py` (`UserBlock`, `Report`, `Notification`, `InboxSeen` = Mesajlar kısayol rozetlerinin "en son bakıldı" anı); hepsi `models/__init__.py` içinde import edilir
  - `app/schemas/` — Pydantic istek/yanıt şemaları (alan başına bir dosya)
  - `app/services/` — iş kuralları: `auth_service` (parola değiştirme, hesap silme dahil), `user_service` (takip, arama, engelleme kontrolü), `room_service` (oda rolleri `get_role`, ses giriş bilgisi), `wallet_service` (bakiyeyi değiştiren tek yer: `change_balance`; elmas → coin çevirme, yayıncı geliri), `gift_service` (şanslı hediye çekilişi `LUCKY_TABLE`), `store_service` (mağaza: satın alma, süre uzatma, takma; `equipped_cosmetics` her kullanıcı listesine çerçeve/efekt/balon ekler), `vip_service` (VIP 2.0: üyelik satın alınır → VIP 1; VIP'ken harcanan coin = VIP puanı → seviye 1-7 `VIP_LEVELS`; ayrıcalıklar `PERKS` + `require_perk`: hazır oda teması 2, hareketli 3, kendi arka planı 4, atılmama + gizli ziyaret 5, GIF 6, özel ID + susturulmama 7; puanı `wallet_service.change_balance` yazar), `treasure_service` (oda hazine sandığı; DEMO: bellek içi), `engagement_service` (günlük giriş 7 günlük döngü, görevler `TASKS` + sayaç `record`), `couple_service` (CP teklif/kabul/iade, tek CP kuralı atomik), `leaderboard_service` (zengin/çekici/oda × gün/hafta/ay, defterden; haftalık ilk 3 ödülü `award_last_week`), `event_service` (süreli etkinlik: 5 tür, sıra + herkese açık hedef ödülü coin/eşya, panelden kurulur, bitince bir kez dağıtılır), `activity_service` (oda PK'si, birlikte izleme YouTube senkronu, karaoke sırası; DEMO: bellek içi), `admin_service` (yönetim paneli: özet, günlük finans serileri, bütün para hareketleri, şikâyet kararı, ban — anında etkili, banlı listesi bellekte/DEMO, bakiye düzeltme, VIP verme, oda kapatma, özel mesaj ve oda sohbeti okuma — DEMO: her şeyi okuyabiliyor, her okuma audit'e yazılır, katalog düzenleme, toplu duyuru), `agency_service` (ajans daveti, aylık hedef, tahmini komisyon; ödeme yok), `staff_service` (panel oturumu açma, personel rolü verme/alma, personel işlem kaydı `record`), `message_service` (yazı, sesli mesaj, sohbette hediye, arama izi; hepsi `_store_message`), `media_storage` (yüklenen dosyalar: yerel disk `MEDIA_DIR`, sözleşmeli), `media_service` (fotoğraf: tür/sihirli bayt/boyut/sıklık, sahiplik `is_own_upload`, hesap silinince silme), `host_service` (yayıncı başvurusu, 18+, panel onayı, geri alma), `agency_service.settle_month` (ay sonu komisyonu, bizim payımızdan, ay başına bir kez, yalnızca katıldıktan sonraki kazanç), `revenue_service` (yayıncı/ajans/uygulama payları: bağımsız %50, ajans yayıncısı %60 + ajans komisyonu, ajans payı her hediyede `agency_earnings`'e), `dealer_service` (coin bayileri: panel stok yükler, bayi kullanıcıya satar, günlük sınır), `live_service` (tam ekran kameralı canlı yayın: yayın odası `Room.kind="live"`, kim yayında, konuklar (sahne en fazla 6, yalnızca Agora), takipçi bildirimi; yayın PK'si `activity_service`'te kişi bazlı takımla; DEMO: bellek içi), `call_service` (birebir sesli/görüntülü arama: arayan dakika başı öder, aranan elmas kazanır; DEMO: zamanlayıcılar bellekte), `moderation_service` (rol verme, susturma, mesaj silme, koltuğa davet, oda ayarları/kapatma), `level_service` (deneyim puanı ve seviye), `notification_service` (bildirim merkezi), `social_service` (engelleme, şikâyet), `inbox_service` (Mesajlar rozetleri: son bakıştan beri yeni istek/etkinlik/ziyaretçi), `red_packet_service` (kırmızı zarf: coin odaya bırakılır, rastgele bölünür, kalan iade), `wheel_service` (şans çarkı, sunucu çeker), `game_service` (maç sonucu yazma, Elo, oyun listesi, oyun sıralaması), `animation_service` (animasyon yükleme ve denetimi: Lottie expression ve dış görsel reddi, SVGA 2.x protobuf okuma + zip bombası sınırı, mp3; başlangıç animasyonları `app/assets/animations/` — LottieFiles ücretsiz, kaynaklar `CREDITS.md`; yalnızca tablo boşken eklenir), `music_service` (şarkı yükleme + oda/yayın müziği: herkes aynı saniyeyi kendi cihazında çalar, sunucu sıradakine geçer; DEMO: oda müziği bellek içi)
  - `app/routers/` — ince HTTP katmanı: `auth`, `users`, `rooms`, `economy` (gifts/wallet/leaderboards), `store` (store/items, users/{id}/items, vip), `engagement` (rewards/checkin, tasks, couples, leaderboards, events), `activities` (rooms/{id}/activities, pk, media, karaoke), `admin` (/admin/..., `/admin/animations`, `/admin/catalog/entry-effects`, panel oturumu `X-Staff-Token` + role göre yetki; `/admin/session`, `/admin/staff`, `/admin/staff/actions`), `agency` (/agencies/me/...), `diagnostics` (tarayıcıdan gelen ses hata kaydı, `voice_client_event`), `conversations` (+ `/voice`, `/messages/{id}/media`, `/gift`), `calls` (/calls, prices, accept/decline/end/join), `media` (POST /media?kind=, herkese açık GET /media/images/{ad} ve /media/animations/{ad}), `hosts` (/hosts/me, /hosts/apply; panelde /admin/host-applications, /admin/hosts/{id}/revoke, /admin/agency-settlements, /admin/agencies/{id}/settle), `social` (notifications/reports), `content` (app-info), `music` (/music yükle/listele/sil/dosya, /rooms/{id}/music), `games` (/games, /games/{oyun}/leaderboard), `fun` (/rooms/{id}/unlock şifreli oda, /rooms/{id}/red-packets, /wheel, /users/{id}/gift-wall)
  - `app/realtime/` — `state.py` (`RoomStateStore` sözleşmesi + bellek içi uygulama: koltuk, dinleyici, odadan atılanlar, sohbet susturma, mikrofon engeli, koltuk davetleri, son 50 sohbet mesajı, çevrimiçi), `hub.py` (`RoomHub` odaya yayın + kişiyi odadan çıkarma, `UserHub` kişiye özel yayın), `events.py` (event adları, WebSocket kapanış kodları), `room_socket.py` (`/ws/rooms/{id}?token=`; sohbet, son mesajlar, oyunlar, mesh ses sinyali `voice:signal`; ağ kopmasında koltuk `SEAT_GRACE_SECONDS` tutulur, `resume=true` ile dönene güncel koltuklar gider, aynı hesap ikinci kez girince eski bağlantı 4409 ile kapanır), `user_socket.py` (`/ws/me?token=`, özel mesaj ve bildirim), `games.py` (oda içi rulet: tur durumu ve sunucunun çektiği sonuç), `play.py` (hızlı oyun: "oyuncuyla oyna" = oyun başına eşleşme sırası + puan penceresi, bot gelmez (dört kişilik oyunda 2-3 kişi `GROUP_FILL_SECONDS` bekleyince boş koltuklar bot; çıkan/süresi hep dolanın yerine bot), `play:queued` masada toplananları söyler; "botla oyna" = beklemeden bot, zorluk puana göre; maç/süre/resume, maçta iki oyuncunun sesli sohbeti; `/ws/me` üzerinden `play:*` olayları; DEMO: bellek içi), `duels.py` (iki kişilik masalar: Dört Bağla, Taş-Kağıt-Makas; hamle süresi, hükmen yenilgi; seçimler rakipten gizli)
  - `app/voice/` — sesli görüşme (WebRTC) sağlayıcı katmanı. `base.py` sözleşme (`VoiceProvider`), `mesh.py` (tarayıcılar arası doğrudan ses, sunucumuz yalnızca sinyal taşır), `livekit.py` (açık kaynak SFU; kalabalık odalar için, henüz canlı sunucuyla denenmedi), `agora.py` (ücretli bulut SFU; token kendi kodumuzla — Agora'nın resmî koduyla bayt bayt aynı; gerçek hesapla denendi, çalışıyor), `ice.py` (STUN/TURN, coturn uyumlu süreli TURN parolası). Sağlayıcı `.env` `VOICE_PROVIDER` ile seçilir; yeni sağlayıcı = yeni sınıf + frontend `js/voice/` altında aynı arayüzde istemci
  - `app/jobs.py` — dakikalık arka plan işleri (etkinlik ödülü, haftalık sıralama ödülü, kırmızı zarf iadesi); `.env` `BACKGROUND_JOBS` (testlerde kapalı)
  - `app/demo/` — `seed.py` (örnek kullanıcı/oda/hediye verisi; tüm hesapların parolası `demo1234`; panel hesapları `admin`, `moderator`, `finance`). Hazır görsel listesi yok: avatar/kapak/anı/oda kapağı yalnızca yüklenen fotoğraf
  - `tests/` — uçtan uca API/WebSocket testleri (`python -m pytest`). WebSocket testinde bağlanır bağlanmaz mesaj gönderme: önce odaya katılmayı (`chat:history`) ya da `/ws/me` kaydını (`wait_until_registered`) bekle, yoksa test ara sıra sonsuza kadar takılır
  - `.env` (git'e girmez, `SECRET_KEY` zorunlu) — örnek: `.env.example`
- `frontend/` — web demo (düz HTML/CSS/JS, ES modülleri, build adımı yok). Yalnızca gerçek backend ile çalışır; mock veri katmanı yok.
  - `index.html` — tek sayfa; `css/app.css` — tüm stiller ve tasarım değişkenleri
  - `admin.html` + `css/admin.css` + `js/admin/main.js` — masaüstü yönetim paneli (ayrı sayfa, solda menü; api.js'i kullanır; yalnızca `staff_role` olanlar, menü yetkiye göre; girişte şifre ayrıca sorulur, 15 dk hareketsizlikte kilitlenir, kritik işlemde şifre onayı). Uygulamadaki profil menüsünden açılır. Ayrı adreste çalışır (oturumlar karışmasın): canlıda `admin.<alan adı>` (ana adreste `/admin.html` ve `/api/v1/admin/*` Caddy'de kapalı), geliştirmede `http://localhost:5500/admin.html` (uygulama `127.0.0.1`); adresler `config.js` `APP_URL`/`ADMIN_URL`. Oturumların karışmamasını asıl sağlayan: panel token'larını ayrı anahtarlarda tutar (`STORAGE_KEYS`, `muti_panel_...`)
  - `js/config.js` — marka adı (`APP_NAME`, şu an "Muti"), API/WS adresleri, varsayılan avatar/kapak
  - `js/api.js` — tek veri katmanı (`api` nesnesi, her metot bir `/api/v1` ucu). 401'de token'ı kendisi yeniler (`refreshSession`), para harcayan isteklere `Idempotency-Key` ekler
  - `js/inbox.js` — kişiye özel kanalın (`/ws/me`) sahibi: okunmamış mesaj rozeti, bildirim zili rozeti, yeni mesaj/bildirim uyarısı; ekranlar `onInbox` ile abone olur
  - Geri tuşları `data-back` taşır; `app.js` önceki sayfaya döner (yoksa tuşun href'ine). `js/image-picker.js` fotoğraf seçip küçültür (EXIF silinir); `js/photo-upload.js` ortak yükleme alanı + izin paneli (profil, kapak, anı, oda kapağı). `js/screens/host-sheets.js` "Yayıncı ol" başvurusu ve Ajans tanıtımı (müşteri hizmetleri sohbeti). Yol haritası kökte `YOL_HARITASI.md`
  - `js/screens/dealer.js` bayi paneli (`#/dealer`); `js/screens/live.js` + `js/voice/live-video.js` tam ekran kameralı canlı yayın (`#/live/:id`; ses + görüntü tek kanalda, koltuk yok)
  - `js/call.js` — birebir arama katmanı (onay → çalıyor → süre/coin sayacı → kapanış); `js/voice/call-media.js` aramanın ses/kamera bağlantısı (Agora `rtc` kipi ya da mesh); `js/screens/chat.js` sohbet ekranı (saat/tarih çizgisi `js/chat-format.js`, sesli mesaj kaydı MediaRecorder, hediye `screens/gift-sheet.js` — oda ile ortak); `js/countries.js` bayrak/ülke adı/tarayıcıdan tahmin
  - `js/realtime.js` — `connectUser` (kişiye özel kanal: `message:new`, `notification:new`, `family:message`, `couple:updated`, `call:incoming` / `_accepted` / `_charged` / `_ended` / `_signal`) ve oda kanalı (`chat:message`, `chat:history`, `chat:message_deleted`, `gift:sent`, `room:seats_updated`, `room:listener_count`, `room:user_joined`, `room:user_left`, `room:roles_updated`, `room:user_kicked`, `room:chat_muted`, `room:seat_invite`, `room:updated`, `room:closed`, `room:chest_updated`, `room:chest_claimed`, `room:pk_updated`, `room:media_updated`, `room:karaoke_updated`, `game:duel_updated` / `_closed`, `voice:signal`, `game:dice_rolled`, `game:roulette_started` / `_bet_placed` / `_result`, `error`); WebSocket koparsa yeniden bağlanır
  - `js/voice/` — sesli görüşme istemcisi: `index.js` (sunucunun söylediği sağlayıcıyı yükler), `mesh.js`, `livekit.js`, `agora.js`, `speaking.js` ("kim konuşuyor" ses şiddetinden tarayıcıda hesaplanır), `retry.js` (artan aralıklı deneme). Agora koparsa `reconnect()` tek yoldan yeniden bağlar, olmazsa odada "Yeniden bağlan" tuşu çıkar. Testler `frontend/tests/` (`node --test "frontend/tests/*.test.js"`, sahte Agora)
  - `js/screens/play.js` hızlı oyun ekranı (`#/play/:oyun`: lobi (oyuncuyla / botla) → arama → maç → sonuç; maç içi mesaj `play:chat`, tavlada yatay kip: Android'de ekran kilidi, iPhone'da CSS ile 90° çevirme), `js/games/views.js` tahta çizimleri, `js/games/backgammon.js` tavla ekranı (tuşlar, durum) + `backgammon-board.js` PixiJS tahta motoru (sprite pullar, kayma, sürükle-bırak, zar atışı, yardımlı/yardımsız) + `backgammon-textures.js` (dokular canvas'ta kodla) + `sound.js` (Kenney CC0 ahşap vuruş + zar kayıtları `assets/sounds/backgammon/`, çözülemezse kodla üretilen ses); `js/games/player-sheet.js` oyuncu profil paneli (oyun ekranlarında karta dokununca; arkadaşlık isteği = takip); tavla hep yatay (sol: tahta tam ekran; sağ sütun: üstte rakip, altta ben, ortada Geri al/Ayarlar/mesaj/ses), ⚙️ Ayarlar paneli (ses, yardımlı, şikâyet, oyundan çık); `js/games/okey.js` 101 Okey ekranı (işlek taş kırmızı hedef, masaya sürükleyerek per/çift indirme ve işleme) (hep yatay, 101 salonu düzeni — referans `ornek_resim.webp`; masa `okey-board.js` PixiJS motoru (`okeyLayout` düzen, `meldPlacement` SERİ panosunda perler alt alta + sayı sütunlarına hizalı, ÇİFT panosunda çiftler; perin en sağdaki taşı sürüklenince bütün per) + `okey-textures.js` dokular (Muti moru), kurallar `okey-rules.js`; üstünde HTML katı: oyuncu kartları/süre halkası/profil, Seri-Çift Diz, Aç, mikrofon/sohbet; gösterge kendiliğinden gösterilir; ıstaka dizilimi `sessionStorage`; görünüm `ownPlayers`/`forceLandscape`, `onChat`/`onVoice` ile oyuncuları kendisi çizer); tek bekleyene 30 sn'de bir "Botlarla oynamak ister misin?" (`play.js`); `js/play-voice.js` maçta sesli sohbet (`play:voice_*`, ses `voice/call-media.js` ile; dört kişilik masada Agora/LiveKit'te grup, mesh'te yalnızca iki kişi)
  - `js/fx/` — hediye/giriş animasyonu oynatıcısı (`queue.js` öncelikli sıra, `player.js` Lottie light + SVGA, ilk gerekince CDN'den yüklenir, açılamazsa CSS; kullanıcı ayarı `muti_fx_settings`); panel sayfası `js/admin/animations.js`
  - `js/music.js` oda/yayın müziği çalar + panel (`music-sync.js` saniye hesabı); `js/share-sheet.js` paylaş (`share-link.js`); `js/screens/live-tools.js` canlı yayının Özelleştir paneli (role göre)
  - `js/red-packets.js` kırmızı zarf yığını + bırakma paneli; `js/wheel.js` şans çarkı; `ui.userName` renkli isim + rozet
  - `js/session-rules.js` — arka planda açık kalan oda/canlı yayının kuralları (aynı anda tek; sağ altta kare kısayol `#session-tile`; aramalar `call.js` içinde kendini kare pencereye küçültür)
  - `js/app.js` — hash yönlendirme (`#/home`, `#/rooms`, `#/explore`, `#/room/:id`, `#/live/:id`, `#/dealer`, `#/moments`, `#/messages`, `#/requests`, `#/visitors`, `#/chat/:id`, `#/profile/:id`, `#/my-rooms`, `#/wallet`, `#/store`, `#/vip`, `#/tasks`, `#/agency`, `#/leaderboard`, `#/events`, `#/event/:id`, `#/notifications`, `#/settings`, `#/auth`) ve beş sekmeli alt çubuk (Muti · Anılar · **Odalar** (ortadaki büyük düğme) · Mesajlar · Profil)
  - `js/screens/home.js` — Muti ana sayfası (TopTop ana sayfası örnek alındı): avatarım + bakiye (+) + mağaza · görevler, arama → günlük giriş şeridi ("Al") → Klasik oyunlar (üç sütun, 8 oyun + "Diğer oyunlar" paneli; 3'ü odada oynanır, kalanı yalnızca görsel "Yakında") → Sana Özel (havuz/vitrin odaları, geniş kartlar). `rooms.js` Odalar sekmesi, üstte Ben / Keşfet / Canlı: Keşfet = etkinlik şeridi → tür çipleri (Önerilen, Oyun, PK, ...) + ülke çipleri (Genel, 🇹🇷 ...; oda sahibinin ülkesi) → Önerilen + Genel'de Popüler (ilk 3) → satır satır oda listesi; Ben = Yayın odam + Ajans kutuları + yayıncılık kutusu + Odam (büyük kart) + son girdiğim odalar + takip ettiğim odalar; Canlı = mikrofonunda biri olan odalar, iki sütunlu kartlar (kameralı yayın henüz yok); sağ üstte günlük giriş, sıralama, arama. `my-rooms.js` yayıncı ekranı (oda aç, kazanç, oda başına takipçi/hediye, destekçiler, ajans), `moments.js` Anılar (üstte Benim / Önerilen + zil; kartta takip et (+), yaş/seviye çipleri, küçük görsel, beğeni/yorum sayıları, "Sohbet"; sağ altta yüzen + paylaş), `messages.js` (üstte dört yuvarlak kısayol: arkadaşlık isteği, etkinlik, bildirim, ziyaretçi; sohbet satırında VIP/seviye rozeti ve üç nokta: profil/engelle/şikâyet), `profile.js` Instagram düzeni (Paylaştıklarım / Hakkımda)
  - `js/screens/room-activities.js` — oda ekranına bağlanan PK çubuğu, YouTube oynatıcı (IFrame API), karaoke, oyun masaları
  - `js/screens/` — ekran başına bir modül; her biri `render(root, { params, query })` ve isteğe bağlı temizlik fonksiyonu döner
  - `assets/` — yer tutucu görseller (kapaklar picsum.photos, avatarlar randomuser.me); yayın öncesi kendi görsellerimizle değiştirilecek
  - Kozmetikler `UserOut` içinde gelir (`frame`, `entry_effect`, `chat_bubble` = CSS sınıfı adları); çerçeve CSS'i `--frame` değişkeniyle çizilir, avatar için `ui.js` `framedAvatar`
- `.github/workflows/ci.yml` — her push'ta: backend lint (ruff 0.13.0) + testler, bağımlılık güvenlik taraması (pip-audit), frontend JS testleri ve sözdizimi (`frontend/package.json` `"type": "module"` şart: yoksa `node --check` import içeren dosyadaki sözdizimi hatasını görmez), sızmış sır taraması (gitleaks, ayarı `.gitleaks.toml`). test kapsamı %90 altına düşerse kırmızı (`.coveragerc`, async kod için `concurrency = greenlet, thread` şart). CI kırmızıysa iş bitmiş sayılmaz. Yeni para/güvenlik/moderasyon işlemi eklenince `audit(...)` kaydı ve testi de eklenir
- `learning/` — kullanıcının öğrenme dersleri (projeden bağımsız; ör. `learning/websocket/`)

Yayın: `Dockerfile` (açılışta `alembic upgrade head`). VPS için `deploy/` (`docker-compose.yml` = app + PostgreSQL + Caddy otomatik https, `Caddyfile`, `server.env.example`, `backup.sh` günlük yedek; sunucuda `cd deploy && docker compose up -d --build`). `railway.json` da duruyor (Railway 2026-10-23'te kesintideydi). **Canlı:** `https://mutishow.tech` — Hostinger VPS `187.126.11.90` (`ssh root@187.126.11.90`, anahtarla), kod `/root/Muti`, sırlar `/root/Muti/deploy/.env`; güncelleme: `git push` → sunucuda `cd /root/Muti && git pull && cd deploy && docker compose up -d --build`. Model değişince `alembic revision --autogenerate -m "..."` şart, yoksa CI kırmızı. Canlı ayarları: `ENVIRONMENT=production`, `DEMO_MODE=false`, `SHOWCASE_DATA` (vitrin: örnek oda/hesaplar `demo1234`, demo yönetici yok), `FREE_COIN_PURCHASE` (beta), `ADMIN_USERNAME`/`ADMIN_PASSWORD`, `ADMIN_CAN_READ_MESSAGES=false`, `FRONTEND_DIR`.

Olmayanlar: kendi TURN sunucumuz (sıkı ağlarda ses bağlanmayabilir), LiveKit'in canlı denenmesi, Redis (oda state'i ve yayın bellek içi → tek süreç), PostgreSQL, gerçek ödeme/makbuz doğrulama, elmasların gerçek paraya çekimi, HTTP hız sınırı, uygulama kapalıyken bildirim (push), frontend dosyaları için önbellek stratejisi (build adımı yok: yayında sunucu `Cache-Control: no-cache` vermezse tarayıcı eski ve yeni JS modüllerini karıştırıp boş sayfa gösterebilir; 2026-10-19 tarayıcı denemesinde yaşandı).

## Çalıştırma

```bat
start.bat
```

Backend `http://127.0.0.1:8200` (API dokümanı: `/docs`), frontend `http://127.0.0.1:5500`. Dikkat: `start.bat` çalışan tüm `python.exe` süreçlerini öldürür.

Elle:

```bat
cd backend
venv\Scripts\activate
pip install -r requirements.txt
python -m app.main

cd frontend
python dev_server.py
```

Telefondan (aynı Wi-Fi) denemek için `backend/.env` içinde `HOST=0.0.0.0` olmalı; telefonda `http://<bilgisayarın IP'si>:5500` açılır (IP için `ipconfig`).

İlk kurulumda `backend/.env.example` dosyası `backend/.env` olarak kopyalanır ve `SECRET_KEY` doldurulur. Testler: `cd backend` → `python -m pytest`. Örnek veriyi sıfırlamak için sunucu durdurulup `backend/app.db` silinir.

## Ürün Modülleri

### A. Sesli Sohbet Odaları
- Oda listesi/keşfet, oda oluşturma, odaya katılma/ayrılma.
- Oda içi koltuk (seat) düzeni, mikrofon açma/kapama, metin sohbeti.
- Roller: `host`, `admin`, `vip`, `speaker`, `listener`.

### B. Çok Oyunculu Mini Oyunlar
- Sohbet akışını kesmeden oda içinde oynanır.
- Hamleler tüm oyuncu ve izleyicilere milisaniyeler içinde senkronize edilir.

### C. Sanal Ekonomi ve Hediyeleşme
- Gerçek parayla alınan sanal para (coin/diamond).
- Kullanıcılara ve yayıncılara anlık animasyonlu hediyeler.
- Bakiye düşme, transfer ve yayıncı geliri anlık ve hatasız (ACID).

### D. Hedef Özellikler (rakip araştırması, 2026-10-19)

TopTop, Yalla, SoulChill, Kafu, Azal ve Zimo Live'ın mağaza sayfaları ve tanıtımları incelendi. Bu uygulamaların gücü oda/sohbetten çok **kullanıcıyı geri getiren ve para harcatan sistemlerde**. Aşağıdakiler bizde henüz yok; öncelik sırasıyla:

1. **Para kazandıran (gelir) sistemleri**
   - **VIP / soylu (aristokrasi) kademeleri:** aylık abonelik (TopTop'ta "diamond" üyelik ~3,99 $ / 31 gün, iki kademe). Ayrıcalıklar: özel rozet, avatar çerçevesi, odaya giriş efekti, günlük ücretsiz coin/elmas, ayrıcalıklı oda.
   - **Mağaza (kozmetik):** avatar çerçevesi, giriş efekti ("binek/araba"), sohbet balonu, oda arka planı, profil süsü, özel/güzel ID numarası. Süreli (7/30 gün) veya kalıcı satılır.
   - **Şanslı hediye:** gönderene rastgele coin geri döner; kazanç odada duyurulur.
   - **Hazine sandığı / şans çekilişi:** odada açılan, coin kazandıran sandık.
   - **Hediye paketleri:** etkinliklere özel indirimli paketler.
2. **Kullanıcıyı geri getiren (bağlılık) sistemleri**
   - **Günlük giriş ödülü ve görevler:** günlük/haftalık görevler ("3 hediye gönder", "10 dk mikrofonda kal") → coin/deneyim ödülü.
   - **Sıralamalar:** şu an yalnızca en çok hediye gönderenler var (`/leaderboards/gifters`). Eksik: günlük/haftalık/aylık ayrımı; en çok hediye gönderen (zengin), en çok kazanan yayıncı (çekici), en iyi aile, en popüler oda.
   - ~~Aile (klan)~~: 2026-11-23'te kaldırıldı (ajans sistemi aynı ihtiyacı karşılıyor).
   - **CP (çift) sistemi:** iki kullanıcı profilde birbirine bağlanır, ortak seviye/rozet. (Araştırmada doğrulanmadı; bölge uygulamalarında yaygın olduğu biliniyor.)
   - **Etkinlikler:** süreli kampanyalar, ödüllü yarışmalar, özel hediyeler.
3. **Oda içi eğlence**
   - **Oda PK'si:** iki oda ya da iki koltuk süreli hediye yarışı yapar; canlı ilerleme çubuğu, kaybedene "ceza" aşaması.
   - **Daha çok oyun:** TopTop'ta ~16 oyun var: Ludo, Domino (Domino Battle), Carrom (Carrom Battle), UNO, Jackaro, Baloot, Tavla, Satranç, Dört Bağla, Draw & Guess (çiz-tahmin et), Mafya/Kurt Adam, Mayın Tarlası, Monopoly, şarkı tahmini, eşleştirme. Oyun masası odadaki aynı kişilerle açılır.
   - **Odada birlikte etkinlik:** şarkı söyleme (karaoke), birlikte film/video izleme, hikâye anlatma.
   - Görüntü yok, yalnızca ses (TopTop'un vurguladığı: kamera açmak gerekmez).
4. **İşletme tarafı**
   - **Ajans sistemi:** yayıncıları yöneten ajanslar; yayıncı hedefleri, maaş/gelir paylaşımı, ajans paneli.
   - **Uygulama geneli admin paneli:** şikâyet inceleme, banlama, içerik ve ekonomi yönetimi.
   - **Coin satışı:** mağaza içi paketler (TopTop: 0,99 $ – 99,99 $); bayi/top-up satış kanalları da var.

Demo öncesi önerilen sıra (gösterişli ve hızlı): giriş efekti + avatar çerçevesi + mağaza → günlük ödül + sıralama ekranı → oda PK'si. Aile, ajans, yeni oyunlar demodan sonra.

**Yapılanlar:** 1. grup (2026-10-19): mağaza (çerçeve, giriş efekti, sohbet balonu; 7/30 gün), VIP (3 kademe, coinle — DEMO; günlük ödül), şanslı hediye, hazine sandığı, hediye paketleri. 2. grup (2026-10-19): günlük giriş + görevler, sıralamalar (4 tür × 3 dönem), aile (sohbetli), CP, etkinlikler. 3. grup (2026-10-19): oda PK'si, Dört Bağla + Taş-Kağıt-Makas, birlikte izleme, karaoke sırası (Ludo/Domino/UNO gibi büyük oyunlar henüz yok). 4. grup (2026-10-19): yönetim paneli (özet, şikâyet, kullanıcı ban/bakiye, oda, ajans kurma) ve ajans sistemi. Dört grup tamam; sırada genel eksik/fazla değerlendirmesi ve canlıya çıkış yol haritası.

## Frontend Kuralları (web demo)

- Düz HTML/CSS/JS, build adımı ve framework yok; `python -m http.server` ile açılabilmeli.
- Mobile-first: tasarım telefon genişliğine göre yapılır, masaüstünde ortalanmış telefon çerçevesi içinde gösterilir.
- Backend çağrıları tek bir API katmanında toplanır (`api.js`); ekranlar `fetch` çağırmaz.
- Access token bellekte/`localStorage`'da tutulur ve `Authorization: Bearer` başlığıyla gönderilir.

## Backend Kuralları

- **API:** REST, sürümlü yol (`/api/v1/...`), kaynak adları çoğul ve İngilizce (`/rooms`, `/gifts`, `/wallet`). İstek/yanıt gövdeleri `schemas/` altında Pydantic modelleriyle tanımlanır.
- **Kimlik doğrulama:** OAuth2 Bearer + JWT, **PyJWT** kütüphanesi (FastAPI'nin güncel önerisi; `python-jose` bakımsız kaldığı için kullanılmaz). Kısa ömürlü access token + uzun ömürlü refresh token (mobil istemci için gerekli). Parolalar bcrypt ile hash'lenir. `SECRET_KEY` ve diğer sırlar `.env` üzerinden okunur, koda gömülmez.
- **Yapı:** yeni router `app/routers/` altına ve `app/main.py` içindeki `api_v1` listesine; yeni model `app/models/` altına ve `models/__init__.py` içine; şema `app/schemas/` altına. İş kuralı router'a değil `app/services/` altına yazılır; router yalnızca servisi çağırır.
- **Yorumlar:** kodu sonradan okuyacak kişi backend'e yeni; yorumlar ve docstring'ler sade Türkçe ile *neden* öyle yapıldığını anlatır, teknik terim ilk geçtiği yerde açıklanır.
- **Veritabanı:** şu an SQLite, hedef PostgreSQL. Şema ve sorgular PostgreSQL'e taşınabilir yazılır.
- **Para hareketleri:** her bakiye değişikliği tek transaction içinde ve atomik (`UPDATE ... SET coin_balance = coin_balance - :x WHERE coin_balance >= :x` veya satır kilidi). Tutarlar tamsayı, float yok. Her hareket `transactions` tablosuna değiştirilemez kayıt olarak yazılır; tekrar eden istekler için idempotency anahtarı.
- **Gerçek zamanlı:** metin sohbeti, hediye ve oyun event'leri WebSocket; ses WebRTC. Event adları `domain:action` biçiminde (`room:join`, `gift:send`, `game:move`), payload'lar şemalı. Sunucu otoritedir; istemciden gelen oyun/ekonomi verisine güvenilmez.
- **Ölçek:** oda/oyun state'i sunucu belleğinde değil Redis'te tutulur, sunucular arası yayın pub/sub ile yapılır (demo aşamasında bellek içi olabilir, arayüzü Redis'e geçişe uygun yazılır).
- **Güvenlik:** yetki kontrolleri (oda rolü, admin) her zaman sunucuda. CORS canlıda `*` olmaz.

## Çalışma Şekli

- Yüksek trafik ve gerçek zamanlı hız varsayılır; çözümler profesyonel, optimize ve güvenli olmalı.
- Sıra: önce frontend ekranı, sonra onu besleyen backend.
- Demo için alınan kısayollar (bellek içi state, SQLite) açıkça işaretlenir ki mobil/canlı aşamasında değiştirilsin.

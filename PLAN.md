# Plan: Animasyon sistemi (panelden yönetilen hediye / giriş animasyonları)

> **Durum (2026-11-24): YAPILDI** (`GECMIS.md` 2026-11-24). Onaylandı: Lottie + SVGA, başlangıç içeriği ikimiz (4 örnek benden + panelden yükleme), ses var. Önceki plan (VIP 2.0) bitti, kaydı `GECMIS.md` 2026-11-23 (7).
> Sonraki iş: oyunlar (eşleşme, rakip arama).

## Bugün ne var?
- Hediye animasyonu odada CSS: küçük hediye "patlama", büyük hediye (fiyat × adet eşiği) tam ekran emoji + konfeti. Canlı yayında ayrı, daha basit kod.
- Giriş efekti: `StoreItem.style` = CSS sınıf adı (`entry-rocket`, `entry-full-*`). Yeni efekt = kod değişikliği.
- Panelde hediye adı/fiyat değişiyor ama animasyon seçilemiyor.

## Hedef
Yeni animasyon eklemek/değiştirmek **kod yazmadan, panelden**: dosya yüklenir → önizlenir → bir hediyeye ya da giriş efektine bağlanır → odadaki herkes yeni animasyonu görür. Dosyası olmayan hediye bugünkü CSS animasyonuyla devam eder (hiçbir şey bozulmaz).

## Biçim: Lottie (öneri)
Sektörde üç biçim var: **Lottie** (JSON, vektör; web + iOS + Android resmî oynatıcı), **SVGA** (TopTop/Yalla gibi Çin kökenli uygulamalar), **VAP / şeffaf MP4** (çok ağır efektler). Lottie seçilir çünkü:
- Mobil uygulamaya geçince aynı dosya aynen çalışır (lottie-ios / lottie-android).
- Küçük (çoğu 50-500 KB), her ekranda net.
- Ücretsiz ve ticari kullanıma açık hazır animasyon çok (LottieFiles "Lottie Simple License"); After Effects ile kendimiz de üretebiliriz.
- Oynatıcı (`lottie-web`, cdnjs) yalnızca animasyon gerektiğinde yüklenir.
İleride SVGA/MP4 eklemek = `format` alanına yeni değer + oynatıcıya bir dal (sözleşme hazır).

## 1. Backend
**Tablo `animations`** (`models/animation.py`):
`id, name, format ("lottie"), file_key, sound_key (isteğe bağlı mp3), display ("fullscreen" | "banner"), duration_ms, size_bytes, is_active, created_by, created_at, updated_at`.
- `Gift.animation_id` ve `StoreItem.animation_id` (giriş efekti) → nullable FK, silinirse NULL.
- Migration.

**Dosya saklama:** `media_storage` içine `animations/<içerik hash'i>.json` ve `.mp3`. Adres içerikten üretildiği için dosya değişince adres de değişir → sunucu `Cache-Control: public, max-age=31536000, immutable` verebilir (modern "hash'li dosya adı" yöntemi; eski/yeni karışmaz).

**Yükleme denetimi** (`animation_service`):
- En fazla 2 MB JSON, ses en fazla 500 KB (mp3 sihirli bayt).
- JSON gerçekten Lottie mi: `v, fr, ip, op, w, h, layers` alanları; süre = (op-ip)/fr, en fazla 10 sn.
- **Dış adrese giden görsel yasak:** `assets[].u` http(s) ise reddedilir (yalnızca dosyanın içine gömülü base64 görseller). Böylece animasyon, izleyenin tarayıcısını yabancı bir sunucuya istek atmaya zorlayamaz.
- Ad, gösterim tipi ve süre panelden düzenlenir.

**Panel uçları** (yetki `catalog.manage`, değiştirenlerde `recent_auth`, hepsi `audit(...)` + `staff_service.record`):
- `GET /admin/animations`, `POST /admin/animations` (multipart: dosya + ses + ad + gösterim), `PATCH /admin/animations/{id}` (ad, gösterim, aktif, dosya değiştir), `DELETE /admin/animations/{id}` (bağlı hediye/eşya varsa önce uyarır; bağlar NULL'a düşer).
- `PATCH /admin/catalog/gifts/{id}` ve mağaza eşyası güncellemesine `animation_id`.
- Herkese açık: `GET /media/animations/{ad}`.

**İstemciye giden veri:** `GiftOut.animation` ve `UserOut.entry_effect.animation` = `{url, sound_url, display, duration_ms}` (yoksa `null`). `gift:sent` olayında da gelir → oda ekstra istek atmaz.

## 2. Frontend
**Ortak oynatıcı `js/fx/player.js`** (oda + canlı yayın aynı kodu kullanır, iki kopya kalkar):
- Tek sıra, öncelikli: büyük hediye > giriş efekti > küçük hediye. Sıra 20'yi aşarsa en düşük öncelikliler atılır (yoğun odada animasyon dakikalarca birikmesin).
- Kendi gönderdiğin hediye sıranın önüne geçer.
- Lottie dosyası ilk kez gerektiğinde indirilir, bellekte saklanır; oda açılınca hediye panelindeki animasyonlar boşta önceden indirilir.
- Dosya inmezse / bozuksa CSS animasyonuna düşer (oda asla boş kalmaz).
- `prefers-reduced-motion` ve Ayarlar'da yeni "Hediye animasyonları" + "Animasyon sesi" anahtarları (cihazda saklanır).
- Ses yalnızca kullanıcı sesi açıksa; tarayıcı izin vermezse sessiz oynar.
- Sekme arka plandayken oynatılmaz (sıra birikmez).

**Panel sayfası "Animasyonlar"** (`admin/main.js`):
- Kart ızgarası: canlı önizleme (Lottie oynar), ad, süre, boyut, kaç hediye/eşyada kullanıldığı.
- "Yeni animasyon": dosya seç → yüklemeden **önce** önizle → ad + gösterim (tam ekran / şerit) + isteğe bağlı ses → kaydet.
- Katalog → Hediyeler ve mağaza giriş efektlerinde "Animasyon" açılır listesi (önizlemeli).

## 3. Başlangıç içeriği
Hazır dosya yok. Seçenekler (karar senin):
- **a)** Basit 4 animasyonu kendim JSON olarak üretirim (yükselen kalpler, yıldız patlaması, dönen taç, roket) — telif sorunu yok, gösterişi orta.
- **b)** Sen LottieFiles'tan beğendiklerini indirip panelden yüklersin (lisansı "Lottie Simple License" olanlar ticari kullanımda serbest).
- Öneri: a + b birlikte; örnek veriye (a) bağlanır, sen istediğini (b) ile değiştirirsin.

## 4. Doğrulama
- Testler: yükleme denetimi (Lottie değil, çok büyük, dış adresli görsel, 10 sn üstü), yetki (moderatör yükleyemez), bağlama/silme, `gift:sent` içinde animasyon, audit kaydı. Kapsam %90 üstü.
- `node --test`: oynatıcı sırası (öncelik, sıra sınırı, CSS'e düşme).
- Tarayıcıda: panelden yükle → hediyeye bağla → iki hesapla odada gönder → animasyon görünür.
- ruff, migration, CI yeşil.

## Kararlar (2026-11-24)
1. Biçim: **Lottie + SVGA** (SVGA 1.x zip ve 2.x sıkıştırılmış protobuf; web oynatıcı `svgaplayerweb`). VAP/MP4 sonra.
2. İçerik: 4 örnek animasyonu ben üretirim + kullanıcı LottieFiles/SVGA dosyalarını panelden yükler.
3. Ses: evet, isteğe bağlı mp3; kullanıcı ayarlardan kapatır.

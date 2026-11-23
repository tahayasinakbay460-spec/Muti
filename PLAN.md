# Plan: Canlı yayında "Özelleştir" paneli, oda/yayın müziği, yönetim, paylaş, çoklu PK

> **Durum (2026-11-23):** 1-3. aşamalar yapıldı (ayrıntı `GECMIS.md`). 4. aşama da yapıldı: aynı yayına konuk (2-6 kişi) + yayın PK'si.

## Bağlam

Canlı yayında (`#/live/:id`) yalnızca sohbet, hediye ve şikâyet var. Odalarda olan yönetim (yönetici yapma,
susturma, atma) yayında kullanılamıyor, hiçbir yerde müzik yok, yayını paylaşmanın yolu yok.
Kullanıcı kararları (2026-11-23):
- **Müzik:** oda sahibi/yönetici telefonundan şarkı seçer → sunucuya yüklenir → odadaki herkes aynı anda dinler.
  Her dinleyici müziği kendi için kapatabilir ("arka plan sesi").
- **Link:** yayının/odanın linkini paylaşmak (kopyala + arkadaşa özel mesajla gönder). YouTube birlikte izleme odalarda zaten var.
- **"Yayına devam et":** arka plandan dönmek. 2026-11-23'te yapıldı, yeni iş yok.
- **PK:** iki ya da daha çok yayıncı (2 / 4 / 6), ekran bölünür. **En son aşama.**

Sunucuda hazır olanlar (yeniden yazılmaz, yayına bağlanır): `moderation_service` (rol verme `set_role`,
sohbet susturma, odadan atma, üye listesi), `activity_service` (oda PK'si, YouTube, karaoke), `media_service`
(fotoğraf yükleme: tür/sihirli bayt/boyut/sıklık kontrolü, sahiplik).

---

## 1. aşama — "Özelleştir" paneli (canlı yayın)

Yayın ekranının alt çubuğuna tek bir **Özelleştir** simgesi (⚙ / kaydırıcı simgesi). Dokununca yayının
**üstünde** alttan açılan panel (ayrı sayfa değil, yayın arkada akmaya devam eder). İçerik role göre değişir:

| Simge | Yayıncı / yönetici | İzleyici |
|---|---|---|
| Müzik | şarkı ekle, çal/duraklat/sonraki, liste | — |
| Arka plan sesi (müziği kapat/aç) | ✓ (kendi cihazında) | ✓ |
| Yayın sesi (hepsini kapat/aç) | — | ✓ (kendi cihazında) |
| Mikrofon aç/kapat · Kamerayı çevir | yayıncı | — |
| Yöneticiler (yönetici yap / yöneticilikten al) | yalnızca yayıncı | — |
| İzleyiciler (sohbette sustur / yayından at) | yayıncı + yönetici | — |
| Yayını paylaş | ✓ | ✓ |
| Şikâyet et | — | ✓ |
| Yayını bitir | yayıncı | — |

- Panel ortak bir modül olur: `frontend/js/screens/room-tools.js` (simge ızgarası + alt paneller). Canlıda
  bugünkü dağınık tuşlar (mikrofon, çevir, menü) buraya taşınır; ekranda hediye + özelleştir + bitir kalır.
- **Sesli odalarda** mevcut "Daha fazla" paneline yalnızca eklenir: Müzik, Arka plan sesi, Paylaş.
  (Odanın kendi menüsü baştan yazılmaz.)
- Yetki her zaman sunucuda: yayın odası da `Room` olduğu için mevcut rol/susturma/atma uçları kullanılır.
  Yayın odasında da çalıştıkları testle doğrulanır; kamera yayını olan odaya özgü bir engel varsa düzeltilir.
  Yayından atılan kişinin görüntü bağlantısı da kesilir (Agora token'ı yenilenmez, kanal ayrılır).

## 2. aşama — Müzik (odalar + canlı yayın)

**Nasıl çalışır:** Ses yayına karıştırılmaz. Sunucu yalnızca "hangi şarkı, hangi saniyede, çalıyor mu"
bilgisini tutar ve yayınlar; her cihaz şarkıyı kendisi indirip aynı saniyeden çalar (YouTube birlikte izleme
ile aynı mantık). Neden: dinleyici müziği tek başına kapatabilir, ses kalitesi mikrofona bağlı kalmaz,
mesh ve Agora'da aynı çalışır.

Backend:
- `POST /api/v1/media?kind=music` — ses dosyası yükleme (mp3 / m4a / ogg; sihirli bayt kontrolü; en fazla
  15 MB; kişi başı sıklık sınırı). `MediaUpload` tablosu aynen (yeni `kind`), dosyalar `music/` altında.
  `GET /api/v1/media/music/{ad}` (tahmin edilemez ad). Kişi başı en fazla 30 şarkı.
- `GET /api/v1/music/mine` (şarkılarım), `DELETE /api/v1/music/{id}`.
- Oda müziği (bellek içi, DEMO — PK/YouTube ile aynı not): `PUT /rooms/{id}/music` (şarkı listesini
  çalmaya başla), `POST /rooms/{id}/music/control` (`pause` / `resume` / `next` / `seek`),
  `DELETE /rooms/{id}/music`. Yetki: oda sahibi + oda yöneticisi; yalnızca **kendi yüklediği** şarkıyı çalabilir.
  Event: `room:music_updated`. `GET /rooms/{id}/activities` cevabına `music` eklenir (geç girenler için).
- `audit("music_uploaded" / "music_deleted")`. Hesap silinince şarkılar da silinir (fotoğraflardaki gibi).
- Alembic migration gerekirse (yeni kolon/tablo olursa).

Frontend:
- `js/music.js` — tek `<audio>`; sunucu saatine göre doğru saniyeye gider, sapma 1 sn'yi geçerse düzeltir;
  arka plandaki oda/yayın kısayoluna geçince de çalmaya devam eder. "Arka plan sesi" tercihi cihazda saklanır.
  Telefonun duraklatmasına karşı `voice/playback.js` koruması kullanılır.
- Müzik paneli: şarkı ekle (dosya seç → yükle), şarkılarım listesi, çal/duraklat/sonraki, ilerleme çubuğu.
- Odada / yayında üstte küçük "♪ Şarkı adı" şeridi.

Not: Telif — kullanıcının yüklediği şarkı. Yönetim panelinden şikâyetle kaldırılabilmesi sonraki iş olarak `YOL_HARITASI.md`'ye yazılır.

## 3. aşama — Paylaş

- Panelde **Paylaş**: (1) linki kopyala (`APP_URL/#/live/:id` ya da `#/room/:id`), (2) telefonun paylaş
  menüsü (`navigator.share`, varsa), (3) arkadaşlarıma gönder: takip ettiklerim/sohbetlerim listesi →
  seçilen kişilere özel mesaj olarak gider.
- Sohbette uygulama içi linkler (`#/live/..`, `#/room/..`) tıklanabilir kart olarak görünür
  ("🔴 X canlı yayında — Katıl"). Yeni mesaj türü gerekmez; metindeki link tanınır.

## 4. aşama — Çoklu yayıncı PK (2 / 4 / 6 kişi) — EN SON

Ayrı plan yazılacak; ana fikir: PK başlayınca katılan yayıncılar ortak bir Agora kanalına "host" olarak girer,
her yayının izleyicileri o kanalı izler; ekran 2 / 4 / 6 parçaya bölünür; her parçanın altında hediye puanı,
süre sonunda kazanan. Mesh'te 6 kişilik görüntü telefonu zorlar → PK yalnızca Agora ile açılır.
Davet / kabul / reddet, süre, hediye puanlarının yayına göre sayılması, erken ayrılma kuralları o planda.

---

## Doğrulama (her aşamada)

- Backend: `python -m pytest` (yeni testler: müzik yükleme — yanlış tür/boyut/başkasının şarkısı reddedilir,
  yetkisiz kontrol reddedilir, `room:music_updated` yayını; yayın odasında rol/susturma/atma; paylaşım
  linki mesajı), ruff, kapsam %90.
- Frontend: `node --test` (müzik saniye hesabı / sapma düzeltme saf fonksiyon olarak test edilir), `node --check`.
- Tarayıcı denemesi: kullanıcı telefonda dener (token tasarrufu için benim tarafımda yalnızca gerekirse).
- `GECMIS.md` kaydı + CLAUDE.md yapı açıklaması.

## Sıra

1 → 2 → 3 her biri ayrı teslim (her aşama sonunda kısa rapor, sen denersin). 4 en son, ayrı plan.

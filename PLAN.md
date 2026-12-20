# Plan: Etkinlikler → Coin satışı → Animasyonlar (2026-12-20, ONAY BEKLİYOR)

**Sıra değişti (kullanıcı kararı):** önce ekonomi eksikleri (yapıldı, bkz. `GECMIS.md` 2026-12-20 (2)), animasyonlar en sona kaldı.

Kullanıcı: "animasyonlar hiç hoşuma gitmiyor; sonra etkinlikler; hepsini çok güzelleştirmemiz gerekiyor; ardından coin paketleri, Apple Store'dan geçecek şekilde."

## 1. Animasyonlar
**Bugün:** 15 hediyeye LottieFiles'tan alınmış, birbirine uymayan düz (2D) çizimler. Her biri ayrı tarzda, çoğunda ses yok, ekranda ortada dönüp kayboluyor. Hediye panelinde emoji görünüyor.

**Hedef:** hepsi aynı elden çıkmış, gerçek 3D, ışıklı, sesli.
1. **Üretim:** kendi 3D sahnelerimiz (`tools/game-art` hattı, three.js). Her hediye kısa bir sahne: giriş → gösteri → çıkış. Telif derdi yok.
2. **Biçim:** saydam video (renk + saydamlık yan yana tek MP4, WebGL ile birleştirilir). Canlı yayın uygulamalarının kullandığı yöntem; telefonda 3D hesap yapmaz, iPhone ve Android'de aynı görünür. Panelden yüklenebilen yeni biçim olur (Lottie ve SVGA da kalır). Tek ek araç: bilgisayara ffmpeg.
3. **Üç kademe:** ucuz hediye (10-99) gönderenden alana uçan 3D ikon + kombo sayacı; orta (299-2.999) yarım ekran sahne; büyük (5.999+) tam ekran sahne, ses, ekran titremesi, odada duyuru şeridi.
4. **Hediye paneli ikonları:** emoji yerine aynı 3D modellerin görselleri.
5. **Giriş efektleri** (araba, roket, taç, ejderha) aynı hatla; mağazada gerçek önizleme.
6. Ekran geçişleri ve küçük hareketler (kart, düğme, sekme, coin sayacı) ortak bir hareket diliyle.

**Sıra:** önce 3 örnek (Gül, Spor Araba, Şato), kullanıcı beğenirse kalan 12 hediye ve giriş efektleri. Beğenmezse dışarıdan hazır 3D paket alınır; biçim ve oynatıcı yine işe yarar.

## 2. Etkinlikler
**Bugün:** sunucu tarafı iyi (5 tür, ödül, herkese açık hedef, otomatik dağıtım). Görünüm zayıf: emoji + düz liste.
1. Etkinlik başına tema (renk, 3D afiş), canlı geri sayım, ilk üç için kürsü, "üsttekine X coin kaldı" satırı.
2. Hedef: tek çubuk yerine basamaklı ödül yolu.
3. Odada küçük etkinlik şeridi (sıram, kalan süre); bitince kazananlar ekranı.
4. Panelde hazır şablonlar (Hafta sonu yarışı, Gül etkinliği, Yılbaşı...) ve afiş yükleme. İlk şablon: Yılbaşı.

## 3. Coin satışı (App Store)
**Bugün:** gerçek ödeme yok; canlıda paketler "Ücretsiz (beta)". Yalnızca web sitesi var, App Store'a girecek uygulama henüz yok.

**Bizim yapacağımız:**
1. Yeni coin ekranı: 3D coin yığınları, ilk alım bonusu, paket vurgusu. Fiyatı iPhone'da Apple verir (elle yazılan ₺ değil).
2. `app/payments/` sözleşmesi: `apple`, `google`, `web`, `free` sağlayıcıları; `.env` ile seçilir. Her paketin mağaza ürün kimliği.
3. Apple akışı: satın al → imzalı işlemi sunucuya gönder → sunucu doğrular → coin ekler. Aynı işlem numarası ikinci kez coin vermez. Apple'ın iade bildirimi gelince coin geri alınır. Hepsi `audit` kaydı ve testle.

**Apple'ın kuralları (App Store Review Guidelines, 16 Ekim 2026 sürümü) ve bizde değişecekler:**
| Kural | Bizde yapılacak |
|---|---|
| 3.1.1 dijital coin yalnızca Apple ödemesiyle | iPhone uygulamasında bayi listesi ve bayi paneli gizlenir |
| 3.1.1 satın alınan coin'in süresi dolamaz | Süre koymuyoruz, böyle kalacak |
| 3.1.1 rastgele ödülde olasılık, satın almadan önce gösterilir | Şanslı hediye, şans çarkı ve sandıkta oran tablosu |
| 5.3.3 coin gerçek parayla oynanan kumarda kullanılamaz | Elması paraya çekme + şans oyunu aynı zincirde olmamalı; çekim açılmadan hukuki görüş |
| 1.2 kullanıcı içeriği: filtre, şikâyet, engelleme, iletişim bilgisi | Şikâyet ve engelleme var; kelime/görsel filtresi ve iletişim bilgisi denetlenecek |
| 1.2 rastgele/anonim sohbet uygulaması kaldırılabilir | Uygulama "rastgele eşleşme" diye tanıtılmayacak |
| 4.2 paketlenmiş web sitesi kabul edilmez | Gerçek mobil uygulama gerekir |
| 5.1.1(v) uygulama içinden hesap silme | Var |
| 4.8 Google vb. ile giriş varsa gizlilik dostu ikinci seçenek | Eklersek Apple ile giriş de eklenecek |

**Kullanıcının yapacağı:** Apple Developer hesabı, ücretli uygulama sözleşmesi + banka/vergi bilgisi, ürünlerin App Store Connect'te açılması. Derleme için Mac ya da bulut derleme.

**Sınır:** Apple'ın onayı garanti edilemez; plan bilinen ret sebeplerini kapatır.

---

# Plan: Profil, Instagram havası (2026-12-14)

Müşteri panel görünümünü beğenmedi. Profil sekmesi ve başkasının profili tek ekran, Instagram düzeni, turkuaz-siyah tema (yapıldı, canlıda; ayrıntı GECMIS.md). Kalan: telefonda bakılması.

---

# Plan: Oyunları güzelleştirme (2026-12-13)

1. Bütün oyunların giriş ekranı: turkuaz-siyah tema, 3D görsel, kabartmalı tuşlar (yapıldı, yerelde).
2. Ludo masası: yeni tahta, akıcı hareket, 3D zar (yapıldı, yerelde).
3. Okey: masa kalır, küçük değişiklikler (kullanıcıyla konuşulacak).
4. Bilardo: dik masa, yeni fizik, süre sayacı, kalan toplar, güç kutusu (yapıldı, yerelde).
   Batak: bilardo gibi kalın çerçeveli turkuaz-siyah masa, plakalar, temaya uygun tuşlar (yapıldı, 2026-12-14). Bütün oyunlar turkuaz-siyah olacak, kahverengi yok (kullanıcı kararı).
   Okey, Kelime (tek kişilik bulmaca) aynı temada (yapıldı, 2026-12-14). Tavla klasik ahşap kalır, yalnızca arka planı Muti (kullanıcı kararı).
   Kalan masalar: Dört Bağla, Taş-Kağıt-Makas.
5. Karar bekleyen: bahis, özel masa (Oluştur / Ara).

---

# Plan: Profil sekmesi → "Ben" sayfası (2026-12-09)

Kullanıcı kararları: alt çubuktaki Profil'e basınca vitrin profil değil, sesli sohbet uygulamalarındaki gibi düzenli bir "Ben" sayfası açılsın. Başkasının profili (`#/profile/:id`) olduğu gibi kalır. Kendi sayfamda seviye / ülke / yaş / "kaç gündür Muti'de" / biyografi GEREKSİZ (kullanıcı ekran görüntüsüyle söyledi). Coin/elmas büyük kartları yok (kullanıcı: tekrar etmesin). Üst: renkli kart. Menü: 4'lü 3D ikon ızgarası. Ekler: VIP afişi, günlük giriş hatırlatıcı, CP mini kartı.

Yeni ekran `frontend/js/screens/me.js`, `#/profile` (sekme) bunu açar; `#/profile/:id` (kendi id'm dahil) bugünkü profil.
1. **Üst kart** (turkuaz-lacivert degrade): avatar (çerçevesiyle), ad + onay işareti, `ID 102938` kopyala; sağda "Profilim ›" → `#/profile/<id>` (herkesin gördüğü). Sağ üstte ⚙ Ayarlar.
2. **Sayılar** tek sırada: Takip · Takipçi · Ziyaretçi · Arkadaş (dokununca ilgili liste).
3. **Günlük giriş şeridi** yalnızca bugünkü ödül alınmadıysa: "🎁 Bugünün ödülü: 30 coin · Al".
4. **VIP afişi** (altın): VIP'sen "VIP 3 · bir sonrakine 1.240 puan" + çubuk; değilsen "VIP ol · ayrıcalıkları gör".
5. **CP mini satırı** yalnızca CP varsa: iki küçük avatar + kalp, "Ada ile 11 gündür · CP Lv.5" ›; teklif varsa "💍 1 CP teklifi".
6. **Menü ızgarası** (4 sütun, 3D ikon + ad, gerekiyorsa küçük sayı): Cüzdan (bakiye küçük yazı) · Mağaza · Görevler · Yayın odam · Ajans · Sıralama · Etkinlikler · Anılarım (+ yayıncıysa / bayi ise ilgili kutu).
7. **Alt satırlar**: Ayarlar · Yönetim paneli (personelse) · Çıkış.

Eksik 3D ikonlar aynı kaynaktan (3dicons CC0). Doğrulama: e2e (Ben sayfası öğeleri, "Profilim" geçişi), frontend testleri, ekran görüntüsü → onay → yayın (ayrı onayla).

---

# Plan: Profil + CP, Anılar, Mesajlar arayüzü (2026-12-09)

Kullanıcı kararları: profilde avatar solda kalsın; Hediye duvarı, Kozmetik vitrini, Şu an odada, Rozetler olsun ama göze sokulmasın, TopTop gibi aşağıda sekmelerde dursun; CP kalsın, para kazandırdığı için güzel entegre edilsin. Yayın: Ben/Canlı dahil hepsi bitince birlikte.

## 1. Profil (`profile.js`, `app.css`)
- Üst: kapak (biraz kısa, alta doğru zemine eriyen), solda çerçeveli avatar; kişi bir odadaysa avatarın çevresinde canlı halka + altında "Odada" hapı (dokununca odaya girer). Sağda cam kartta Takipçi · Takip · Ziyaretçi.
- Ad + onay + yayıncı; tek sıra çipler: Lv, VIP, bayrak, yaş; ID kopyala. Biyografi.
- Tuşlar: kendimde Profili düzenle + Anı paylaş; başkasında Takip et (turkuaz dolu) · Mesaj · 🎁 Hediye.
- Kendimde kısayollar 3D ikonlu ince kartlar (VIP, Cüzdan + bakiye, Mağaza, Görevler).
- **CP kartı** (aşağıda) .
- Yapışkan sekmeler (aşağı kayınca üste yapışır): **Anılar · Hediyeler · Vitrin · Rozetler · Hakkında**.
  - Hediyeler: hediye duvarı ızgarası (ikon + adet) + "En çok gönderenler" ilk 3.
  - Vitrin: taktığı çerçeve / giriş efekti / sohbet balonu / rozet büyük önizleme kartları, altında sahip oldukları (kendimdeyse dokununca tak/çıkar, "Mağaza" kartı).
  - Rozetler: seviye ilerleme çubuğu + rozetler + başarılar (kilitli olanlar gri).
  - Hakkında: istatistikler + bilgiler.

## 2. CP entegrasyonu
- Profilde pembe-mor degradeli **CP kartı**: iki avatar yan yana, ortada atan kalp, "12 gündür CP", **sevgi puanı** (birbirine gönderdikleri hediyeler) ve buna göre **CP seviyesi** (ör. 1-5, çubukla bir sonrakine kalan).
- Başkasının profilinde CP'si yoksa ve ben de boştaysam: boş koltuklu kart "💍 CP teklif et · 520 coin" (menüye gömülü olmaktan çıkar).
- Gelen teklif: profilde büyük kutu yerine CP kartının üstünde küçük "💍 2 CP teklifi" şeridi → panel açılır (Kabul / Reddet). Teklif bildirimi zaten bildirimlere gidiyor mu kontrol edilip yoksa eklenir.
- Backend: herkese açık `GET /users/{id}/couple` (eş, kaç gündür, sevgi puanı, seviye); CP seviye eşikleri `couple_service`'te; test.

## 3. "Şu an odada" ve en çok gönderenler (backend)
- Profil ekstralarına `current_room` (oda id, ad, kapak): kişi bir odada dinleyiciyse. Oda durumu deposuna "kim hangi odada" eşlemesi eklenir (DEMO: bellek içi; Redis'e geçişe uygun arayüzle). VIP 5 "gizli ziyaret" açıksa gösterilmez.
- Hediye duvarına "en çok gönderen ilk 3 kişi" (defterden).

## 4. Anılar (`moments.js`)
- Kart: avatar, ad, cinsiyet/yaş + Lv çipleri, sağ üstte zaman; takip et küçük "+ Takip" hapı.
- Fotoğraf tam genişlik (tek fotoğraf 4:5, çok fotoğraf 2'li/3'lü ızgara), köşeler yuvarlak.
- Alt şerit: ❤ (dokununca büyüyüp atan kalp animasyonu), 💬 yorum, Sohbet hapı.
- "Paylaş" yüzen tuşu temanın turkuaz degradesine.

## 5. Mesajlar (`messages.js`)
- Üstte arama kutusu; altında "Çevrimiçi" yuvarlak avatar şeridi (yeşil nokta, dokununca sohbet).
- Dört kısayol 3D ikonlu (3dicons CC0, eksikler indirilir).
- Sohbet satırları: daha sade (rozetler küçük), okunmamışta ad kalın + turkuaz sayaç; boş ekran 3D sohbet ikonu.

Doğrulama: backend testleri (CP, current_room, en çok gönderenler), frontend testleri, e2e (profil sekmeleri, CP teklif paneli, Anılar, Mesajlar), örnek veriyle ekran görüntüleri → kullanıcı onayı → hepsi birlikte commit + yayın (ayrı onayla).

---

# Plan: Odalar → Ben ve Canlı sekmeleri (2026-12-09)

Kullanıcı kararları: Ben sadeleşsin; ikonlar 3D (3dicons, CC0); Canlı yalnızca kameralı yayın; iki sütun dik kart.

**Ben sekmesi** (`rooms.js` `mineView`, `app.css`):
1. En üstte büyük "Odam" kartı (kapak + oda adı, ID, dinleyici / takipçi / 💎, "Odama gir"). Odası yoksa aynı boyda "Kendi odanı aç" kartı.
2. Altında tek satır kısayollar, 3D ikonlu: Yayın odam (kazanç) · Ajans · Yayıncı ol (başvuru durumu). Eski iki büyük kutu ve ayrı yayıncı kutusu kalkar.
3. "Son girdiklerim / Takip ettiklerim" iki yazı sekmesi; odalar Keşfet'teki gibi satır satır (`roomRow`).
4. 3D ikonlar: mic, video-camera, building/briefcase vb. → `assets/icons3d/` (160 px WebP, `CREDITS.md`'ye eklenir).

**Canlı sekmesi**:
1. Backend `room_service._live_room_ids`: yalnızca yayında olan kameralı yayınlar (sesli odalar çıkar); test güncellenir.
2. Kart: yayıncının profil fotoğrafı kartı kaplar (dik 3:4), üstte kırmızı CANLI rozeti + ses dalgası, sağ üstte 👁 izleyici sayısı, altta karartma üstünde ad + bayrak + yayın başlığı, PK varsa PK rozeti. Fotoğrafı yoksa kapak, o da yoksa baş harfli renkli zemin.
3. "Canlı yayın aç" tuşu kalır, kartlarla uyumlu yeni görünüm.
4. Boşken: güzel bir boş ekran (3D kamera ikonu + "Şu an yayında kimse yok" + Yayın aç).

Doğrulama: backend testleri, frontend testleri, e2e, tarayıcıda telefon boyutunda ekran görüntüsü → kullanıcı onayı → commit/yayın (ayrıca onayla).

---

# Plan: Arayüz yenileme (2026-12-05'ten itibaren)

Hedef: yayınlanacak ürün; arayüz "doğal" ve kaliteli. Yalnızca ücretsiz, ticari kullanıma açık görseller (tercihen CC0 / kamu malı).
Yöntem (Batak'ta denendi): örnekle yan yana ekran görüntüsü → değişiklik → önce/sonra → kullanıcı onayı → e2e testi.

Sıra (kullanıcı onayladı 1. adımı):
1. **Oyunlar** — Batak bitti (gerçek kartlar, ⚙ Ayarlar, plakamın yanında sohbet/mikrofon, ihale şeridi).
   - Ludo, Kelime, Bilardo: üst şerit → sağ üstte ⚙ Ayarlar (ses / şikâyet / oyundan çık), sohbet + mikrofon benim kartımın yanında (`table-kit.js` `settingsButton`, `seatActions`, `openTableSettings`).
   - Tavla: **az dokun** (kullanıcı kaliteli buluyor). Yalnızca Geri al ile Ayarlar yan yana durmasın; ses ve mesaj tuşları daha belirgin/güzel.
   - Okey: **hiçbir şey silinmez** (kullanıcı uyarısı).
2. Oda içi ekranı (koltuklar, mikrofon, sohbet, hediye paneli, giriş efektleri) — kullanıcıdan referans ekran görüntüsü beklenir.
3. Ana sayfa + Odalar sekmesi.
4. Profil, mesajlar, cüzdan/mağaza, VIP.
5. Animasyonlar (LottieFiles ücretsiz): hediye, giriş, kazandın, geçişler.
Sonra: ekonomi.

---

# (Tamamlandı) Plan: Ludo, İhaleli Batak, Kelime Yarışı, 8 Top Bilardo

## Bağlam
Kullanıcı uygulamayı bitirmek istiyor; bugün dört yeni hızlı oyun: Batak, Ludo, Bilardo, Kelime eşleştirme.
Örnek resimler kökte: `batak_ornekresim.webp`, `ludo_ornek.webp`, `bilardo.jpg`, `kelime_eşleştirme.webp`.
Hepsi tavla/101 kadar özenli olacak (PixiJS tahta, kodla çizilen dokular, sesler, bot, süre, sohbet/ses, profil).
Kararlar (kullanıcı cevapladı): Kelime = 2 kişilik yarış (aynı bulmaca, kelimeyi ilk bulan alır, bot var);
Batak = İhaleli, tekli, 4 kişi; Bilardo = 8 top, 2 kişi, fizik sunucuda.
Şans: bütün oyunlarda yalnızca işletim sisteminin şifreleme kalitesindeki kaynağı (`secrets.SystemRandom`).

## Ortak altyapı (ilk iş)
- **Şans:** `app/realtime/play.py:127` zaten `random.SystemRandom()`; `okey101.py:578` `random.Random()` → `SystemRandom`. Yeni motorlar `rng` parametresini kullanır, `on_timeout` içinde kendi `SystemRandom`'u. Test: motor dosyalarında `random.Random(` / `random.randint` doğrudan kullanılmadığını tarayan küçük test.
- **Değişken koltuk sayısı:** `base.py`'ye `seats(options) -> int` (varsayılan `self.players`); `play.py` `_try_match`/`_start`/`payload` `engine.players` yerine bunu kullanır (Ludo 2/4).
- **Ses:** `js/games/sound.js` set başına yol alacak şekilde genelleşir (`createSoundSet(base, files)`); tavla bozulmaz. Kaynak: Kenney CC0 (Casino Audio: kart karıştırma/koyma/kaydırma, zar; Interface Sounds: kelime oyunu); bilardo top çarpışması/cebe düşme için CC0 kayıt (freesound CC0) bulunur, bulunamazsa Web Audio ile üretilir. Lisans dosyaları ses klasörüne.
- **Ana sayfa:** `home.js` GAMES'e `batak`, `wordconnect` eklenir; `ludo`, `billiards` `quick: true`. Ön sekiz: Dört Bağla, TKM, Ludo, 101 Okey, Tavla, Batak, Bilardo, Kelime; Rulet/Domino/UNO "Diğer oyunlar"a.
- Her oyun = `backend/app/games/<id>.py` + `ENGINES` + `tests/test_<id>.py`; `frontend/js/games/<id>.js` (görünüm, `ownPlayers: true`) + `<id>-board.js` (PixiJS) + `<id>-textures.js` + `<id>-rules.js` (+ `frontend/tests/<id>-rules.test.js`), `views.js` kaydı, `app.css` kendi öneki.

## 1. Ludo (`ludo`) — dik ekran
- Kurallar: 2 ya da 4 kişi (lobide seçim), eksik koltuk bot. Zarı sunucu atar; 6 ile çıkış, 6'da tekrar atış, üst üste üç 6 → sıra geçer; yeme → yenen eve döner, yiyene ek atış; güvenli kareler (çıkış kareleri + yıldızlar); eve tam sayıyla giriş; ilk 4 taşını eve sokan kazanır. Oynanacak taş yoksa sıra kendiliğinden geçer; tek seçenek varsa kendiliğinden oynar.
- Süre/bot: okey gibi süre dolunca otomatik oynama, 3 kez → bot. Bot: yeme > eve girme > güvenliye kaçma > çıkış > en ilerdeki.
- Ekran (örnek resim): mor desenli zemin, dört renkli köşe evleri, beyaz yuvarlak kareler, renkli ev yolları, ortada dört renkli üçgen; taşlar kendi tasarımımız (piyon), oynanabilenler parlar, kare kare zıplayarak gider; köşelerde oyuncu kartı + süre halkası, zar kutusu sıradakinin yanında. Sesler: zar (var), taş adımı, yeme, eve giriş.

## 2. İhaleli Batak (`batak`) — dik ekran
- Kurallar: 52 kart, 4 kişi, 13'er kart. İhale sırayla (en az 5, en fazla 13, pas); herkes pas derse dağıtan 5'ten almak zorunda. İhaleyi alan kozu seçer ve ilk kartı atar. Renge uymak zorunlu, uyarken yükseltmek zorunlu, renk yoksa koz atmak zorunlu (koz varsa yükseltmek), koz "kırılmadan" kozla açılamaz. 13 el.
- Puan: ihaleci tutturursa aldığı el kadar +, tutturamazsa −ihale; diğerleri aldığı el kadar +, hiç el almayan −ihale (batma). Lobide "Kısa (3 el)" / "Uzun (7 el)"; en çok puan kazanır.
- Bot: ihaleyi el gücüne göre tahmin eder, kuralları uygulayıp kazanan/en düşük kartı seçer. Süre dolunca otomatik oynama, 3 kez → bot.
- Ekran (örnek): yeşil keçe, altta benim kartlarım iki sıra yelpaze (oynanabilir olanlar yukarıda, diğerleri sönük), ortada atılan dört kart, üç rakip avatar + kart sırtı + aldığı el/ihale rozeti, sağ üstte koz ve ihale, ihale paneli (5…13, pas), koz seçimi, el sonu puan tablosu. Kart yüzleri kodla çizilir. Sesler: karıştırma, dağıtma, kart koyma, eli toplama.

## 3. Kelime yarışı (`wordconnect`) — dik ekran
- Sözlük: Zemberek kök sözlüğü (Apache 2.0) sık kelime listesiyle süzülür, kaba/argo kelimeler çıkarılır → `backend/app/games/data/words_tr.txt`. Bulmaca üretici: 5-7 harfli kök kelime → harflerinden çıkan 3+ harfli kelimeler → 5-8 kelimelik çapraz bulmaca yerleşimi (sunucuda, `rng` ile).
- Oyun: iki oyuncu aynı anda oynar (`to_move` iki koltuk). Kelime bulmacadaysa ilk bulan alır (harf sayısı kadar puan, kutular onun renginde), bulmacada olmayan geçerli kelime bonus +1. Bulmaca bitince ya da 3 dk dolunca çok puanlı kazanır. Çarkı karıştır, ipucu yok (yarış adil kalsın). Bot seviyesine göre aralıklarla kelime bulur.
- Ekran (örnek): manzara gradyanı, üstte bulmaca ızgarası, altta harf çarkı; harfler parmakla sürüklenip birleştirilir (çizgi), yazılan kelime çarkın üstünde. Üstte iki oyuncu + puan + süre. Sesler: harf seçme (artan ton), doğru, yanlış, rakip buldu.

## 4. 8 Top Bilardo (`billiards`) — hep yatay
- Fizik sunucuda (`games/billiards_physics.py`, saf Python, sabit adım): toplar daire, bant çarpışması, cepler, sürtünme, yuvarlanma; vuruş = açı + güç + falso (üst/alt/yan). Sunucu vuruşu hesaplar, kare kare top konumlarını (30 fps, tamsayıya yuvarlanmış) gönderir; iki istemci aynı kayıttan oynatır → kayma/hile yok.
- Kurallar: açılış, masa açık, ilk düzgün sokuşta grup (düz/çizgili), faul (beyaz cebe, önce yanlış topa vurma, hiç topa vurmama, temas sonrası banda gitmeme) → rakibe top elde (beyaz istediği yere), 8'i erken sokma ya da 8 ile beyazı sokma = kayıp, grubunu bitirip 8'i sokan kazanır.
- Bot: aday açılarda (cebe giden her top için) vuruşu simüle eder, en iyisini seçer; zorluk = açıya gürültü.
- Ekran (örnek): mavi çuha, ahşap bant, elmas işaretler, altı cep, solda dikey güç çubuğu (çek-bırak), sürükleyerek nişan + kılavuz çizgisi (ilk çarpacağı top ve gideceği yön), sağ üstte falso topu, üstte iki oyuncu ve kalan toplar, sağda sokulan topların rayı. Sesler: isteka vuruşu, top-top, bant, cebe düşme.

## Sıra ve teslim
Ludo → Batak → Kelime → Bilardo. Her oyun bitince: backend testleri + frontend testleri + ruff + tarayıcıda bota karşı ve iki hesapla deneme (telefon dik/yatay) → kullanıcıya gösterilir. Commit / push / canlıya çıkış yalnızca kullanıcı açıkça "yap" deyince. Sonunda `GECMIS.md` kaydı + `CLAUDE.md` mevcut durum güncellenir.

## Doğrulama
- `cd backend && python -m pytest` (kapsam ≥ %90), `ruff check .`, `node --test "frontend/tests/*.test.js"`, `node --check` her JS.
- Motor testleri: kural örnekleri, gizli el (batak), bot-bot maç sonuna kadar oynar, süre dolması, ayrılanın yerine bot; bilardo için fizik korunumu (top masadan çıkmaz, enerji azalır) ve kural senaryoları.
- `start.bat` ile tarayıcıda her oyun bota karşı baştan sona; konsol hatası yok.

---

# Plan: 101 Okey — gerçek 101 hissiyatı (frontend baştan)

> **Durum (2026-12-02):** YAPILDI (`GECMIS.md` 2026-12-02); telefonda denenmesi bekleniyor. Referans: kökteki `ornek_resim.webp` (101 Okey Plus ekranı). Logo/görsel kopyalanmaz, düzen ve his alınır.
> Yarım kalan iş: `js/games/okey-board.js` + `okey-textures.js` (PixiJS masa motoru) yazılmış ama `okey.js`'e bağlanmamıştı.

**Kullanıcının istekleri:**
- Görünüm örnek resim gibi: lacivert desenli zemin, ortada büyük koyu ızgaralı per alanı, sağda deste/bilgi paneli, iki yanda dikey oyuncu kartları, üstte karşı oyuncu, altta tam genişlikte iki katlı ahşap ıstaka, sol altta **Seri Diz**, sağ altta **Çift Diz**.
- **Gösterge göster tuşu yok:** elinde gösterge olan ilk turunda otomatik gösterilir (-101).
- **Satın al yok, coin gösterilmez** (ekonomi sonra konuşulacak; coin olursa kazanma ihtimali de olur → kumar/ödül kararı kullanıcıyla).
- Oyuncu kartına dokununca **profil** açılır (adı, avatarı).
- Masada **mikrofon** ve **sohbet** olur (4 kişide de).

**Yapılacaklar:** okey.js PixiJS motoruna bağlanır; masa dokusu ve yerleşim örneğe göre yeniden; taşlar kayarak hareket eder, ses; avatar çevresinde süre halkası; mikrofon 4 kişilik maçta da (backend `play.py` sesli sohbet 2 kişi sınırı kalkar); profil kartı.

**Doğrulama:** backend + frontend testleri, tarayıcıda telefon boyunda bota karşı tam el; kullanıcı telefonda dener.

## İleriki aşamalar (kullanıcı isteği, 2026-12-02 — şimdi yapılmayacak)
- **Okeyi sesli odalara bağlamak:** odadaki kişiler aynı masada oynasın. Önce diğer uygulamaların (TopTop, Yalla, SoulChill, 101 Okey Plus, Zynga Okey) bunu nasıl yaptığı araştırılacak (oda içinde masa mı, odadan masaya geçiş mi, izleyiciler ne görür), sonra plan.
- **Ekonomi:** masaya coin ile oturma / kazanç olacak mı? Kumar sayılma riski ve mağaza kuralları kullanıcıyla konuşulacak.

---

# Plan: Oyunlar — hızlı eşleşme, bot, sonra Ludo

> **Durum (2026-11-24):** Kullanıcı kararı: oyunlar **ücretsiz** (kazanılan coin hediye → elmas → para yoluyla paraya dönerdi), **bot var**, sıra benim önerim: önce eşleşme altyapısı Dört Bağla + Taş-Kağıt-Makas ile, sonra **Ludo**, sonra Tavla / 101 Okey. Unity yok: oyunlar HTML5 (DOM/SVG/Canvas), mobilde aynı oyun uygulama içi web görünümünde. Önceki plan (animasyonlar) bitti, kaydı `GECMIS.md` 2026-11-24.

## Kavram: "masa" nedir?
Masa = sunucunun bellekte tuttuğu bir oyun kaydı (kimler oynuyor, sıra kimde, tahta). Odaya bağlı değil.
Oyuna iki kapıdan girilir, ikisi aynı oyun kurallarını (motor) kullanır:
1. **Ana sayfa → Hızlı oyna** (bu plan): rakip aranır, bulunamazsa bot; oyun tam ekran.
2. **Sesli oda içinden masa** (bugün Dört Bağla/TKM odada var; Ludo'dan sonra aynı motora bağlanır).

## 1. aşama — Eşleşme + bot + istatistik (Dört Bağla, Taş-Kağıt-Makas) — YAPILDI (`GECMIS.md` 2026-11-24 (2))

**Oyun motorları `backend/app/games/`** (saf kural kodu, ağ/veritabanı yok → kolay test):
- `base.py` sözleşme: yeni durum, hamle uygula (geçersizse hata), kişiye göre görünüm (gizli bilgi saklanır), süre dolunca ne olur, bot hamlesi.
- `connect4.py`, `rps.py`. Yeni oyun = yeni motor dosyası.

**Eşleşme ve maç yöneticisi `backend/app/realtime/play.py`:**
- Oyun başına bekleme sırası. Puanı (rating) yakın olanlar eşleşir; beklerken aralık genişler. **12 sn içinde kimse yoksa bot** ("Muti Bot", bot olduğu görünür).
- Kanal: zaten açık olan kişiye özel `/ws/me`. Gelen: `play:queue`, `play:cancel`, `play:move`, `play:leave`, `play:resume`. Giden: `play:queued`, `play:state`, `play:cancelled`, `play:error`.
- Sunucu otorite: hamle geçerli mi, sıra kimde, kazanan kim → sunucu. Hamle süresi dolarsa hükmen yenilgi. Uygulamayı kapatıp açan `play:resume` ile kaldığı maça döner.
- Bot: sunucuda, insan gibi 0,7-1,8 sn düşünür. Dört Bağla botu: kazanıyorsa kazanır, rakibin kazanmasını keser, rakibe kazanç bırakmaz, ortayı sever (yenilmez değil).
- DEMO: sıra ve maçlar bellekte (Redis'e taşınacak; sözleşme buna uygun).

**Kalıcı kayıt (veritabanı):**
- `game_results`: maç başına oyuncu satırı (oyun, kazandı/kaybetti/berabere, bota karşı mı, puan önce/sonra).
- `game_stats`: kişi × oyun: oynadı, kazandı, kaybetti, berabere, puan (Elo, 1000'den başlar; bota karşı puan değişmez).
- REST: `GET /games` (hızlı oynanabilen oyunlar + benim istatistiğim), `GET /games/{oyun}/leaderboard`.

**Frontend:**
- `#/play/:oyun` ekranı: lobi (istatistik, "Hızlı oyna") → "Rakip aranıyor…" (sayaç, iptal) → oyun (oyuncu kartları, süre) → sonuç ("Kazandın!", puan değişimi, "Tekrar oyna").
- Tahta çizimi oda ile ortak modül (`js/games/`).
- Ana sayfada Dört Bağla / TKM kartı doğrudan hızlı oyuna gider.
- Animasyon: taş düşme, sonuçta konfeti.

**Doğrulama:** motor testleri (kurallar, bot kazanan hamleyi bulur / keser), eşleşme testleri (iki kişi eşleşir, kimse yoksa bot, iptal, süre dolunca hükmen, resume), istatistik/Elo; tarayıcıda iki hesapla eşleşme + bota karşı oyun.

## 1b. aşama — Tavla — YAPILDI (`GECMIS.md` 2026-11-24 (3)); kullanıcı Ludo'dan önce istedi

## 1c. aşama — 101 Okey — YAPILDI (`GECMIS.md` 2026-12-01); kullanıcı Ludo'dan önce istedi. Eksik koltuklar bot, tek el.

## 2. aşama — Ludo (2-4 kişi)
- Motor `games/ludo.py`: zar (sunucu atar), 6 gelince çık, yeme, güvenli kareler, eve varış, 4 kişide sıra; bot.
- Eşleşme 2 ya da 4 kişilik; eksik koltuklar bot.
- SVG tahta + taş kayma animasyonu (Web Animations API, ek kütüphane yok), zar animasyonu.

## 3. aşama — Oda içi masalar aynı motora + Tavla / 101 Okey

## Açık sorular (sonra)
- Kazanana ödül: XP / görev ("3 oyun kazan")?
- Oyun görselleri: şimdilik sade çizim, sonra kullanıcının yaptıracağı görseller.

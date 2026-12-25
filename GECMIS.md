# Geçmiş

Projede yapılan işlerin kaydı.

- **Şu an neredeyiz** bölümü güncel durumu özetler; her çalışma sonunda güncellenir.
- **Kayıtlar** bölümünde en yeni kayıt en üsttedir. Her kayıt aynı sırayı izler: amaç, ne yapıldı, doğrulama, açık kalanlar.

---

## Şu an neredeyiz

**2026-12-25 (2) — Büyük paket: Instagram mesajları, etkinlikler + yılbaşı, panel (tema, finans, dönen dünya), Coins Bank, 3D animasyonlar (YERELDE, commit yok).** Ayrıntı "Kayıtlar"ın en üstünde. Yerel `app.db` güncellendi (yedek `app.db.bak-20261225`). Yayına alınca sunucu `c06ced109d63` geçişini kendisi çalıştırır; ardından panelden Yılbaşı ve Açılış paketi açılacak, istenirse yılbaşı teması seçilecek. Bekleyen kararlar: elmas/coin fiyatı, para çekme, Apple Developer ve Google Play hesabı.

**2026-12-25 — Pillow açığı bizi etkilemiyor + önlem; diziliş tuşu öne alındı (YERELDE, commit yok).** Kullanıcı: "pillow açığını kapatalım; parmak futbolunda diziliş değiştir göremedim". (1) CVE-2026-137940: yalnızca `ImageMath` bölme/mod işleminde sunucuyu çökertebilir; ne kodumuz ne paketlerimiz kullanıyor. Düzeltilmiş sürüm yok (son sürüm 13.0.0). Fotoğraf denetimi artık yalnızca JPEG/PNG/WebP/GIF açar, CI taramasında yalnızca bu açık için gerekçeli istisna var, test `ImageMath` kullanılmasını yasaklar. **Yeni pillow çıkınca yükselt, istisnayı sil.** (2) Diziliş tuşu "Başla"nın üstünde, adı "Dizilişini değiştir". Doğrulama: 324 backend + 64 frontend + 37 tarayıcı testi, yerel pip-audit temiz. **Sırada:** yayın onayı → etkinlikler → mobil uygulama.

**2026-12-23 — Parmak Futbolu: 7 hazır diziliş + kendi dizilişini kurma, santrada kaleler kapalı.** CANLIDA (commit `234d777`; Amar düzeni `de60eb3` de canlıda, panelde kayıtlı ayar yoktu: 2 coin / 5 ücretsiz geçerli). Yerel veritabanı güncellendi (aşağıdaki 1. maddenin ilk adımı tamam). **Açık:** CI `dependency-audit` kırmızı: pillow 13.0.0 CVE-2026-137940, düzeltilmiş sürüm henüz yok. **Sırada:** kullanıcının telefonda denemesi, sonra para çekme kararı.

**KALDIĞIMIZ YER (2026-12-20 akşamı, oturum kapandı).** (3) numaralı iş (Amar düzeni) bitti ve test edildi ama **yalnızca bu bilgisayarda: commit yok, push yok, canlıda değil.** Canlıdaki sürüm `a685dc8` (ekonomi eksikleri). Yeni oturumda sırayla:
1. **Yayına alma (kullanıcıya soruldu, henüz onay vermedi):** yerel `backend/app.db` yedekle + `alembic upgrade head` (`e926d7bef916`; yapılmadan yerelde yayıncı başvurusu hata verir) → commit (yeni migration dosyası `20261220_e926d7bef916_...py` git'e eklenmeli; kökteki örnek resimler, `.claude/`, `app.db-shm/-wal` eklenmez) → push → CI yeşil → canlı yedek + güncelleme → canlı panelde kayıtlı mesaj ayarı varsa yeni 2 coin / 5 ücretsiz kendiliğinden geçmez, panelden değiştirilir.
2. **Para çekme (öneri, onaylanmadı):** yalnızca onaylı yayıncı çeker; ajanslıya ödeme toplu olarak ajansa, bağımsız yayıncı bize talep açar (alt sınırı daha yüksek), personel "ödendi" işaretler. Yayıncılar gelmeden önce gerekli.
3. Etkinlikler → Apple coin satışı → en son animasyonlar.

Konuşulan düzen: bağımsız yayıncılık kalıyor (100 coinde bağımsız 50 yayıncı / 50 biz; ajanslı varsayılan 60 yayıncı / 10 ajans / 30 biz). Kazanmak için önce yayıncı onayı şart, sesli odada olmak şart değil (mesaj ve arama yeter). Hediyeden elması şimdilik herkes kazanır.

**2026-12-20 (3) — Amar düzeni: yalnızca onaylı yayıncı kazanır, ajans kodu, ucuz mesaj.** Kullanıcı: "herkes kazanamayacak, Amar'ın sistemi olacak, ucuz olsun". Türk ajans sitelerine göre Amar'da ajans koduyla bağlanan kadın yayıncı kazanır; 2 dk görüntülü = 4 dk sesli = 65 mesaj = 1 dolar. Yapılan: (1) aramada yalnızca onaylı yayıncı kazanır, arayan yine öder; (2) mesaj 5 → 2 coin, ücretsiz hak 3 → 5; (3) yayıncı başvurusunda isteğe bağlı ajans kodu, onaylanınca doğrudan ajansa bağlanır (migration `e926d7bef916`); (4) mesaj ve arama kazancı ajans hedefine/seviyesine sayılır (önceden yalnızca hediye). Hediye alan herkes elmas almaya devam eder; öneri: para çekimi açılınca yalnızca yayıncıya. **Sırada:** etkinlikler → Apple coin satışı → en son animasyonlar.

**2026-12-20 (2) — Ekonomi eksikleri kapandı.** Yayıncıya ücretli mesaj (5 coin, ilk 3 ücretsiz), "Görüldü", erotik resim engeli, Coins Bank ve "Resmi bayi" rozeti, panelden VIP ayarları (moderatör dahil), coin yükleyince VIP'in 30 güne tamamlanması, ID rozetinin Yayıncı'nın yanına taşınması. **Sırada:** yayın → etkinlikler → Apple coin satışı → en son animasyonlar.

**2026-12-20 — Parmak Futbolu: kale büyüdü, vuruş hissi ve fizik yenilendi (CANLIDA, commit `3da8480`).** Kullanıcı: "kale çok küçük, hissiyatı iyi değil, topa vuruyoruz ama gerçekçi değil; düzelt, sonra animasyonlara geçelim". Yapılan: kale 380 → 520 ve derin ağ (top ağa girip söner, ağ esner), sabit sürtünme ağırlıklı fizik, gerçekten yuvarlanan top, vuruşta tok ses + halka + kısa sarsıntı + titreşim, nişanda değme yeri ve topun çıkış yönü. Doğrulama: 288 backend + 61 frontend + 3 futbol tarayıcı testi, ekran görüntüleri; gerçek telefonda denenmedi; CI tarayıcı testleri yeşil. **Sırada:** `PLAN.md` (animasyonlar → etkinlikler → coin satışı) kullanıcı onayı bekliyor.

**2026-12-17 — Parmak Futbolu: sapan oku geri geldi, pullar ve top büyüdü, saha tam ekran (commit `129b0d9`).** Kullanıcı: "oklu yapalım, oku alacak, gerecek, atacak; hissiyatı iyi olsun; topların boyutu artsın, masa tüm ekranı kaplasın; fizik güzel dursun". Yapılan: pula dokun → geri çek → pulun önünde ok (uzunluğu ve rengi güce göre turkuaz → sarı → kırmızı), pulun çevresinde güç halkası, parmağa uzanan lastik çizgi, ileriye kısa kesik yol çizgisi; tam güçte telefon bir kez titrer; pulun üstüne geri bırakmak vazgeçmek. Rakip nişanımı altın ok olarak görür. Saha 1000×1560 → 1000×1700 (telefonda boydan boya), pul yarıçapı 54 → 68, top 31 → 40, kale ağzı 320 → 380, en yüksek hız 3600; diziliş yeni ölçüye göre. Üst tabela küçüldü, durum yazısı sahanın altında hap. Doğrulama: futbol + maç testleri (19), 61 frontend, 3 futbol tarayıcı testi, ekran görüntüleri; 20 bot maçında 87 gol, 13 kendi kalesine, ortalama vuruş 1,8 sn. **Sırada:** kullanıcının telefonda denemesi; sonra animasyonlar.

**2026-12-16 (5) — CANLIDA (commit `f309945`) Parmak Futbolu: ok ve geri çekme kalktı, sürükle-kaydır geldi.** Kullanıcı: "ok istemiyorum, sürükleyerek gidecek, kayacak". Yapılan: pula dokunup gideceği yöne parmağı kaydırıp bırakınca pul o yöne kayar; güç parmağın son 90 ms'deki hızından (sunucunun güç eğrisinin tersiyle) ya da yavaş sürüklendiyse mesafeden; sürüklerken pul parmağın peşinden biraz kayar, arkasında solan iz; yerinde dokunup bırakmak vuruş değil. Rakibe yalnızca dokunulan pul altın halkayla görünür. Doğrulama: 3 futbol tarayıcı testi (yerinde dokunma vuruş saymıyor, kaydırma vuruyor), ekran görüntüleri. 4. kayıt canlıda (commit `224915c`).

**2026-12-16 (4) — Parmak Futbolu fiziği yeniden ayarlandı.** Kullanıcı canlıda denedi: "fizik motoru berbat". Ölçüm: tam güç 5200 birim/sn, saha 2 sn'de bitiyordu, çarpışmalar bilye gibi sekiyordu. Yapılan: en yüksek hız 3400, güç eğrisi (az çekişte ince ayar), yumuşak yavaşlama (pul sabit 150 + hıza orantılı 1,2; top daha uzun yuvarlanır), pul-pul sekmesi 0,8, pul-top 0,9, kenar pul 0,6 / top 0,75. Bot her planı üç güçle ve hafif sağa-sola sapmayla dener, kötü sonucu esas alır: 30 bot maçında kendi kalesine gol 46 → 7. Doğrulama: futbol + maç testleri, 3 tarayıcı testi, ekran görüntüleri. **Sırada:** kullanıcının telefonda denemesi.

**2026-12-16 (3) — Parmak Futbolu ve oda içi Çiz Tahmin Et eklendi.** Kullanıcı: "1 ve 4'ü yapacağız (top oyunu + çiz tahmin et), güzel dursun, sonra yayınla". Yapılan: (1) **Parmak Futbolu** hızlı oyun: iki kişi, 5'er pul + top, pulu geri çekip bırakarak vuruş; fizik sunucuda (`soccer_physics.py`), 3 gol kazanır, 40 vuruş sınırı, 3 kez üst üste süre dolarsa hükmen; bot (hayalet top planı + savunma); turkuaz saha, ışıklı çerçeve, GOL! yazısı, giriş görseli `soccer.webp`. (2) **Çiz Tahmin Et** sesli odada: oyun panelinde sekme, sohbette "Katıl"; 2-10 kişi sırayla çizer, kelime üç seçenekten, 80 sn, harf ipuçları, "çok yaklaştın", puan tablosu. Önceki iş (rulet kaldırma) de bu işle birlikte. Doğrulama: backend + frontend + tarayıcı testleri (iki kişilik çizim testi dahil); ekran görüntülerine bakıldı; gerçek telefonda denenmedi. **Sırada:** kullanıcının bakması, sonra animasyonlar.

**2026-12-16 (2) — Oda içi Rulet kaldırıldı.** Kullanıcı: "ruleti kaldıralım". Yapılan: `realtime/games.py`, oda WebSocket'indeki rulet olayları, testi, oda oyun panelindeki Rulet sekmesi (panel artık Zar ile açılır), ana sayfadaki Rulet kartı ve stilleri silindi. Doğrulama: 276 backend + 61 frontend + 31 tarayıcı testi. Önceki iş (Dört Bağla, TKM kaldırma) canlıda (commit `a321933`). **Sırada:** yeni oyun seçimi (öneriler: Parmak Futbolu, Türk Daması, Domino).

**2026-12-16 — Dört Bağla profesyonel masaya geçti, Taş-Kağıt-Makas kaldırıldı (commit'lenmedi).** Kullanıcı: "Dört Bağla'yı da aynı profesyonel temada yap, Taş-Kağıt-Makas'ı kaldır; sonra bir iki oyun daha ekleriz". Yapılan: Dört Bağla dik tam ekran kendi masasını çiziyor (`js/games/connect4.js`): lacivert cilalı gövde + ışıklı turkuaz şerit, pullar delikli levhanın arkasında düşüp sekiyor, benim pullarım turkuaz / rakibinki altın, sütunun üstünde gölge pul, fotoğrafta geri sayım, kazanan dörtlü ışıklı çizgiyle, ortak Ayarlar / ses / mikrofon / sohbet tuşları; giriş görseli aynı renklerle yeniden çizildi. Taş-Kağıt-Makas her yerden silindi. Doğrulama: 277 backend + 61 frontend + 31 tarayıcı testi; ekran görüntülerine bakıldı; gerçek telefonda denenmedi. **Sırada:** kullanıcının bakması; yeni 1-2 oyun seçimi. **Açık:** oda içindeki Dört Bağla masası (oda oyun paneli) hâlâ eski basit tahta.

**2026-12-14 (5) — Tavla klasik ahşaba döndü, sayaç rakamlı, birleşik hamle taş yer, yeni avatarlar.** Kullanıcı: "tavlanın normal rengini geri getir, yalnızca arka plan Muti olsun; süre sayıyla görünsün, 1 dakika; 6-3'te direkt 9 oynarsam yoldaki taşı yesin; tuş kısmı ve profil resimleri hoşuma gitmiyor". Yapılan: ahşap dokular geri geldi (akıcılık işleri kaldı), tuşlar nötr/krem; fotoğrafın üstünde 60'tan geri sayan rakam + halka; `backgammon.reach` aynı yere giden iki yoldan ara durakta KIRAN yolu seçer (eskiden kırmayanı seçiyordu); sağ sütun: kutusuz oyuncular (pul rengi + yol), büyük Geri al, altında tek parça mesaj / ses / ayarlar takımı. Fotoğrafı olmayan herkes çizim avatar, botlar robot yüzü alır (`js/avatar-art.js`, bütün uygulamada). Önceki iş (4) canlıda (commit `e656aab`).

**2026-12-14 (4) — Tavla ve Okey turkuaz-siyah, Kelime tek kişilik, Batak 1 dakika, bilardo titremesi.** Kullanıcı: "süreyi bir dakika yapalım; bu ambiyansı tavla ve okey için de istiyorum, daha akıcı olsunlar; bilardoda titreme var, kaldır; kelime oyunu tek kişilik olsun, sadece sıralama, çıkış ayarlardan". Yapılan: (1) Batak hamle süresi 20 → 60 sn. (2) Tavla: lacivert cilalı gövde, ışıklı şerit, petrol çuha, turkuaz/lacivert haneler, beyaz/siyah pullar; bırakılan pul sunucuyu beklemeden yerine oturur (reddedilirse döner), ekran iskeleti maç boyunca kalır (`keepsArena`). (3) Okey: bütün mor/ahşap turkuaz-laciverte; üstte ortak tuşlar (geri, sohbet, mikrofon, ⚙; pes etme yalnızca Ayarlar'da); sürüklenen taş hafif yatar. İki tahtada çizim çözünürlüğü en fazla 2x. (4) Bilardo: sert vuruştaki masa sarsıntısı ve istekanın gezinmesi kalktı, top konumları 0,1 mm hassasiyetle gider, beyaza yakın nişan yumuşatıldı. (5) Kelime Yarışı → "Kelime Bulmaca": tek kişi, hamle süresi yok (30 dk dokunulmazsa kapanır), Elo değişmez, sıralama çözülen bulmaca sayısına göre. Doğrulama: 278 backend + 61 frontend + 30 tarayıcı testi; ekran görüntülerine bakıldı. **Açık:** gerçek telefonda akıcılık denenmedi; Dört Bağla ve Taş-Kağıt-Makas masaları eski.

**2026-12-14 (3) — Batak masası: bilardo ambiyansı, kahverengi yok.** Kullanıcı (örnek `images.jfif`): "masa bilardo masası gibi görünsün, turkuaz-siyah; ses / sohbet / ayarlar da temaya uysun; bütün oyunlar uygulamanın temasında ilerlesin". Yapılan: kalın çerçeveli masa (cilalı lacivert gövde, dikişli siyah deri kolluk, sedef noktalar, ışıklı turkuaz şerit, çuhada MUTI · BATAK), oyuncular çerçevenin üstünde plaka içinde, sırası gelen parlıyor; ortak masa tuşları (`.kit-btn`) ahşap/pirinçten koyu cam + turkuaza, Ayarlar anahtarı mordan turkuaza. Doğrulama: 30 tarayıcı + 61 frontend testi; 390 ve 360 px genişlikte ekran görüntülerine bakıldı; gerçek telefonda denenmedi. **Açık:** Tavla'nın kendi masası ve mesaj/ses tuşları hâlâ ahşap-mor, Okey mor. **Sırada:** kullanıcının Batak'a bakması, sonra kalan oyunlar aynı temaya.

**2026-12-14 (2) — CANLIDA (commit `be14d06`) Profil Instagram havasına çevrildi.** Müşteri aynı gün yayınlanan panel görünümünü beğenmedi; kullanıcı: "Instagram havası, bizim temayla; Ajans / Yayın odam profilde gereksiz, Odalar → Ben'de zaten var". Yapılan: `me.js` silindi, Profil sekmesi de `profile.js`'i açar (tek ekran). Kapak + üstüne binen sayfa, avatar + Anı/Takipçi/Takip, ad, ID, biyografi, VIP/seviye/yayıncı plakaları, iki tuş, öne çıkan yuvarlaklar (CP + başarılar), ikonlu üç sekme, anı ızgarası. Cüzdan, Mağaza, Eşyalarım, Görevler, Ziyaretçiler, Ayarlar ☰ menüsünde. Doğrulama: tarayıcı ve 61 frontend testi geçiyor, örnek veriyle ekran görüntülerine bakıldı; gerçek telefonda denenmedi. Aşağıdaki kayıttaki panel düzeni geçersiz. **Sırada:** müşterinin / kullanıcının telefonda bakması; sonra Tavla masası.

**2026-12-14 — CANLIDA (commit `7ea064e`) Profil ekranları yenilendi: Yalla'ya yakın, kendi turkuaz-siyah temamızda.** Kullanıcı Yalla, Xena, TikTok ve Instagram profil görüntülerini gönderdi: "hepsinden ufak karıştır ama kendimize özgü; Yalla'yı çok sevdim, ona yakın olsun". Yapılan: Ben sayfası (`me.js`) ve başkasının profili (`profile.js`), ortak CP şeridi. Aynı gün kullanıcı telefonda baktı: "benim profilim on numara, başkasınınki profesyonel durmuyor, aynı ambiyans olsun" → herkese açık profil Ben sayfasının düzenine alındı (avatar solda, kartlar, "Aldığı hediyeler" kartı, sekmeler tek kartın içinde; **commit'lenmedi**). **Sırada:** kullanıcının bakması → onayla yayın; sonra Tavla masası.

**2026-12-13 — CANLIDA (commit `0a1da6c`) Profil sadeleşti, Batak masası yenilendi.** Kullanıcı: "karşı tarafın profili çok kötü görünüyor, sadeleştirelim; aynı ambiyansı başka oyunlara da yapalım, mesela Batak". Profil: ortada fotoğraf + ad + tek satır bilgi, iki tuş + hediye, üç sekme (Anılar / Hediyeler / Hakkında); ID, başarılar ve eşyalar Hakkında'da, CP teklifi ⋮ menüsünde. Oyundaki oyuncu paneli küçük kart. Batak: turkuaz masa, fotoğrafta akan süre, 10 tuşlu ihale paneli, kartı masaya sürükleyerek atma. Sırada: Tavla, Kelime, Dört Bağla, Taş-Kağıt-Makas; Okey'de küçük değişiklik.

**2026-12-13 — Ludo'da otomatik oynama kalktı, bilardo hızlandı.** Kullanıcı canlıda denedi: "Ludo kendisi yürüyor, istemiyorum", "bilardo çok güzel ama klon gibi, fizik biraz hantal". Yapılan: Ludo'da tek taş oynanabilse bile oyuncu oynatır; süre (15 → 20 sn) dolunca yalnızca sıra geçer, yerine oynanmaz (3 kez üst üste = bot geçer). Bilardo temposu: hız ×1,4, sürtünme ×2 (ortalama vuruş 3,5 → 2,6 sn), isteka ve rakip vuruşu daha çabuk. Masa kendi kimliğimizde: lacivert cila, ışıklı turkuaz şerit, çuhada MUTI. Tempo ayarı: `billiards_physics.py` baştaki sabitler.

**2026-12-13 — (canlıda, 52dfd5f) Bilardo baştan yapıldı.** Kullanıcı TopTop bilardosunun 4 görüntüsünü gönderdi: "bu kalite, bu süre, kalan toplar profilin altında, yandaki bar, bizim temada". Yapılan: dik ekran; turkuaz çuha + siyah deri kenar; küre gibi dönen toplar (WebGL shader); fotoğrafın üstünde akan 30 sn sayacı, süre dolunca "Faul" + rakip top elde; her oyuncunun altında kalan topları ve Düz/Çizgili etiketi; sağda isteka güç kutusu, altta ince nişan cetveli, solda falso (2026-12-06'da kaldırılmıştı, referans görüntüde olduğu için geri geldi). Fizik motoru yenilendi (`billiards_physics.py`): kayma → yuvarlanma, gerçek takip/geri çekme, cep çeneleri, temas anına geri sarma, çarpışma anlarında ek kare (`times`). Top yarıçapı 28.5 → 37 mm (telefonda görünsün). Rakibin nişanı canlı: `play:aim` (yalnızca gösterim, kaydedilmez). Sonuç paneli son top durunca açılır (`resultReady`). **Açık:** gerçek telefonda denenmedi.

**2026-12-13 — (canlıda, 52dfd5f) Oyunların giriş ekranı + Ludo yenilendi.** Kullanıcı: "müşteri oyunları beğenmedi; TopTop'taki gibi olsun ama bizim turkuaz-siyah temamızda; önce bütün oyunların teması, sonra Ludo; Okey'e dokunma". Yapılan: (1) 8 oyunun giriş ekranı ortak yeni düzende (`play.js` `renderLobby`): desenli turkuaz-lacivert zemin, ortada 3D görsel, derece kartı, Görev / Kural / Sıralama, kabartmalı Başla + Botla oyna, önerilen oyun odaları. Görseller kendi üretimimiz (`tools/game-art`, çıktı `frontend/assets/games3d/`). Kural metinleri `js/games/rules-text.js`. (2) Ludo: yeni tahta, taçlı pullar, 3D yuvarlanan zar, yeme / eve girme parçacıkları, alt sohbet çubuğu (`table-kit.js` `bottomBar`). Takılmanın sebebi her zıplamanın ayrı `setTimeout` beklemesiydi; artık bütün yürüyüş tek hareket. Okey masası değişmedi. **Açık:** Bahis, Oluştur (özel masa) ve Ara (kodla katılma) TopTop'ta var, bizde yok: backend ister, kullanıcı kararı bekliyor. **Sırada:** kullanıcının telefonda bakması, sonra Okey'de küçük değişiklikler ve diğer masalar.

**2026-12-09 (3) — (commit'lenmedi) Profil sekmesi → "Ben" sayfası.** Kullanıcı: kendi profilime basınca vitrin profili görmek istemiyorum; seviye, yaş, "kaç gündür Muti'de" gereksiz; düzenli olsun. Yeni `me.js` (kullanıcının ikinci turu: ayrı "Profilim" ekranı yok): üst kart (kapak fotoğrafı arkada, avatar, ad, ID kopyala, biyografi, "Profili düzenle"), dört sayı, günlük ödül şeridi (alınmadıysa), VIP afişi, CP satırı, 3D ikonlu 4'lü menü, Ayarlar. Başkasının profili değişmedi; kendi herkese açık profilimde kısayol kutuları kaldırıldı, geri tuşu eklendi. **Sırada:** kullanıcının bakması → onayla yayın.

**2026-12-09 (2) — CANLIDA (commit `1a9e59d`) Profil + CP, Anılar, Mesajlar yenilendi.** Kullanıcı: "profil hoşuma gitmedi, temamıza uygun güzelleşsin; hediye duvarı/vitrin/rozet/odada olsun ama göze sokulmasın, TopTop'taki gibi aşağıda sekmelerde; CP para kazandırıyorsa güzel entegre edelim; avatar solda kalsın". Yapılan: profil üstü (odadaysa dönen halka + "Odada" + oda şeridi, cam kartta Takipçi/Takip/Ziyaretçi, çipler, başkasında 🎁 hediye tuşu), CP kartı (atan 3D kalp, gün, **CP seviyesi 1-5 = birbirine gönderilen hediye coin'i**, boşsa küçük "CP teklif et" + onay paneli, gelen teklifler şerit → panel, "CP'yi sonlandır" menüde), yapışkan beş sekme (Anılar · Hediyeler · Vitrin · Rozetler · Hakkında). Anılar: kart zemini, tam genişlik görsel, "+ Takip", turkuaz Paylaş. Mesajlar: arama, 3D kısayollar, Çevrimiçi şeridi. Backend: `room_state.room_of`, profil ekstralarında `current_room` + `top_gifters`, `GET /users/{id}/couple`, CP seviyesi. Ben/Canlı işi de commit'lenmedi; kullanıcı kararı: **hepsi birlikte yayınlanacak** (onayla). Kullanıcı onayıyla Ben/Canlı ile birlikte yayınlandı (mutishow.tech). **Sırada:** alt çubuğun mor tonları temaya uyarlanabilir; animasyonlar.

**2026-12-09 — CANLIDA (commit `1a9e59d`) Odalar · Ben ve Canlı yenilendi.** Kullanıcı: "Ben kısmını hiç beğenmedim, ikonlar çok kötü; Canlı'da kişilerin profil resmi görünsün, yayında olsunlar, çok güzel görünsün". Kararlar (kullanıcı seçti): Ben sadeleşsin, ikonlar 3D, Canlı yalnızca kameralı yayın, iki sütun dik kart. Yapılan: Ben = büyük Odam kartı (yoksa "Kendi odanı aç") → üç 3D ikonlu kısayol (Yayın odam 💎, Ajans, Yayıncı ol — durum alt yazıda, başvuramıyorsa dokununca kısa bildirim; `host-sheets.js` `hostCard` → `hostTileInfo`) → Son girdiklerim / Takip ettiklerim yazı sekmeleri, satır satır. Canlı = yayıncının fotoğrafı kartı kaplar (yoksa kapak, o da yoksa baş harf), CANLI rozeti + ses dalgası, 👁 izleyici, ad + bayrak + başlık; boşken 3D kamera boş ekranı; etkinlik şeridi kalktı. Backend: `room_service._live_room_ids` artık yalnızca yayındaki `kind="live"` odalar (sesli odalar Keşfet'te). Yeni 3D ikonlar `mic`, `video-camera`, `travel` (3dicons CC0). **Sırada:** kullanıcının bakması, onayla yayın; sonra Mesajlar, Profil.

**2026-12-07 (3) — CANLIDA — Odalar · Keşfet yenilendi.** Kullanıcı örnek ekran gösterdi: "odalar listelensin, büyük kare görünmesin; Türkiye'ye basınca ülkeler listelensin". Yapılan (`rooms.js`): solda avatarım + ortada Ben/Keşfet/Canlı + arama (takvim/taç ikonları kalktı); iki sıralama kartı "Top Oda" (haftanın oda sıralaması ilk 3 kapak) ve "Zenginler" (ilk 3 avatar) → `#/leaderboard?kind=`; çipler yerine yazı sekmeleri: Tümü · ülke seçici (🇹🇷 Türkiye ▾ → bütün ülkeler listesi, odası olanlar sayıyla üstte; ilk açılışta kendi ülkemde oda varsa o seçili, "Tüm ülkeler" adreste `country=all`) · Oyun · PK · Sohbet · Müzik · Yeni İnsanlar; büyük kare "Popüler" kartları ve Keşfet'teki etkinlik şeridi kalktı, odalar yalnızca satır satır. 57 frontend + 13 tarayıcı testi geçiyor. **Sırada:** kullanıcının bakması, onayla yayın; sonra Mesajlar, Profil.

**2026-12-07 (2) — CANLIDA (commit `7f072f7`) Mavi-siyah turkuaz tema, ana sayfa Etkinlikler → Önerilen arkadaşlar, oda temaları + 16 koltuk.** Kullanıcı: "yeşilimsi olmasın, TopTop'a benziyor; etkinlikler arkadaşlardan önce; arkadaşlar az görünsün, Arkadaş ara sayfası olsun; oyun ikonları oyun gibi dursun; oda teması tam görünsün, bulanıklık olmasın; koltuk 16, admin seçsin". Yapılan: tema mavi-siyah turkuaz (`--bg #08192a`, vurgu `#27cfd8`); oyun kartları kendi çizimimiz SVG + altın "OKEY 101" yazısı (Lilita One, OFL) `game-art.js`; ana sayfa sırası Oyunlar → Etkinlikler paneli (2 sütun) → Önerilen arkadaşlar (Tanışma odası + 4 yuvarlak avatarlı kart) → "Arkadaş ara" (`#/friends`: arama + Çevrimiçi/Yeni gelenler/Yakınımda). Çevrimiçi listesi boşsa son üyelerle dolar (canlıda liste boş görünüyordu). Oda: bulanık kapak kalktı; 4 ücretsiz fotoğraf teması (Poly Haven CC0: Samanyolu, Kızıl Gün Batımı, Şafak, Deniz Kıyısı — `frontend/assets/room-themes/`), teması olmayan oda Samanyolu; boş koltuk cam efekti kalktı. Oda üst bölümü sadeleşti (oda kartı + kalp, kupa satırı, sağ kenarda dikey Etkinlik/Sandık/Oyunlar, duyuru sohbette kart, 16 koltukta sahne düzeni 1 + 5×3). Koltuk: yeni oda 16, ayarlardan 8/12/16 (`seat_count`, azalınca fazladakiler iner), göç `5ea716a0b1c2` eski 8'likleri 16 yapar. **Sırada:** kullanıcının bakması, onayla commit + yayın; sonra Odalar/Mesajlar/Profil ekranları, animasyonlar.

**2026-12-07 — Yeni tema (koyu yeşilimsi turkuaz) + ana sayfa: Oyunlar → Arkadaş bul → Etkinlikler.** Kullanıcı arayüzü "yapay" buldu; TopTop/Yalla ekranları + kendi hazırladığı "Turkuaz 3D Arcade" taslağını gösterdi: "TopTop'un kopyası olmasın, karışık ama göze güzel; alt çubuk ikonlarımız kalsın". Yapılan: tema değişkenleri turkuaz (`--bg #061513`, vurgu `#2fd3b0`, `--mint`), oyun ekranlarından (Tavla bölümü ve sonrası) önceki bütün mor renkler turkuaza çevrildi, profil kapağı / seviye rozeti / varsayılan avatar turkuaz; alt çubuk dokunulmadı. Ana sayfa: günlük ödül krem-altın kart, oyun kartlarında emoji yerine kodla çizilmiş görseller (okey taşları, zar, iskambil, 8 topu, piyonlar, harfler, dört bağla), sıra 101 Okey · Tavla · Batak ·…; "Sana Özel" kalktı. **Arkadaş bul:** Çevrimiçi / Yeni gelenler / Yakınımda + Tanışma odası (kategori `new_people`'daki en kalabalık oda; yoksa oda aç) + kişi mozaiği (fotoğrafsız kişide baş harf), 👋 = sohbet aç, "Tümü" → `#/friends`. **Etkinlikler:** süren/yaklaşan etkinlikler yana kayan kartlar. Backend: `GET /users/discover?tab=online|new|nearby` (misafir, kapalı hesap, iki yönlü engel hariç; çevrimiçi = son 400 üyeden çevrimiçi olanlar, DEMO KISAYOLU). 3D ikonlar 3dicons (CC0) `frontend/assets/icons3d/` (160 px WebP, `CREDITS.md`). **Sırada:** kullanıcının telefonda bakması; oda ekranı (16 koltuk varsayılan, admin/sahip 8/12/16 seçer — sunucu değişikliği; oda temaları); diğer ekranların (Odalar, Mesajlar, Profil) yeni temaya uyarlanması.

**2026-12-06 (2) — CANLIDA (commit `4603337`) Bilardo yenilendi.** Kullanıcı canlıda telefonda denedi: "üstte aralık bırak, falso ne alaka, daha gerçekçi olsun, soldaki çubuk yerine sürükleyerek vuralım, akıcı değil". Yapılan: masa yeşil turnuva çuhası (bant gölgesi + lamba ışığı, koyu maun); oyuncu şeridiyle masa arasında 10 px boşluk; durum yazısı masanın altından sol üst köşeye; falso tuşu/paneli kaldırıldı (sunucu 0 alır); güç çubuğu kaldırıldı → istekayı (ya da beyazı) tutup geri çek, bırak (isteka parmağı izler, beyazın üstünde ince güç şeridi); bırakınca isteka beklemeden beyaza vurur (sunucu cevabı gelince toplar yola çıkar, ikinci vuruş animasyonu yok); masada sürükleyince nişan yavaş döner (ince ayar), kısa dokunuş o yöne çevirir; tuval çözünürlüğü en fazla 2x (iPhone'da 3x kare atlatıyordu). Beyaz eldeyken beyaza dokunmak onu taşır, vurmak için isteka tutulur. Yeni tarayıcı testi "istekayı geri çekip bırakınca vurur" (tuvalde `data-cue` = beyazın yeri + açı). 13 tarayıcı + 57 frontend testi geçiyor. **Sırada:** kullanıcının telefonda bakması, onay verirse yayın.

**2026-12-06 — CANLIDA (commit `5e9979c`): dört yeni oyun + oyun masası düzeni + oda koltukları.** Kullanıcının açık onayıyla commit + push + sunucu güncellemesi yapıldı (mutishow.tech). Önceki kayıtlardaki commit'lenmemiş işlerin hepsi gitti: Batak, Ludo, Kelime, Bilardo, ortak ⚙ Ayarlar, e2e testleri. Kökteki TopTop örnek resimleri ve `.claude/` commit'e girmedi. Arayüz 2. adım (oda ekranı) başladı: koltuklar TopTop örneğine göre yenilendi (boş koltuk cam daire + numara, mikrofon işareti yalnızca kapalıyken sağ üstte kırmızı, ad satırında seviye çipi `levelChip` (kademe rengi: 1-9 yeşil … 50+ altın) + VIP çipi `vipChip`, konuşana amber dalga halkası, oda sahibine halkanın altında etiket). e2e portu `E2E_PORT` ile değiştirilebilir (8300'ü EVA kullanıyordu). Doğrulama: 269 backend, ruff temiz, 57 frontend, 12 tarayıcı testi; canlıda yeni dosyalar 200, oyun listesinde 8 oyun. **Sırada:** oda üst satırı (oda adı, takip, ilk 3 destekçi, oda seviyesi), koltuk alanı-sohbet boşluğu, sohbet satırına seviye çipleri; kullanıcıya soruldu: koltuk sayısı 16'ya çıksın mı (sunucu da değişir).

**2026-12-05 (3) — (commit'lenmedi) Arayüz 1. adım bitti: oyunlar Batak düzeninde.** Ludo, Kelime, Bilardo: üst emoji şeridi kalktı → sağ üstte ⚙ Ayarlar (ses / şikâyet / oyundan çık), sohbet + mikrofon ahşap yuvarlak tuşlar (`table-kit.js` `cornerTop`, eski `topBar` silindi). Tavla (kullanıcı: az dokun): Ayarlar Geri al'ın yanından rakip kartının altına küçük ⚙ olarak taşındı, Mesaj/Sesli sohbet ahşap tuş + yazı (benim kartımın üstünde). Okey'e dokunulmadı. Mesaj/sesli sohbet tuşlarında emoji yerine çizgi ikon (Dört Bağla/TKM'de ikonlu hap). Plan `PLAN.md` başında. 12 tarayıcı + 57 frontend testi. **Sırada:** kullanıcının telefonda bakması; 2. adım oda içi ekranı (kullanıcıdan TopTop ekran görüntüsü bekleniyor).

**2026-12-05 (2) — (commit'lenmedi) Batak yeni görünüm: gerçek iskambil kartları.** Karar: tasarımda yalnızca ücretsiz, ticari kullanıma açık görseller; push'u kullanıcı sonra yapacak. Kartlar artık kodla çizilmiyor: Byron Knoll "Vector Playing Cards" (kamu malı) tek resim atlası `frontend/assets/cards/deck.webp` (600 KB, lisans `CREDITS.md`). Üstte yalnızca ⚙ Ayarlar (ses/şikâyet/oyundan çık), sohbet+mikrofon plakamın yanında ahşap tuşlar, ihale elin üstünde tek satır şerit. Elde hafif yay, kartlar daha büyük; rakipler kutusuz (büyük avatar + koyu isim plakası), kart arkaları avatarın arkasından yelpaze; yeni kart arkası (mor + altın çerçeve + amblem); daha açık çuha. 57 frontend + 4 Batak tarayıcı testi geçiyor. **Sırada:** kullanıcının telefonda bakması; beğenirse aynı yol öbür oyunlara (ilk aday Okey taşları / Ludo), üst şerit tuşları hâlâ eski mor stil.

**2026-12-05 — (commit'lenmedi) Yeni oyunlarda tuş hataları düzeldi + tarayıcı testleri (Playwright) kuruldu.** Kullanıcı telefonda denedi: "tuşlar çalışmıyor, sonuç ekranı üst üste geliyor, geri basılmayınca adresi silip başka oyuna geçince eski oyuna atıyor". Sebep: dik tam ekran oyunlarda (Ludo, Batak, Kelime) çıkış/pes et/sohbet panelleri masanın ARKASINDA açılıyordu. Ayrıca Batak'ta el sonu tablosu ihale panelini kapatıyordu, oyuncu kartım kalkan kartın üstüne biniyordu; başka oyunda maç sürerken zorla o oyuna atıyordu (artık soruyor). `e2e/` Playwright testleri (11, telefon boyutu, kendi sunucusu 8300) + CI `e2e` işi. 269 backend + 57 frontend + 11 tarayıcı testi geçiyor. **Sırada (2026-12-06):** tasarım/animasyon. Kullanıcı arayüzleri beğenmiyor; karar: tasarım dış araçla bulunacak (Google Stitch / Figma, Craftpix / itch.io görsel paketi, LottieFiles / Rive animasyon), Claude koda dökecek. Kullanıcı hangi oyundan başlanacağını, ekran görüntüsünü ve görsel bütçesini söyleyecek. Bilardo'daki hata henüz söylenmedi. Commit/push onay bekliyor.

**2026-12-04 (4) — (commit'lenmedi) Dört yeni hızlı oyun: Ludo, İhaleli Batak, Kelime Yarışı, 8 Top Bilardo.** Hepsi tavla/okey gibi: sunucu kuralları + bot (kolay/orta/zor) + süre + sohbet/mikrofon + profil, kendi masasını çizen ekran, CC0 sesler (Kenney). Bütün oyunlarda şans `SECURE_RNG` (işletim sisteminin şifreleme kaynağı; test zayıf `random` kullanımını yasaklar). Ludo 2/4 kişi (dik, PixiJS), Batak 4 kişi ihaleli (dik, PixiJS kartlar), Kelime Yarışı 2 kişi aynı bulmaca (Zemberek sözlüğü, Apache 2.0), Bilardo 2 kişi 8 top (yatay, fizik sunucuda, kareler iki ekrana aynı). 269 backend (%95) + 57 frontend testi, ruff temiz; dördü de tarayıcıda bota karşı oynandı. Sırada: kullanıcının telefonda denemesi, iki gerçek hesapla deneme, sonra commit/yayın (onayla).

**2026-12-04 — CANLIDA (commit `b3db342`): okey işlek taş + çift/per indirme + puan rozeti; tavla yeni düzen + ayarlar + profil.** Okey: işlek taşlar kırmızı hedefle işaretli, ıstakadan masaya sürükleyerek per/çift indirme ve tek taşı pere işleme, taş masaya gelince küçülür, puan "Sen" kartının yanında tek mavi toplam rozeti + çift rozeti (101 Plus gibi), Çift Diz solda / Seri Diz sağda, lobide Yardımlı/Katlamalı seçimi, okey taşı mor arka yüz. Tavla: hep yatay (çevirme tuşu yok), tahta sol tarafı tam kaplar, sağ sütunda üstte rakip / altta ben / ortada Geri al, ⚙️ Ayarlar (ses, yardımlı, şikâyet, oyundan çık), Mesaj, Sesli sohbet; açık ahşap tahta; oyuncu kartına dokununca profil + arkadaşlık isteği. Ayrıca CI'nin PostgreSQL migration hatası düzeldi. 220 backend + 52 frontend testi, CI yeşil. Sırada: kullanıcının telefonda denemesi.

**2026-12-02 (2) — (commit'lenmedi) Okey: örnek resmin düzeni birebir, mor tema.** Kullanıcı ilk sürümü beğenmedi: "seri ve çift için ayrı tabaka, perler alt alta; taşlar güzel boyutta; perin en sağdaki taşını tutunca bütün per gelsin; yandan alınan taş görünmüyor; arayüz örnekteki gibi, yalnızca tema rengi farklı". Yapıldı: SERİ panosu (perler alt alta, taşlar sayı sütunlarına hizalı merdiven), dar ÇİFT panosu (üç şerit, çiftler alt alta), aradaki bilgi sütunu (Tek el, Yardımlı, gösterge, deste), kenarda dikey oyuncu şeritleri, yuvaların yanında geçiş okları, beyaz taş + gri kabartma, dikey Seri/Çift Diz, Muti moru. Per bütün halinde sürüklenir (`placeGroupInRack`, testli), yandan alınan taşın kaybolması düzeldi. 219 backend + 51 frontend testi; tarayıcıda telefon yatay/dik ve tablette oynandı.

**2026-12-02 — (commit'lenmedi) 101 Okey ekranı baştan: gerçek 101 salonu görünümü.** Kullanıcı eski okey ekranını beğenmedi, örnek resim verdi (`ornek_resim.webp`, 101 Okey Plus). Masa artık PixiJS (tavla gibi): lacivert desenli zemin, ortada ızgaralı per alanı, sağda gösterge + deste, yan sütunlarda oyuncular ve atılan taşlar, altta tam genişlikte ahşap ıstaka, köşelerde Seri Diz / Çift Diz. Gösterge kendiliğinden gösteriliyor (tuş yok), coin/satın al yok, oyuncuya dokununca profil, avatar çevresinde süre halkası, sıra sesi ve tik tak, mesaj balonu, 4 kişilik masada mikrofon (Agora'da grup halinde). 219 backend + 50 frontend testi geçiyor; tarayıcıda (telefon yatay, telefon dik → çevrilmiş, tablet) bota karşı oynandı, iki oyuncuyla mesaj/mikrofon denendi. İleriki aşamalar (okeyi odalara bağlamak, ekonomi) `PLAN.md`'de.

**2026-12-01 — (commit'lenmedi) 101 Okey eklendi + tavla düzeltmeleri.** 101 Okey: 4 kişilik masa, gerçek kurallar ve cezalı puanlama, bot, eksik koltuğa bot (2-3 kişi 25 sn bekleyince), çıkanın yerine bot, hep yatay masa ve ıstaka. Tavla: "Tamam" kalktı (son hamlede sıra geçer), toleranslı bırakma, yatayda isimler üstte, turuncu geri al. Bütün oyunlarda tek bekleyene 30 sn'de bir "Botlarla oynamak ister misin?". 214 backend + 46 frontend testi geçiyor. Telefonda denenmesi bekleniyor.

**2026-11-28 (7) — CANLIDA (commit `103ff02`): tavla (PixiJS tahta, yatay kip, sesler), oyuncuyla/botla oyna, maçta sesli sohbet ve mesajlaşma.** Yayın öncesi kontroller: 201 backend + 46 frontend testi, ruff, pip-audit (açık yok), `alembic check` (şema değişikliği yok). Sunucuda yedek `deploy/backups/muti-2026-11-28_1604.sql.gz` → `git pull` → `docker compose up -d --build`; uygulama production kipinde açıldı, site/API/yeni JS/ses dosyaları 200, canlı sayfada modüller ve PixiJS hatasız yüklendi. GitHub CI sonucu bu bilgisayardan okunamadı (`gh` yok). md dosyaları her zamanki gibi commit dışı. Canlıda giriş yapıp oynanmadı (canlı hesaplara parola girmiyorum): kullanıcı telefonda deneyecek.

**2026-11-28 (6) — (commit'lenmedi) Tavlada yatay kip + maç içi mesajlaşma.** Maçta "📱 Yan çevir": Android'de tam ekran + ekran kilidi, olmazsa (iPhone) oyun ekranı CSS ile 90° çevrilir, tahta geniş ve pullar büyük. İki oyuncu 💬 ile yazışır (hazır cümleler + yazı), gelen mesaj kartın altında balon ve rozet. Sesli sohbet zaten vardı.

**2026-11-28 (5) — (commit'lenmedi) Hızlı oyunda "Oyuncuyla oyna / Botla oyna" seçimi + büyük renkli onay pencereleri.** Oyuncu arayana artık bot gelmiyor (bekler, istersen "Beklemeden botla oyna"); botla oyna beklemeden başlar. Maçtayken geri tuşu ve Pes et büyük yeşil/kırmızı tuşlu onay penceresi açar.

**2026-11-28 (4) — Tavla: ahşap sesler, maçta sesli sohbet, bot zorluğu, kapalı kapıda zarsız geçiş.** Pul/zar sesleri Kenney "Impact Sounds" ahşap vuruşları + tek zar düşüşleri (CC0). İki insan oyuncu maçta mikrofonla konuşabiliyor (bütün hızlı oyunlarda; Agora / mesh, aramadaki kodla). Bot kolay/orta/zor, oyuncunun puanına göre seçiliyor. Zar `random.SystemRandom` (işletim sisteminin şifreleme kalitesindeki kaynağı). Hamlesiz atış da yuvarlanıp soluyor; hiçbir zarla oynanamıyorsa zar attırılmadan sıra geçiyor.

**2026-11-28 (3) — (commit'lenmedi) Tavla tahtası PixiJS'e (WebGL) taşındı + gerçek kayıt sesler.** Tahta artık kalıcı bir canvas: pullar sprite, ekran saniyede ~60 kez çizilir, hamleler kayarak (ara duraklardan geçerek) gider, pullar hiç solmaz. Dokular kodla çiziliyor (damarlı ceviz, keçe, halkalı fildişi/abanoz pul, oyuk noktalı zar). Sesler Kenney "Casino Audio" (CC0) — `frontend/assets/sounds/backgammon/`. Tarayıcıda bota karşı denendi, konsol hatası yok.

**2026-11-28 (2) — (commit'lenmedi) Tavla: akıcı sürükleme, gerçekçi pullar, zar/pul sesi, süre dolunca otomatik oynama.** Sürüklenen pul parmağı geriden izliyordu (pulun geçiş efekti kopyaya da geçiyordu), düzeldi. Pullar SVG ile kenarlı, oyuklu, dokulu. Sesler Web Audio ile üretiliyor (dosya yok), 🔊 tuşu var. Süre dolunca hükmen yenilgi yerine tur otomatik oynanıyor; üst üste 3 kez olursa hükmen. Bot pulları hızlı oynuyor.

**2026-11-28 — (commit'lenmedi) Tavla gerçekçi tahta + bütün kurallar + sürükle-bırak.** Ahşap çerçeve, yeşil keçe, fildişi/abanoz pullar, noktalı ve yuvarlanarak gelen zarlar (hepsi CSS ile çizildi, resim yok). Başlangıç zarı, geri al / Tamam, tek sürüklemede iki zar, yardımlı / yardımsız kip, çift zarda iki zar (her hamlede yarısı solar). Testler ve tarayıcıda bota karşı oyun geçti.

**2026-11-24 (3) — (commit'lenmedi) Tavla eklendi (hızlı oyun, Türk tavlası tek el, mars).** Ana sayfadaki Tavla kartı `#/play/backgammon`. Zarı sunucu atar, zorunlu hamle kuralları sunucuda, bot var. 187 backend + 46 frontend testi geçiyor; tarayıcıda bota karşı oynandı. 1. aşama (eşleşme) commit `66746a4` (push edilmedi).

**2026-11-24 (2) — (commit'lenmedi) Hızlı oyun 1. aşama: eşleşme + bot + istatistik/Elo (Dört Bağla, Taş-Kağıt-Makas).** Ana sayfadaki kartlar `#/play/:oyun` ekranına gider: lobi → rakip aranıyor → maç → sonuç. 12 sn'de rakip çıkmazsa Muti Bot. Oyunlar ücretsiz (kullanıcı kararı). 180 backend (%95) + 46 frontend testi geçiyor; tarayıcıda bota karşı ve iki hesap birbirine karşı denendi. Sırada: Ludo (PLAN.md 2. aşama).

**2026-11-24 — (commit'lenmedi) Animasyon sistemi: hediye ve giriş animasyonları panelden yönetiliyor (Lottie + SVGA 2.x + isteğe bağlı mp3).** Panel → Animasyonlar: yükle, önizle, ses ekle, hediyeye / giriş efektine bağla. 15 başlangıç animasyonu LottieFiles'tan ücretsiz (Lottie Simple License), hediyelere ve giriş efektlerine bağlı. Odada ve canlı yayında ortak oynatıcı `js/fx/`. 172 backend testi (%95) + 46 frontend testi geçiyor, tarayıcıda denendi. Sırada: oyunlar (eşleşme, rakip arama); güvenlik en sona.

**2026-11-23 (2) — (commit'lenmedi) Aramada/canlıda görüntünün kendiliğinden durması düzeltildi (`voice/playback.js`).** **2026-11-23 — (commit'lenmedi) Canlı yayın ve aramalar küçültülebiliyor; oda/yayın/arama için sağ altta kare mini pencere.** Tarayıcıda denenmesi bekleniyor.

**2026-11-10 (8) — CANLIDA (commit `8b90812`): coin bayileri, gelir oranları, tam ekran canlı yayın, sesli/görüntülü arama düzeltmeleri.** Kullanıcı sunucuda yedek → `git pull` → `docker compose up -d --build` yaptı, telefonlarda denedi: "her şey çok güzel çalışıyor". GitHub CI'daki tek kırmızı, süreye bağlı eski bir testti (`test_leaving_on_purpose_frees_seat_at_once`, bekleme 3 sn → 10 sn); düzeltme ve `start.bat` (önbelleksiz `dev_server.py`) commit `65d2b54` ile gitti, CI yeşil. Sırada: geliştirmeye ara, kod okuma dersleri.

**2026-11-10 (7) — Telefonda "Bağlantı kurulamadı" sebebi bulundu.** Kullanıcı yeni kodu canlıda değil, bilgisayarda `start.bat` + telefondan `http://192.168…` ile denedi (canlı site 4 Kasım kodunda, 3 commit push edilmemiş). Tarayıcılar mikrofon/kamerayı yalnızca https ya da localhost'ta açar; bu yüzden telefonda arama, görüntülü arama ve canlı yayın açılmıyor. Kod artık bu durumda gerçek sebebi söylüyor (`js/voice/secure.js`). "Canlıdan girince ana sayfaya atıyor": telefon eski `app.js`'i önbellekten kullanıyor (eski dosyada `#/live/` yok); `start.bat` artık önbelleği kapatan `frontend/dev_server.py` ile açılıyor. Gerçek Agora ile (127.0.0.1) canlı yayın, görüntülü arama ve sesli oda çalıştı; test yanlışlıkla kullanıcının açık yerel backend'ine bağlandı ve yerel `app.db`'ye deneme verisi yazdı (muti yayıncı onaylandı, 2 deneme odası, muti↔mert görüntülü arama).

**2026-11-10 (6) — Kameralı yayın tam ekran tek yayıncıya çevrildi (Bigo/TikTok canlısı gibi), commit edilmedi.** Kullanıcı oda üstündeki kamerayı beğenmedi: "insanlar yüzlerini göstererek yayın yapacak". Yeni `#/live/:id` ekranı; oda türü `Room.kind` (`voice`/`live`, migration `3074cf31e770`). Ses + görüntü tek Agora kanalında (izleyici dakikası bir kez sayılır, dudak senkronu sorunu yok). Odalar > Canlı'da "Canlı yayın aç" tuşu; yayına çıkınca takipçilere bildirim. Sesli odadaki kamera katmanı kaldırıldı. 147 backend (%95) + 24 frontend testi geçiyor; başsız Chrome'da iki hesapla yayın → izleme (ses+görüntü) → sohbet → hediye → panelden kapatma denendi, konsol hatası yok. **Yerel `app.db` için `alembic upgrade head` gerekiyor** (rooms tablosuna yeni sütun). Agora ile gerçek cihazda denenmedi.

**2026-11-10 (5) — Yol haritası 2, 5 ve 7 bitti, commit edilmedi.** (7) Gelir oranları: bağımsız yayıncı %50, ajans yayıncısı %60 + ajans komisyonu (hediye değerinin %0-15'i, bizim payımızdan), uygulamaya en az %20 kalmazsa sunucu açılmaz; ajans payı her hediyede `agency_earnings` tablosuna yazılır, ay sonu ödemesi bunların toplamı. (2) Coin bayileri: panel bayi tanımlar/askıya alır/stok yükler (ödenen tutar + dekont no), bayi uygulamadaki `#/dealer` panelinden kullanıcıya coin gönderir; günlük sınır tek UPDATE ile, misafire satış yok; cüzdanda resmi bayi listesi. (5) Kameralı yayın: oda sahibi onaylı yayıncıysa ve koltuktaysa kamerayı açar; görüntü ayrı kanalda (Agora `live-<id>`, mesh'te yayıncıdan izleyicilere, en fazla 8), ses her zamanki oda sesinden; panelden "Yayını kapat". 147 backend + 24 frontend testi geçiyor, ruff temiz, migration `5565beefb53c`. Başsız Chrome'da iki hesapla denendi (bayi satışı, kameralı yayın yayıncı→izleyici, panel sayfaları), konsol hatası yok. Agora ile kameralı yayın gerçek hesapla denenmedi.

**2026-11-10 oturum sonu — Bu oturumun işleri bitti, kullanıcı kontrol etti ("baya iyi").** Yapılanlar (ayrıntı Kayıtlar'da (3) ve (4)): (1) profil fotoğrafı / kapak / anı / oda kapağı / sohbet fotoğrafı yalnızca gerçek yüklemeyle, ortak `js/photo-upload.js` + izin paneli (galeri/kamera); hazır görsel listesi ve `demo/content.py` silindi; (2) Mesajlar rozetleri "son bakıştan beri yeni" sayıyor (`inbox_seen`, migration `4e1bf3823938`); (3) Odalar sekmesi/tür/ülke adreste, geri tuşu aynı sekmeye döner; (4) geri dönünce kaydırma konumu bütün sayfalarda korunur. 143 backend + 24 frontend testi geçiyor. Kod değişiklikleri kullanıcı tarafından `git add` ile hazırlandı (oturum sonunda commit henüz görünmüyordu); md dosyaları her zamanki gibi commit dışı. Canlıya henüz çıkılmadı: canlıda `alembic upgrade head` (Dockerfile açılışta yapıyor) yeni tabloyu ekler. Sırada: kullanıcı başka bölümlere geçecek.

**2026-11-10 (4) — Sohbette fotoğraf da aynı izin/galeri/kamera akışında; Odalar sekmesi (Ben/Keşfet/Canlı + tür + ülke) adreste tutuluyor, odadan geri dönünce aynı sekmeye ve aynı kaydırma konumuna gelinir (bütün sayfalarda). Commit edilmedi; geri tuşu başsız Chrome'da denendi.**

**2026-11-10 (3) — Fotoğraf yükleme yalnızca gerçek fotoğrafla + Mesajlar rozetleri düzeldi, commit edilmedi.** Profil fotoğrafı, kapak, anı ve oda kapağında hazır (mock) görsel listesi kalktı; ortak `js/photo-upload.js` (izin paneli → galeri/kamera → küçült → yükle). Mesajlar'daki İstek/Etkinlik/Ziyaretçi rozeti artık "son bakıştan beri yeni" sayar (yeni tablo `inbox_seen`, migration `4e1bf3823938`). 143 backend testi (%95) + 24 frontend testi geçiyor, ruff temiz. Tarayıcı eklentisi bağlı değildi: ekranlar elle denenmedi, uçlar curl ile denendi.

**2026-11-10 (2) — Yol haritasının 1, 3 ve 4. maddeleri bitti, commit edilmedi.** Geri tuşu, Ben düzeni (Yayın odam + Ajans + "Yayıncı ol"), dört yerde fotoğraf yükleme, yayıncı başvurusu/onayı, ajans ay sonu komisyonu (bizim payımızdan). 142 backend testi (%95 kapsam) + 24 frontend testi geçiyor, ruff temiz; güvenlik incelemesinde bulunan iki açık kapatıldı. Yeni migration `7d7539b03ce2` (ajans üyeleri yayıncı sayılır). Yol haritası `YOL_HARITASI.md`; sırada **2. madde: coin bayileri**. Kullanıcının yerel `app.db`'sine eksik sütunlar elle eklendi (giriş hatası çözüldü). Odadan çıkma/küçültme de artık önceki sayfaya döner.

**2026-11-10 — Odalar (Ben / Keşfet / Canlı) + sohbet (saat, sesli mesaj, hediye, ücretli sesli/görüntülü arama) bitti, commit edilmedi.** 136 backend testi (%95 kapsam) + 24 frontend testi geçiyor, ruff temiz; başsız Chrome'da iki hesapla bütün akış denendi (konsol hatası yok). Yeni migration `69c371244557` (ülke, oda ziyaretleri, mesaj türleri, aramalar; eski hesaplar TR). **Yerel `backend/app.db` eski şemada:** yeni sütunlar yok, sunucu açılınca hata verir → ya `app.db` silinip örnek veri yeniden yüklenir ya da `alembic upgrade head`. Sırada: kullanıcı bakacak → commit → push → canlı (canlıda `media_data` volume'u eklendi, `docker compose up -d --build` yeter). Çeviri bu turda yok (kullanıcı "boşver" dedi).

**2026-11-05 — CANLIDA: arayüz yenileme + Anılar + bakım turu (commit `3835106`).** Canlı veriler korundu (yayın öncesi yedek alındı, kullanıcı/işlem sayıları aynı); md dosyaları GitHub'a gönderilmedi. Örnek anılar artık yalnızca yerel demoda yüklenir.

**2026-11-04 — Bakım turu: ölü kod silindi, sık çalışan sorgular hızlandırıldı, commit edilmedi.** Davranış değişmedi: 127 backend + 21 frontend testi geçiyor, eski ve yeni hesapları aynı veritabanında karşılaştıran 184 denklik kontrolü birebir aynı, ekranlar tarayıcıda gezildi (konsol hatası yok). Yan bulgu: son commit'te mock katmanı silinirken `api.js` içindeki `ApiError` sınıfı da gitmişti; giriş yapılmamış tarayıcıda uygulama hiç açılmıyordu, sınıf geri kondu. `KOD_OKUMA.md` kaldırıldı. Kullanıcıya kalan: `.claude/worktrees/voice-mic-logs` eski çalışma kopyası ve dalı (içeriği ana dalda), silmek isterse `git worktree remove` + `git branch -D`. Sırada: kullanıcı bakacak → commit → push → canlı.

**2026-11-05 — Dört ekran TopTop ekran görüntülerine göre yeniden çizildi, commit edilmedi (kullanıcı "commit atma" dedi).** Muti: avatar + bakiye → günlük giriş şeridi → Klasik oyunlar (3 sütun, 8 + Diğer) → Sana Özel. Odalar: Benim / Keşfet sekmeleri; Keşfet = etkinlik şeridi → Yayın odam + Ajans kutuları → filtre çipleri → Popüler → oda satırları; sağ üstte günlük giriş, sıralama, arama. Anılar: Benim / Önerilen + zil, TopTop tarzı kart (takip +, çipler, küçük görsel, Sohbet), yüzen + düğmesi. Mesajlar: 4 yuvarlak kısayol (arkadaşlık isteği, etkinlik, bildirim, ziyaretçi) + rozetli satırlar. Headless Chromium ile 5 ekran çekildi, konsol hatası yok. Sırada kullanıcı bakacak.

**2026-11-04 gece — Arayüz kullanıcının isteğine göre kuruldu + frontend sadeleştirildi, commit edilmedi.** Beş sekme: Muti · Anılar · **Odalar (ortada)** · Mesajlar · Profil. Muti: bakiye → Sana Özel (havuz odaları) → Oyunlar (16, görsel). Odalar: Yayın odam + Ajans → Popüler → Diğer odalar (filtreli kart listesi). Anılar: Keşfet / Takip Ettiklerim. Mesajlar: üstte istekler/bildirimler/ziyaretçiler, satırda üç nokta. Profil: Paylaştıklarım / Hakkımda. **Mock katmanı tamamen silindi** (`USE_MOCK`, `mock-data.js`, `mockApi`, sahte oda kanalı); ölü CSS temizlendi. Headless Chromium ile denendi (konsol hatası yok); sırada kullanıcının bakması → commit → push → canlı.

**2026-11-04 — Kullanıcı 11-03 arayüzünü beğenmedi; yeni düzen yapıldı, commit edilmedi.** Alt çubuk: Muti · Anılar · **Odalar** (ortada) · Mesajlar · Profil ("Oda Aç" düğmesi kalktı; oda Yayın odam ekranından açılır). Ana sayfa: küçük oda şeridi → oyunlar → Instagram tarzı Anılar akışı (yorumlu). Odalar sekmesi: Yayın odam + Ajans → kısayollar → Popüler → filtreli (Oyun, Canlı PK...) uzayan oda listesi. Profilde takipçi/takip listeleri. Tarayıcıda denenemedi (Chrome eklentisi bağlı değildi); sırada kullanıcının bakması, sonra commit → push → canlı (yeni migration açılışta çalışır).

**2026-11-03 — Arayüz yenileme bitti, commit edilmedi.** Yeni ana sayfa, Anılar sekmesi, mesajlarda istekler/bildirimler/ziyaretçiler, Instagram düzeninde profil, Yayın odam ekranı ve başvurulu, seviyeli ajans sistemi hazır (kayıt aşağıda). Testler ve tarayıcı denemesi geçti. Sırada: kullanıcı bakacak, beğenirse commit → push → canlıya alma (migration açılışta kendiliğinden çalışır). Sonraki büyük iş sırası: oyunlar, yayın, ekonomi.

**2026-10-31 akşam — Agora işi kapandı, canlıda (commit `f637af3`).** Kullanıcı iki cihazda denedi, "buglar çözüldü" dedi. **Sıradaki iş sırası (kullanıcı kararı):** (1) arayüzü baştan güzelleştirmek, (2) oyunlar, (3) yayın, (4) ekonomi. Küçük açık: yayın sonrası açık sekme eski kodla kalıyor; sürüm kontrolü önerildi, kullanıcı henüz onaylamadı.

**2026-10-31 — Ses dayanıklılığı bitti, commit ve canlıya alma bekliyor.** Agora'nın bilinen yeniden bağlanma açıkları kapatıldı (kayıt aşağıda). Kod çalışma klasöründe; commit, `git push` ve canlıya alma kullanıcıda. Aynı hesap ikinci cihazdan odaya girince eski cihaz çıkarılır (kullanıcı kararı). Bekleyen öneriler: bilgisayarda mikrofon seçimi, mikrofon açık ama ses yoksa "Sesin gitmiyor" uyarısı. Canlı logları henüz incelenmedi.

**2026-10-31 — Oda küçültme ve ses hata kaydı canlıda (commit `9c2ade7`).** Canlıda mikrofon sorunu backend kaydında görünmüyor: koltuk ve ses isteklerinin hepsi 200. Tarayıcıdaki ses hataları artık `voice_client_event` adıyla sunucu kaydına yazılıyor. Sırada: kullanıcı canlıda deneyecek, kayda göre hata düzeltilecek. CI sonucu bu ortamdan okunamadı (`gh` yok); yerelde ruff, 107 test ve %94,8 kapsam geçti. Kullanıcı bu kritik işlerin kodunu Claude'un yazmasını istiyor; kendisi öğrenmek için ayrı sıfır proje açacak.

**2026-10-30 — Oda küçültme (frontend bitti, commit edilmedi).** Odada iki tuş var: küçült ve çık; küçültülen oda arka planda çalışır, sağ altta yuvarlak balon çıkar. Sırada backend: Agora ses iznini yalnızca odaya bağlı olana vermek ve izin süresini kısaltmak (1 saat fazla). Kullanıcı karar verecek; 3. madde (süre sınırı) tartışmalı. Canlıda `AGORA_CUSTOMER_ID/SECRET` girili mi bakılmadı.

**2026-10-28 — Yönetim paneli rolleri (dal `admin-roles`, commit edilmedi).** Panel artık tek sayfa ama role göre: `admin` / `moderator` / `finance`. Panele girerken şifre ayrıca sorulur; 15 dk hareketsizlikte kilitlenir; ban, bakiye, VIP, katalog, duyuru, rol verme için şifre son 5 dk içinde girilmiş olmalı. Ekip ve İşlem Kaydı sayfaları eklendi. Sırada: kullanıcı tarayıcıda deneyecek → beğenirse commit/push → canlıda migration (`alembic upgrade head` açılışta kendiliğinden). Yerel `backend/app.db` şema değiştiği için `app-20261028.db.bak` adıyla kenara alındı. Panel ayrı adrese taşındı (`admin.mutishow.tech`, kod hazır); kullanıcı DNS'e `admin` A kaydını ekleyecek, commit/push ve sunucu güncellemesini kendisi yapacak.

**2026-10-27 — Öğrenme dersleri: 20 dersin hepsi bitti.** Sıradaki (2026-10-28): yönetim paneli + küçük değişiklikler (iş listesinden); güncelleme akışı (commit → push → CI → sunucuda `git pull` + `docker compose up -d --build`) kullanıcının kendi eliyle pratikte yapılacak. Sonra kendi elle yazacağı küçük yerel proje. Defter: `learning/app-dersleri/README.md` (öğrenilenler + 10 maddelik iş listesi).

**2026-10-23 gece — CANLIDA: https://mutishow.tech** (Hostinger VPS 187.126.11.90, Docker Compose: app + PostgreSQL + Caddy, vitrin modu, ses Agora). Güncelleme: push → sunucuda `cd /root/Muti && git pull && cd deploy && docker compose up -d --build`. Kalan: yönetici hesabı, otomatik yenilemeleri kapatmak, legal.html.

**2026-10-23 akşam — Yayın: VPS + sslip.io.** Railway kesintide (yeni hesap kapalı). Kod hazır: vitrin modu (`SHOWCASE_DATA`), `deploy/` (compose + Caddy + yedek). Sırada: kullanıcı VPS kiralayacak, adımlar birlikte (Docker kur → repo çek → `deploy/.env` → `docker compose up -d --build`).

**2026-10-23 — Agora ses sağlayıcısı çalışıyor.** Kullanıcı Agora hesabını açtı, `backend/.env`'e `VOICE_PROVIDER=agora` + App ID/Certificate yazdı; gerçek hesapla ses denendi, geliyor. Sırada: yayın (bugün için Railway önerildi, VPS sonra). Ağdaki başka bilgisayardan `http://192.168.x.x` ile mikrofon için Chrome `unsafely-treat-insecure-origin-as-secure` gerekir; yayında https olacak.

**2026-10-22 — Karar: önce öğrenme, sonra yayın.** Kullanıcı bugün `learning/README.md` haritasındaki kavramları çalışacak. Sonraki adım: (1) ses için Agora sağlayıcısı (`app/voice/agora.py` + `js/voice/agora.js`, `.env` `VOICE_PROVIDER=agora`, `AGORA_APP_ID`, `AGORA_APP_CERTIFICATE`; mesh'in kalabalık oda ve TURN sorununu çözer, ücretli), (2) Railway yerine VPS (KVKK için Türkiye'de olabilir): alan adı + Ubuntu + Docker Compose (uygulama + PostgreSQL + Caddy ile otomatik https) + günlük yedek. Adımlar kullanıcıya her komut açıklanarak birlikte yapılacak.

**2026-10-21 akşam — Yayın beklemede, öğrenme aşaması:** Kullanıcı yayından önce projedeki kavramları tek tek öğrenmeye karar verdi (harita: `learning/README.md`). Railway kurulmadı; kullanıcı hazır olunca devam. Railway mı VPS mi sorusu açık (KVKK: Railway yurt dışında).

**2026-10-21 — Web yayınına hazırlık (A grubu, kod tarafı bitti):** Karar: önce yalnızca web, mobil sonra. Açık beta (coin ücretsiz, gerçek para yok), hosting Railway (GitHub'a push → CI → otomatik yayın), alan adı yok (Railway'in verdiği https adresi). Kod hazır; sırada kullanıcının Railway hesabı ve kurulum (adımlar aşağıdaki kayıtta). Yasal metin taslağı `frontend/legal.html` içindeki [köşeli parantez] yerleri kullanıcı dolduracak.

**Aşama:** Web demo. Frontend ekranları hazır ve gerçek backend'e bağlı (`USE_MOCK = false`).

**Çalışan:** giriş/kayıt/misafir, oda listesi, oda içi sohbet, koltuklar, zar ve rulet oyunları, kademeli hediye animasyonları, hediye gönderme, coin satın alma, özel mesajlar (anlık bildirimli), kullanıcı takibi, oda takibi, profil ve profil düzenleme, cüzdan, **gerçek ses (WebRTC, mesh)** ve konuşan koltukta halka, kişi arama, bildirim merkezi, ayarlar (şifre değiştirme, engellenenler, hesap silme), engelleme ve şikâyet, seviye sistemi, yayıncı geliri (elmas → coin), oda rolleri (oda sahibi, yönetici, VIP) ve tam moderasyon: dinleyici listesi, koltuk kilitleme, koltuktan indirme, koltuğa davet, başkasının mikrofonunu kapatma, sohbette süreli susturma, mesaj silme, odadan atma, oda ayarları, odayı kapatma.

**Kod okuma turu (2026-10-14):** Auth, oda listesi akışı (`list_rooms` → `present_rooms` → `realtime/state.py`) ve `room_socket` okundu. Sırada ekonomi (`gift_service`, `wallet_service`) derinlemesine; diğer router/servisler yüzeysel; sonra `hub.py`.

**Ana sayfa (2026-10-18):** kullanıcının verdiği referans görsele göre yeniden tasarlandı. Alt çubuk: Ana Sayfa · Mesajlar · (+) · Cüzdan · Profil.

**2026-10-18 planı tamamlandı:** (1) Profili Düzenle + Oda Takip Et, (2) oda rolleri ve moderasyon, (3) özel mesajlarda anlık bildirim, (4) rulet oyunu ve hediye animasyonları.

**Kod nerede:** GitHub, private repo `tahayasinakbay460-spec/Muti` (dal `main`). Commit mesajlarına Claude/Co-Authored-By satırı eklenmez.

**2026-10-19 kullanıcı kararı:** Sıra şöyle değişti: (1) moderasyonu tamamla ✅, (2) gerçek ses (WebRTC) ✅, (3) eksik temel özellikler: arama, ayarlar ekranı, bildirim merkezi, engelleme ve şikâyet, yayıncı geliri, seviye sistemi ✅. Commit edildi (GitHub'a gönderilmedi).

**Öğrenme (2026-10-19):** `learning/websocket/` dersleri hazır (WebSocket temeli). Sırada: ses sinyali WebSocket'te nasıl taşınıyor, sonra ses sunucuları.

**Yarın buradan devam (2026-10-20):** Kayıtlar bölümünün en üstündeki "Gün özeti" kaydını oku: önerilen sıra, kararlar, açık sorular orada.

**Yapılmayanlar listesi (2026-10-19 akşam, kullanıcıyla konuşuldu):**
- *Ürün:* Ludo/Domino/UNO/101 Okey gibi büyük oyunlar; fotoğraf yükleme (avatar, mesajda resim/ses); profil duvarı ve başarımlar hâlâ sabit içerik (`demo/content.py`); şifremi unuttum, e-posta/telefon doğrulama, Google/Apple ile giriş; çok dil; arkadaş eşleştirme; yönetici rol seviyeleri ve panelden banner/mağaza/VIP fiyatı düzenleme; rulet/zar hız sınırı sessiz atıyor; mock modu yeni özelliklerin çoğunda eksik.
- *Para:* gerçek ödeme (App Store / Google Play satın alma doğrulaması, web için ödeme sağlayıcısı), gerçek abonelik (VIP şu an coinle), elmas → para çekimi ve ajans komisyon ödemesi (KYC, fatura).
- *Altyapı:* hosting + alan adı + HTTPS, PostgreSQL + Alembic migration (şema değişince veritabanı siliniyor), Redis (oda durumu, banlılar, sayaçlar; birden fazla sunucu), Docker, TURN (coturn), LiveKit canlı deneme, zamanlanmış işler (etkinlik ödülü, eski mesaj silme), veritabanı yedeği, HTTP hız sınırı, frontend önbellek başlıkları, log toplama + Sentry + uyarılar, yük testi, kendi görsellerimiz.
- *Mobil:* iOS/Android uygulaması yok; push bildirim; mağaza hesapları ve incelemesi.
- *Hukuk:* KVKK aydınlatma metni, gizlilik politikası, kullanım şartları; yaş sınırı; küfür/içerik filtresi; yöneticinin mesaj okuma politikası; şanslı hediye ve hazine sandığı (parayla alınan coinle rastgele ödül) için olasılıkların gösterilmesi ve şans oyunu mevzuatı kontrolü.

**Yönetim paneli (2026-10-19 akşam):** masaüstü panel `frontend/admin.html` (giriş: `admin` / `demo1234`); finans grafikleri, para hareketleri, kullanıcı yönetimi, bütün özel mesajlar ve oda sohbet geçmişi (DEMO, KVKK notu), katalog düzenleme, duyuru.

**İşletme (2026-10-19):** yönetim paneli ve ajans sistemi hazır; hedef özelliklerin dört grubu da tamam. Sırada: genel eksik/fazla değerlendirmesi ve canlıya çıkış yol haritası (kullanıcı hiç ürün yayınlamadı; adımlar sade anlatılacak).

**Oda içi eğlence (2026-10-19):** PK, Dört Bağla, Taş-Kağıt-Makas, birlikte izleme, karaoke sırası hazır. Sırada 4. grup (ajans, admin paneli), ardından genel eksik değerlendirmesi ve canlıya çıkış yol haritası.

**Bağlılık sistemleri (2026-10-19):** günlük giriş, görevler, aile (sohbetli), CP, sıralamalar, etkinlikler hazır. Sırada 3. grup (oda PK'si, yeni oyunlar, karaoke/birlikte izleme), sonra 4. grup (ajans, admin paneli).

**Gelir sistemleri (2026-10-19):** mağaza (çerçeve, giriş efekti, sohbet balonu), VIP (3 kademe, günlük ödül), şanslı hediye, hazine sandığı, hediye paketleri hazır. GitHub'da CI var (`.github/workflows/ci.yml`). Kullanıcı CLAUDE.md "D. Hedef Özellikler" 2-4. grupların da yapılmasını istedi; sırada 2. grup (günlük giriş ödülü/görevler, sıralamalar, aile, CP, etkinlikler).

**Sıradaki adım:** demo yayını ve giriş hız sınırı (aşağıdaki plan). Yayında ses için kendi TURN sunucumuz (coturn) gerekecek; https zorunlu (tarayıcı mikrofonu yalnızca güvenli adreste açar). WebRTC sağlayıcı değiştirilebilir kurulacak: bugün kullanılan servis ileride açık kaynak bir servisle ya da başka bir sağlayıcıyla değiştirilebilmeli. Demo yayını bunlardan sonra.

**Demo yayını planı (2026-10-18'de yazıldı):** Müşteri bu hafta uygulamayı canlı görmek istiyor. Görüşmenin günü henüz belli değil; başlarken sorulacak. Sırayla:

1. **Demo yayını.** Ücretli, uyumayan hosting onaylandı (bütçe ~500 TL). Yapılacaklar:
   - Backend tek sunucuda çalışmalı (canlı durum bellek içi).
   - Frontend'de API/WS adresi ayarlanabilir olmalı ve `https` / `wss` kullanılmalı.
   - Yayın adresi CORS'a eklenmeli.
   - Demo verisiyle çalışan ayrı bir ayar modu (staging) gerekli, çünkü `production` modu demo modunu reddediyor.
2. **Giriş denemelerine hız sınırı.** Link herkese açılacağı için gerekli; demo hesapların parolası herkesçe bilinen `demo1234`.
3. **Gerçek ses (WebRTC).** Müşteri görüşmesine yetişirse.
4. **Kısa kod okuma.** Bugün eklenenler, özellikle WebSocket akışı (`room_socket`, `user_socket`, `hub`, `games`).

Bu bir demo yayını, mağaza yayını değil. Gerçek ses, gerçek ödeme ve kendi görsellerimiz henüz yok.

### Henüz elle denenmeyenler

- Telefondan erişim denenmedi. Windows Güvenlik Duvarı 8000 ve 5500 portlarına izin vermeli.

### Eksik özellikler

| Eksik | Not |
|---|---|
| TURN sunucusu | Ses mesh ile çalışıyor; sıkı ağlarda (bazı mobil operatörler, şirket ağları) doğrudan bağlantı kurulamazsa TURN gerekir. coturn kurulup `VOICE_TURN_URLS` / `VOICE_TURN_SECRET` doldurulacak |
| Kalabalık oda sesi | Mesh ~30 kişiye kadar. Kalabalık odalar için `VOICE_PROVIDER=agora` (önerilen, gerçek hesapla henüz denenmedi) ya da `livekit` hazır |
| Elmasların gerçek paraya çekimi | Ödeme altyapısı ve kimlik doğrulama (KYC) gerekir; `WITHDRAWALS_ENABLED=false` |
| Kullanım koşulları / gizlilik politikası sayfaları | Ayarlarda "yakında" diyor; mağaza yayını için zorunlu |
| Uygulama kapalıyken bildirim (push) | Anlık bildirim yalnızca uygulama açıkken (/ws/me bağlıyken) çalışır; mobilde APNs/FCM gerekir |
| Bilardo, 101 Okey, Candy | Ana sayfada kartları var, "Yakında" diyor. Oynanabilen oyunlar: Zar, Rulet |
| Admin uçları | Uygulama geneli yönetim (kullanıcı banlama, şikâyet inceleme) yazılmadı; oda içi moderasyon var |
| HTTP hız sınırı | Özellikle giriş denemeleri için gerekli |
| Görsel yükleme | `assets/` içindeki görseller hâlâ yer tutucu |

### Bilinen davranışlar

- Bağlantısı kopan kullanıcının koltuğu hemen boşalır; kısa kopmalar için bekleme süresi yok.
- Hiç WebSocket açmadan REST ile koltuğa oturan kullanıcı koltukta kalır.

### Demo kısayolları

Kodda "DEMO KISAYOLU" diye işaretlidir. Mobil/canlı aşamasında değiştirilecek.

| Kısayol | Yeri | Canlıda olması gereken |
|---|---|---|
| SQLite | `core/config.py` | PostgreSQL (`postgresql+asyncpg://`) |
| Tablolar `create_all` ile oluşuyor | `main.py` | Alembic migration |
| Oda durumu, odadan atma yasakları, sohbette susturma, mikrofon engeli, koltuk davetleri, son 50 sohbet mesajı, rulet turları, oda ve kişi yayınları bellek içi (tek sunucu süreci) | `realtime/state.py`, `realtime/hub.py` (`RoomHub`, `UserHub`), `realtime/games.py` | Redis (aynı sözleşmeyle `RedisRoomStateStore`, pub/sub; yasaklar süreli anahtar) |
| Satın alma ödeme doğrulamadan coin ekliyor | `wallet_service.purchase` | App Store / Google Play makbuz doğrulama |
| Banner ve profil ekleri sabit içerik | `demo/content.py` | Tablo + servis |
| Avatar ve kapak yalnızca hazır listeden seçiliyor | `demo/content.py` (`AVATAR_CHOICES`, `COVER_CHOICES`) | Görsel yükleme (object storage + boyut/tür kontrolü) |
| Zaman etiketlerini ("3 gün önce") sunucu üretiyor | `core/timefmt.py` | İstemci `created_at` alanından üretir |
| Oda sırası ve liderlik her istekte hesaplanıyor | `state.room_ranks`, `gift_service.list_top_gifters` | Redis sorted set |
| Örnek odalarda sahte dinleyici sayısı | `demo/seed.py` | Kaldırılır |

---

# Kayıtlar

## 2026-12-25 — Mesajlar, etkinlikler, panel, Coins Bank, 3D animasyonlar (YERELDE)

**Amaç:** Kullanıcı: "mesajlar Instagram gibi olsun; yılbaşına ve ilk açanlara özel çok etkinlik; admin profesyonel olsun (etkinlik ekle/çıkar, tema değiştir, kim ne kadar yatırdı, dönen dünya haritası); Coins Bank App Store'a takılmasın; animasyonlar çok gerçekçi olsun".

**Ne yapıldı:**

- **Mesajlar:** yalnızca "Görüldü"; sola çekince saatler; Bugün/Dün/gün başlıkları; mesaj silme (benden / herkesten), sohbet silme, mesaj ve sohbet sabitleme (en çok 3).
- **Etkinlikler:** `theme` (8 afiş), `steps` (basamaklı ödül; `POST /events/{id}/claim`, `event_claims` ile bir kez), para harcamadan katılınan `games_won` ve `checkin_days` türleri; geri sayım, kürsü, "bir üst sıraya X kaldı", odada kısayol.
- **Panel:** Yılbaşı (4) ve Açılış (5) hazır paketleri, canlı afiş önizlemesi, kopyalama, dağıtılacak coin hesabı; Uygulama Teması (6 renk + kar/kalp/konfeti, `app_settings` `appearance`, `/app-info` ile gider); Finans → `/admin/finance/topups` ve dönen küre (`globe.js`, Natural Earth, kamu malı).
- **Coins Bank:** cüzdandan çıktı, `#/coins-bank` (profil ☰). Mağaza uygulamasında (`IS_STORE_APP`) sayfa, menü ve bayi paneli hiç yok; orada yalnızca mağaza ödemesi olacak.
- **3D animasyonlar:** gül, kalp, taç, klasik araba, yat, şato, roket, gezegen (`tools/gift-art`, hareketli WebP). Yeni biçim `webp`; canlıdaki eski başlangıç animasyonlarının yerini kendiliğinden alır, personelin seçtiğine dokunmaz. Ejderha, kahve, pasta, zar eski hâlinde.
- Migration `c06ced109d63`.

**Doğrulama:** backend 336, frontend 64, tarayıcı 41 test; geçiş eski yerel veritabanının kopyasında denendi; ekran görüntülerine bakıldı.

**Açık kalanlar:** gerçek telefonda deneme; ülke bilgisi profilden (IP'den değil); "yaklaşık değer" tahsilat değil, gerçek ödeme bağlanınca gerçek tutar yazılacak; ücretsiz etkinliklerde bota karşı kazanmak sayılır ve çok hesap açan her hesapta ödül alabilir (kişi başı üst sınır var).

## 2026-12-23 — Parmak Futbolu: dizilişler ve kapalı santra (CANLIDA, `234d777`)

**Amaç:** Kullanıcı: "bu düzende direkt gol oluyor, can sıkıcı; 5-10 hazır düzen olsun, isteyen kendi düzenini kursun".

**Ne yapıldı:**
- Ölçüm: eski dizilişte santradan denenen 1350 vuruşun 60'ı direkt goldü.
- 7 hazır diziliş (Kutu, Kanatlar, Hücum, Çapraz, Zincir, Çift kaleci, Çekiç) + pulları sürükleyerek "Kendi dizilişim". Sunucu `games/soccer_formations.py`, ekran `js/games/soccer-formation.js`.
- Kurallar: kendi yarı sahası, üst üste gelmez, topa en az 210, ceza sahasında en fazla 2 pul.
- Girişte "Dizilişim" tuşu; maçta Ayarlar → Dizilişim (sonraki santrada geçerli, rakip görmez). Seçim cihazda saklanır, `play:queue` içinde `setup` ile gider (`GameEngine.prepare`). Bot rastgele hazır diziliş seçer.
- Diziliş tek başına yetmedi (topa dümdüz vuruş savunmacılardan sekip giriyordu): santra vuruşunda iki kale de kapalı, sarı bantla gösterilir.
- Yerel `app.db` yedeklendi (`backend/app.db.bak-20261223`) ve `e926d7bef916` sürümüne geçirildi.

**Doğrulama:** bütün backend testleri, 64 frontend, 37 tarayıcı testi, ruff; ekran görüntüleri. 16 bot maçı: 61 gol, maç başına ortalama 21 vuruş.

**Açık kalanlar:** gerçek telefonda ve iki gerçek oyuncuyla denenmedi; diziliş hesaba değil cihaza kayıtlı.

## 2026-12-20 (3) — Amar düzeni: yalnızca onaylı yayıncı kazanır, ajans kodu, ucuz mesaj

**Amaç:** Herkes mesaj ve aramadan kazanmasın, yalnızca onaylı yayıncı kazansın; mesaj ucuz olsun.

**Yapılan:**
- Aramada arayan her zaman öder, aranan yalnızca onaylı yayıncıysa kazanır (`call_service`).
- Mesaj varsayılanı 5 → 2 coin, ücretsiz hak 3 → 5 (`schemas/settings.py`).
- Yayıncı başvurusunda isteğe bağlı ajans kodu; onaylanınca doğrudan ajansa bağlanır, ajans sahibine bildirim gider (migration `e926d7bef916`). Panelde başvurunun altında ajans adı görünür.
- Ajans hedefi ve seviyesi hediye + mesaj + arama kazancını sayar.

**Doğrulama:** 306 backend testi (kapsam %94,70), 61 frontend, 36 tarayıcı testi geçti; ruff temiz; migration ileri/geri denendi.

**Açık kalanlar:** Commit, push ve yayın yapılmadı; yerel `app.db` yeni migration'a yükseltilmedi; canlıda kayıtlı mesaj ayarı olup olmadığına bakılmadı; para çekme yok.

## 2026-12-20 (2) — Ücretli mesaj, görüldü, görsel denetimi, Coins Bank, VIP ayarları

**Amaç:** Müşterinin eksik listesini animasyonlardan önce kapatmak. Kararlar: kazanan yalnızca onaylı yayıncı; mesaj 5 coin, ilk 3 ücretsiz; VIP ayrı satın alınır, seviye harcamayla artar.

**Yapılanlar:**
1. **Ücretli mesaj** (`paid_message_service`): yazı, ses ve fotoğraf aynı ücret; mesaj ve para tek transaction; tekrar denemede aynı anahtar, iki kez para kesilmez. Ücret panelde "Mesaj Ücreti" (finans, admin).
2. **Görüldü:** çift tik ve saat, `message:read` olayıyla anında.
3. **Erotik resim engeli** (`app/moderation/`): model kendi sunucumuzda çalışır, fotoğraf dışarı gitmez. Eşik 0.9. `.env` `IMAGE_MODERATION=local|off`.
4. **VIP:** 30 gün; coin yüklemek (paket ya da bayi) aktif üyeliği 30 güne tamamlar. Fiyat, puan, günlük ödül, ayrıcalık seviyeleri panelde "VIP Ayarları" (moderatör, admin).
5. **Coins Bank:** cüzdanda bayi listesi, "Resmi bayi" rozeti; "ödeme" ve "coin al" ibareleri kalktı.
6. Profilde ID, Yayıncı rozetinin yanında. Oyunlarda mesaj, mikrofon ve hoparlör zaten vardı.
7. **Eski hata:** süresi yeni biten etkinliği iki kişi aynı anda açınca biri 500 alıyordu; düzeltildi, testi eklendi.

**Veritabanı:** migration `a172e630e04c`.

**Doğrulama:** 304 backend (kapsam %95) + 61 frontend + 36 tarayıcı testi, ruff ve migration denetimi (yükselt, geri al, yükselt) temiz. İki gerçek oturumla ekran denemesi: ücretli mesaj, görüldü, cüzdan, panel; Dört Bağla, Tavla, Parmak Futbolu ve Bilardo'da ses/mesaj tuşları.

**Açık kalanlar:** Modelin gerçek müstehcen fotoğraflardaki başarısı bizde ölçülmedi. Canlı kamera görüntüsü ve daha önce yüklenmiş fotoğraflar denetlenmiyor. Docker imajı (onnxruntime) yerelde denenmedi. Arama ücretleri değişmedi (aranan herkes kazanır). Panel ayarları bellekte tutulur (DEMO: tek süreç).

## 2026-12-20 — Parmak Futbolu: büyük kale, gerçekçi vuruş

**Amaç:** Kullanıcı telefonda denedi: kale küçük, vuruş gerçekçi hissettirmiyor.

**Ne yapıldı:**
- Fizik (`soccer_physics.py`): saha 1000×1580, kale 520, ağ derinliği 100 (`GOAL_DEPTH`). Yavaşlama hıza orantılı ağırlıktan sabit sürtünme ağırlığına geçti (pul 900 + 0,45·hız, top 480 + 0,5·hız): eskisi suda gibi başta aniden yavaşlayıp sonda sürünüyordu. Hız 450-3900, güç eğrisi 1,15. Golden sonra `NET_SECONDS` (0,6 sn) daha oynatılır.
- Bot: her planı tam isabet + iki yana sapmayla dener. 16 bot maçında 76 gol, 10'u kendi kalesine; ortalama vuruş 1,27 sn.
- Ekran (`soccer.js`): top 3 boyutlu desenle yuvarlanır, arkasında iz; çarpma halkası, sert vuruşta sarsıntı (hareketi azalt ayarında kapalı), titreşim; ağ şişip sallanır; pul nişanda geri gerilir, bırakınca öne fırlar; değme yeri halkası + topun çıkış çizgisi. Saha bir kez çizilip kopyalanır (her karede yeniden çizilmez). Skor artık top ağa girince değişir (önceden golü önceden söylüyordu). Durum yazısı sahanın üstüne alındı.
- Ses (`sound.js` `soccerSounds`): mevcut CC0 kayıtlar, yeni dosya yok.

**Doğrulama:** 288 backend + 61 frontend + 3 futbol tarayıcı testi, ruff temiz; ekran görüntülerine bakıldı.

**Açık kalanlar:** gerçek telefonda his ve ses denenmedi. Aynı gün canlıya alındı (commit `3da8480`).

---

## 2026-12-16 (3) — Parmak Futbolu (hızlı oyun) ve Çiz Tahmin Et (oda içi)

**Amaç:** Kullanıcı yeni oyun istedi; önerilerden 1 (bilardo gibi pulla topu kaleye atma) ve 4 (çiz tahmin et) seçildi: "temayı biliyorsun, güzelce dursun, sonra yayınla".

**Ne yapıldı:**
- **Parmak Futbolu** (`games/soccer.py`, `games/soccer_physics.py`, `frontend/js/games/soccer.js`): dik saha 1000×1560, her oyuncuda 5 pul (kaleci, 2 defans, 2 orta saha), top. Vuruş = pul + açı + güç; fizik sunucuda (sürtünme, sekme, direk, kale ağı), istemci kareleri `times` ile oynatır, olaylardan ses çıkar. Gol olunca dizilim sıfırlanır, yiyen taraf başlar. 3 gol kazanır; 40 vuruşta skor üstün olan kazanır ya da beraberlik. Süre dolarsa sıra geçer, aynı oyuncu 3 kez üst üste kaçırırsa hükmen kaybeder. Bot: üç kale noktasına hayalet top planı, en iyi 5'i ve bir savunma seçeneğini benzetip seçer, seviyesine göre sapma. Ekran: turkuaz çizgili çim, beyaz çizgiler, ağlı kaleler, lacivert çerçeve + ışıklı şerit; benim pullarım turkuaz, rakibinki altın yıldızlı; geri çek-bırak nişanı (renk yeşilden kırmızıya), rakibin nişanı canlı görünür; GOL! yazısı. Ana sayfaya kart, kural metni, 3D giriş görseli (`tools/game-art/scene.html` → `soccer.webp`).
- Tarayıcı denemesinde pula dokunulunca vuruş olmuyordu: oyun katmanının `pointer-events: none` kuralı tuvale de geçiyordu → tuvale `pointer-events: auto`.
- **Çiz Tahmin Et** (`realtime/draw.py`, `realtime/draw_words.py`, `frontend/js/screens/room-draw.js`): sesli odada oda başına bir oyun. Masa açılır (sohbete "Katıl" satırı düşer), açan kişi 2+ oyuncuyla başlatır; herkes sırayla (2-3 kişide iki tur) çizer. Çizen üç kelimeden seçer (12 sn), 80 sn çizer; sürenin yarısında ve dörtte üçünde birer harf açılır. Puan: bilen 50 + kalan süreye göre en fazla 50 (+20 ilk bilene), çizen her bilen için 25. Kelime yalnızca çizene ve bilene gider; doğru tahmin yazı olarak yayınlanmaz; bir harf eksik/fazla tahmine yalnızca tahmin edene "çok yaklaştın". Çizgiler 0-1000 birimlik nokta parçaları; renk ve kalınlık sabit listeden; tur başına nokta sınırı ve hız sınırı. Odaya sonradan bakan o ana kadarki çizimi alır. Çizen ayrılırsa tur biter; 2 kişinin altına düşülürse oyun biter. Oda kapanınca oyun silinir. ~200 çizilebilir Türkçe kelime.

**Doğrulama:** `test_soccer.py` (8) ve `test_draw.py` (3) dahil bütün backend testleri, ruff, frontend testleri; tarayıcı testleri: futbolda çek-bırak vuruşu, Çiz Tahmin Et'te iki ayrı tarayıcıyla masa aç → katıl → kelime seç → çiz (çizgi öbür ekranda) → yanlış + doğru tahmin. Ekran görüntülerine bakıldı. Gerçek telefonda denenmedi.

**Açık kalanlar:** Çiz Tahmin Et'te çizime oyuncu olmayanlar yalnızca bakabilir (izleyici tahmini yok); oyun bellek içi (DEMO).

## 2026-12-16 (2) — Oda içi Rulet kaldırıldı

- **Amaç:** Kullanıcı ruleti istemedi.
- **Ne yapıldı:** backend `app/realtime/games.py` silindi; `room_socket.py` rulet olayları ve hız sınırı, `events.py` `GAME_ROULETTE_*` adları, `test_api.py` rulet testi kaldırıldı. Frontend: `room.js` rulet durumu, paneli ve olay dinleyicileri (Oda Oyunları paneli Zar sekmesiyle açılır), `home.js` Rulet kartı, `realtime.js` yorumu, `app.css` `.roulette-*` / `.art-roulette` / çark stilleri.
- **Doğrulama:** pytest 276, ruff temiz, frontend 61, Playwright 31 test geçti.
- **Açık kalanlar:** commit/push yapılmadı.

## 2026-12-16 — Dört Bağla masası yenilendi, Taş-Kağıt-Makas kaldırıldı

- **Amaç:** Kullanıcı Dört Bağla'nın da diğer oyunlar gibi turkuaz-siyah profesyonel masada olmasını, Taş-Kağıt-Makas'ın tamamen kaldırılmasını istedi.
- **Ne yapıldı:**
  - `frontend/js/games/connect4.js` (yeni): `ownPlayers` + `fullscreen` görünüm. Pullar ayrı katmanda, üstünde delikli SVG ön levha; düşüş Web Animations ile (hızlanarak iner, küçük sekme, plastik fiş sesi). Kendi hamlem sunucuyu beklemeden düşer, reddedilirse `onError` kaldırır. Renk kişiye göre (ben turkuaz, rakip altın). Kazanan dörtlü parlar + çizgi; `resultReady` sonuç panelini 1,7 sn bekletir. Oyuncu plakaları tahtanın hemen üstünde/altında (süre sayacı `table-kit` `clockHtml`/`paintClocks`), altta ortak ses/mikrofon/sohbet çubuğu.
  - `sound.js`: `connect4` ses grubu (mevcut Kenney CC0 dosyaları, yeni dosya yok). `css/app.css`: eski büyük tahta ve TKM stilleri yerine `.c4-*` masa stilleri; ortak belirme animasyonu `rps-pop` → `pop-in`.
  - `play.js`: Dört Bağla'ya özel durum yazısı ve genel `[data-move]` tıklaması kaldırıldı (artık kullanan oyun yok).
  - Taş-Kağıt-Makas silindi: `backend/app/games/rps.py`, `ENGINES`, `realtime/duels.py` (oda masası), `schemas/activity.py`, `events.py`; frontend `views.js`, `room-activities.js`, `room.js` sekmesi, `home.js`, `game-art.js`, `rules-text.js`, `assets/games3d/rps.webp`, `tools/game-art/scene.html`. Eski TKM maç kayıtları veritabanında zararsız kalır; sıralama adresi artık 404. Dört Bağla 3D görseli turkuaz/altın pullarla yeniden üretildi.
  - Testler: TKM testleri Dört Bağla ile yeniden yazıldı (iki gerçek oyuncu eşleşir, ilk oynayan dikey dörtlüyle kazanır, Elo +16); odada `rps` masası açmak `invalid_game` döner; e2e'ye Dört Bağla eklendi (Ayarlar → çık, giriş ekranı, sütuna dokununca pul düşer + bot cevap verir).
- **Doğrulama:** `pytest` 277 geçti, ruff temiz; frontend 61 test geçti; Playwright 31 test geçti; telefon boyutunda ekran görüntülerine bakıldı (oyun içi, kazanan çizgisi, sonuç).
- **Açık kalanlar:** gerçek telefonda denenmedi; oda içi Dört Bağla masası (oda oyun paneli) eski basit tahtada; commit/push yapılmadı.

## 2026-12-14 — Profil ekranları: Yalla'ya yakın, turkuaz-siyah

**Amaç:** Kendi sayfam ve başkasının profili; temel Yalla, Xena ve Instagram'dan parçalar, kendi temamız.

**Yapılan:**
- Ben: kapak fotoğrafı üstte siyaha erir; avatar (+ tuşu), ad, ID, biyografi; dört sayı; Düzenle / Paylaş; Cüzdan kartı (coin, elmas, içinde Günlük ödül + VIP Kulüp); Görevler, Mağaza, Eşyalarım, Sıralama; pembe CP şeridi; satırlar (Anılarım, Yayın odam, Ajans, Etkinlikler, Ayarlar).
- CP'si olmayana kapatılabilir "CP'ni seç" daveti: takip ettiklerinden seçer, profil teklif paneliyle açılır (`?cp=1`).
- Herkese açık profil: ortada büyük avatar, ID | ülke | yaş, seviye / VIP / yayıncı + ilk 3 başarı; Anı / Takipçi / Takip; odadaysa "Katıl" kartı, CP kartı; hediye + Takip et + Mesaj. Sekmeler Anılar · Onurlar · Hakkında (`?tab=about`).
- Yalnızca frontend; backend değişmedi.

**Doğrulama:** 61 frontend testi ve 31 tarayıcı testi geçiyor (2'si yeni). Örnek veriyle telefon boyutunda ekran görüntülerine bakıldı (misafir, CP'li, odada, teklif gelmiş).

**Açık kalanlar:** gerçek telefonda denenmedi.

## 2026-12-13 — Sade profil ve yeni Batak masası

**Amaç:** Kullanıcı başkasının profilini ve Batak'ı beğenmedi; bilardo/Ludo ambiyansı istendi.

**Yapılan:**
- `profile.js` + `.pf-*`: kutular, çipler, pembe CP kartı ve beş sekme yerine ortalı sade düzen, üç sekme. CP'si olanda tek satır (dokununca kart), teklif ⋮ menüsünde, gelen teklifte Kabul / Reddet satırı.
- `player-sheet.js` + `.gp-*`: fotoğraf, ad, tek satır bilgi, iki eşit tuş.
- `batak-textures.js` `paintTable`, `batak-board.js` `batakLayout` baştan; eli alan kart öne çıkar; kart sürükleyip masaya bırakınca atılır (iki kez dokunmak da çalışır; sunucu kabul etmezse `release()` ile ele döner).
- `batak.js`: oyuncular çerçevenin üstünde, köşe rozeti = aldığı el (ihalecide 2/5), ihale ve koz paneli, duyuru kutusu, el sonu tablosu, alt sohbet çubuğu. Süre sayacı `table-kit.js` `paintClocks` oldu (bilardo ile ortak).
- `app.css` içinden kullanılmayan stiller silindi.

**Doğrulama:** bota karşı üç ekran boyutunda (390×844, 375×667, 360×640) birer el oynandı, atılan 13 kartın hepsi gitti. Frontend ve e2e testleri geçti; yeni e2e: küçük telefonda ihale paneli oyuncu adlarını kapatmaz. Backend değişmedi.

**Yayın:** commit `0a1da6c`, GitHub kontrolleri 6/6 yeşil. Sunucuda önce yedek (`muti-2026-12-13_1238.sql.gz`), sonra güncelleme; uygulama hatasız açıldı, site yeni dosyaları veriyor. Canlıda maç oynanmadı.

**Açık kalan:**
- Kullanıcı sonra tekrar bakacak: gerçek telefonda Batak (kart sürükleme hissi) ve yeni profil.
- Karar bekliyor: CP teklifi ⋮ menüsünde kalsın mı, yoksa hediye tuşunun yanına küçük 💍 tuşu mu konsun.
- Sıradaki masalar: Tavla, Kelime Yarışı, Dört Bağla, Taş-Kağıt-Makas; Okey'de yalnızca küçük dokunuş. Bahis ve özel masa (Oluştur / Ara) kararı da bekliyor.

## 2026-12-09 (3) — "Ben" sayfası (alt çubuktaki Profil sekmesi)

**Amaç:** Kendi profilime basınca sesli sohbet uygulamalarındaki gibi düzenli bir kontrol paneli açılsın; herkese açık profil "Anılarım" kutusuyla açılsın; üstte kapak + biyografi + "Profili düzenle", sağ üstte ayar simgesi yok. Kullanıcı kararları: renkli üst kart, 4'lü 3D ikon ızgarası, VIP afişi + günlük ödül + CP satırı; coin/elmas büyük kartları yok; seviye/yaş/ülke/biyografi yok.

**Ne yapıldı:** `frontend/js/screens/me.js` (yeni), `app.js` `#/profile` → `renderMe`. `profile.js`: `openFollowList` dışa açıldı, kendi profilimde VIP/Cüzdan/Mağaza/Görevler kutuları kaldırıldı (Ben sayfasında), kendi profilimde de geri tuşu. `notifications.js`: anı ve seviye bildirimleri kendi herkese açık profilime (`#/profile/<id>`) gider. `app.css`: `.me-*` bloğu, eski `.profile-shortcut*` kuralları silindi. 3D ikonlar `picture`, `setting` (3dicons CC0). Backend değişmedi.

**Doğrulama:** 57 frontend testi, sözdizimi, 19 tarayıcı testi (yeni: Ben sayfası öğeleri + "Profilim" geçişi). Örnek veriyle ekran görüntüsü (VIP olan/olmayan, CP olan hesap).

**Açık kalanlar:** Kullanıcı onayı ve yayın.

## 2026-12-09 (2) — Profil + CP entegrasyonu, Anılar, Mesajlar

**Amaç:** Profil, Anılar, Mesajlar ekranlarını temaya uygun güzelleştirmek; profile hediye duvarı / vitrin / rozetler / "şu an odada" eklemek ama alt sekmelere koymak; CP'yi gelir getirecek şekilde güzel entegre etmek.

**Ne yapıldı:**
- Backend: `realtime/state.py` `room_of` (kullanıcı → en son girdiği oda; bellek içi `_user_room`, DEMO). `profile_service`: `current_room` (VIP 5 gizli ziyaret açıksa ya da engel varsa gösterilmez) ve `top_gifters` (gönderenin `gift_sent` defterinden ilk 3). `couple_service`: `CP_LEVELS` [0, 1k, 5k, 20k, 50k] → `level`, `next_level_coins`; `public_couple` + `GET /users/{id}/couple`. Şemalar `ProfileRoom`, `TopGifter`.
- `frontend/js/screens/profile.js` baştan: üst bölüm, CP kartı (tam / küçük teklif / boş koltuk), teklif onay paneli, teklifler paneli, beş yapışkan sekme, profilden hediye (sohbete gider, `openGiftSheet`).
- `moments.js`: kart düzeni, zaman ad satırında, "+ Takip". `messages.js`: arama (istemcide süzme), 3D kısayollar, Çevrimiçi şeridi.
- `app.css`: eski `.cp-*`, `.profile-shortcut*`, `.profile-tabs`, `.gift-wall*` silindi; profil/CP/vitrin/hediye, Anılar ve Mesajlar blokları dosya sonunda. Vitrin sınıfları `vitrin-*` (`.showcase-card` başka yerde kullanılıyordu).
- 3D ikonlar: `boy`, `notify-heart`, `zoom`, `heart`, `chat-text` (3dicons CC0).

**Doğrulama:** 273 backend testi (yeni: CP seviyesi + herkese açık kart, profilde Odada + en çok gönderenler), kapsam %95, ruff temiz, 57 frontend, 18 tarayıcı testi (yeni `e2e/tests/social.spec.js`). Örnek veriyle ekran görüntüleri alındı.

**Açık kalanlar:** Kullanıcı onayı ve (Ben/Canlı ile birlikte) yayın. Örnek verideki hediye kayıtlarında `gift_id` olmadığı için vitrin hesaplarında hediye duvarı boş görünür (gerçek hediyelerde dolu). Alt çubuktaki mor tonlar temaya henüz uymuyor.

## 2026-12-09 — Odalar · Ben ve Canlı sekmeleri

**Amaç:** Kullanıcı Ben sekmesini ve ikonlarını beğenmedi; Canlı sekmesinde yayındaki kişilerin fotoğraflarıyla güzel kartlar istedi.

**Ne yapıldı:**
- `frontend/js/screens/rooms.js`: Ben = `myRoomHero` (ya da `my-room-create`) → `shortcutTiles` (3D ikonlu üç kısayol) → `mine-tabs` (Son girdiklerim / Takip ettiklerim, `mineList`). Eski `promoTiles`, `recentStrip`, `eventStrip` silindi; Canlı'dan etkinlik şeridi ve `listEvents` isteği kalktı. `liveCard` dik 3:4 fotoğraf kart; boş ekran `liveEmpty`.
- `frontend/js/screens/host-sheets.js`: `hostCard` yerine `hostTileInfo` (alt yazı + başvurabilir mi + bildirim metni).
- `frontend/css/app.css`: eski `.promo-tile`, `.event-strip`, `.recent-room`, `.host-card`, eski `.live-card` kuralları silindi; yeni `.live-card*`, `.go-live-btn`, `.live-empty`, `.mine-*`, `.my-room-*`.
- `backend/app/services/room_service.py`: Canlı listesi yalnızca kamerası açık `kind="live"` odalar, izleyiciye göre sıralı.
- `frontend/assets/icons3d/`: `mic`, `video-camera`, `travel` (3dicons CC0, 160 px WebP).

**Doğrulama:** 271 backend testi, ruff temiz, 57 frontend testi, yeni `e2e/tests/rooms.spec.js` (2 test) geçiyor. Örnek veriyle (3 kameralı yayın açılarak) telefon boyutunda ekran görüntüsü alındı.

**Açık kalanlar:** Kullanıcı onayı ve yayın. Windows'ta bayrak emojisi harf (TR) görünüyor, telefonda bayrak.

## 2026-12-07 (2) — Mavi-siyah tema, Etkinlikler + Önerilen arkadaşlar, oda temaları, 16 koltuk

**Amaç:** kullanıcı yeşilimsi tonu TopTop'a benzetti, arkadaş bölümünü kalabalık, oyun ikonlarını yapay, oda arka planını bulanık buldu; koltuk sayısının 16 ve seçilebilir olmasını istedi.

**Ne yapıldı:**
- Tema mavi-siyah turkuaz (oyun ekranları hariç bütün yeşilimsi renkler maviye çekildi).
- `frontend/js/screens/game-art.js`: oyun kartı çizimleri (SVG) + altın oyun yazısı; `home.js` sırası Oyunlar → Etkinlikler → Önerilen arkadaşlar → Arkadaş ara.
- `friend-cards.js` / `friends.js` yeniden: yuvarlak avatarlı öneri kartı, Arkadaş ara sayfası (arama + 3 sekme).
- `user_service.discover_users` çevrimiçi sekmesi: önce çevrimiçiler, sonra en yeni üyeler.
- Oda: `ROOM_THEMES`'e 4 herkese açık fotoğraf teması (backend üçüncü alan "herkese açık" = VIP istemez), varsayılan Samanyolu, `.room-bg` bulanık kapak gizlendi, fotoğrafta yalnızca üst/alt hafif karartma.
- Oda ekranı düzeni (kullanıcının gösterdiği örnek ekran görüntüsüne göre, kendi renklerimizle): üstte yarı saydam oda kartı + kalp (takip), sağda ince ikonlar (menü, paylaş, küçült, çık); altında kupa (Lv + saatlik sıra) ve dinleyiciler; üstteki Saatlik/Duyuru/Etkinlik hapları kalktı → sağ kenarda dikey 3D kısayollar (Etkinlik, Hazine sandığı, Oyunlar); duyuru sohbetin başında kart; 16 koltukta 1. koltuk tepede, kalan 15'i 5'li sıralar.
- Koltuk sayısı: `Room.seat_count` varsayılan 16; `RoomUpdateRequest.seat_count` 8/12/16; `RoomStateStore.resize_seats`; ayarlar panelinde seçim; göç `20261207_5ea716a0b1c2_rooms_sixteen_seats.py`.

**Doğrulama:** backend testleri (yeni `test_free_photo_themes_and_seat_count`), ruff temiz, 57 frontend, 13 tarayıcı testi; ekran görüntüleriyle bakıldı.

**Açık kalanlar:** commit + yayın kullanıcı onayı bekliyor; Odalar/Mesajlar/Profil ekranları yeni stile; animasyonlar.

## 2026-12-07 — Turkuaz tema, ana sayfa yeniden: Arkadaş bul + Tanışma odası + Etkinlikler

**Amaç:** Kullanıcı arayüzü "yapay, doğal değil" buldu. İki taslak turunu (3 stil, lacivert+altın) beğenmedi; sonra TopTop ve Yalla ekranlarını ve kendi taslağını (koyu yeşilimsi turkuaz) gösterdi. İstek: kopya olmasın, alt çubuk ikonları değişmesin, oyunların altında Arkadaş bul (Tümü ile tam liste), onun altında Etkinlikler; Yalla'daki gibi Tanışma odası.

**Ne yapıldı:**
- `app.css`: tema değişkenleri turkuaz; Tavla bölümünden önceki bütün mor/pembe-mor sabitler turkuaz karşılığına çevrildi (oyun masalarının CSS'ine dokunulmadı). Profil kapağı, `badge-level`, `assets/default-avatar.svg` turkuaz.
- `home.js`: oyun kartı çizimleri `GAME_ART` (HTML+CSS), "Hızlı oyna" etiketleri kalktı, sıra Okey/Tavla/Batak önde; Arkadaş bul (sekmeler, Tanışma odası kartı, mozaik), Etkinlikler şeridi; Sana Özel kaldırıldı.
- Yeni: `friend-cards.js` (kart, mozaik, 👋 → `openConversationWith`), `friends.js` (`#/friends`, iki sütun), `events.js` `metricLabel`/`timeLabel` dışa açıldı, `api.discoverUsers`.
- Backend: `user_service.discover_users` + `GET /users/discover` (`tab`, `limit` 1-60), test `tests/test_discover.py`.
- `frontend/assets/icons3d/`: 3dicons (CC0) 12 ikon, 160 px WebP.

**Doğrulama:** backend testleri + ruff, 57 frontend testi, 13 tarayıcı testi geçti; ekran görüntüleriyle ana sayfa, mozaik ve Tümü sayfası kontrol edildi.

**Açık kalanlar:** Windows'ta bayrak emojisi "TR" yazı olarak görünüyor (telefonda bayrak). Odalar/Mesajlar/Profil ekranları yalnızca renk olarak yeni temada, düzenleri eski. Oda ekranı (16 koltuk, oda temaları) sırada. Çevrimiçi listesi DEMO: son 400 üyeye bakıyor (Redis'te çevrimiçi kümesi).

## 2026-12-05 (3) — Oyunlarda ortak düzen: ⚙ Ayarlar + ahşap sohbet/mikrofon tuşları

**Amaç:** Arayüz planının 1. adımı (`PLAN.md`). Kullanıcı: Okey'de hiçbir şey silinmesin; tavlada az dokun, yalnızca Geri al ile Ayarlar yan yana durmasın, ses ve mesaj daha belirgin/güzel olsun.

**Ne yapıldı:**
- `table-kit.js`: `cornerTop` (üst satır: sol/sağ parçalar), eski `topBar` + `voiceButtons` + `data-kit-sound` silindi (ses artık Ayarlar panelinde).
- Ludo: sağ üstte ⚙, sohbet + mikrofon durum yazısının altında ortada. Kelime: üst satırda solda sohbet + mikrofon (kartımın üstü), sağda ⚙. Bilardo (yatay): solda falso topu, sağda sohbet + mikrofon + ⚙.
- Tavla: ⚙ rakip kartının altında küçük yuvarlak (sağa yaslı); Geri al ortada tek; Mesaj + Sesli sohbet benim kartımın üstünde yan yana ahşap tuş + yazı. Yerleşim 915×412 yatay ekranda ölçülerek yapıldı.
- `play.js` `voiceHtml`: emoji yerine çizgi ikon + kısa yazı (`voiceBtn`); `ui.js` ikonları kullanılır.
- e2e: Ayarlar → Oyundan çık testi Batak, Ludo, Kelime, Bilardo için.

**Doğrulama:** Her oyunun önce/sonra ekran görüntüsü (telefon dik, tavla/bilardo ayrıca gerçek yatay); 12/12 tarayıcı, 57/57 frontend testi.

**Açık kalanlar:** Kullanıcının telefonda bakması. Oyun içi sohbet panelinin kendisi eski stilde. Okey'in üst tuşları kendi tasarımında (kullanıcı dokunma dedi).

## 2026-12-05 (2) — Batak: gerçek iskambil kartları, sade oyuncu plakaları

**Amaç:** Kullanıcı arayüzleri "doğal" bulmuyor, ürün yayınlanacak; ücretsiz ilerlenecek. İlk deneme Batak (referans `batak_ornekresim.webp`).

**Ne yapıldı:**
- Kart yüzleri: Byron Knoll "Vector Playing Cards" SVG'leri (kamu malı, ticari serbest) tarayıcıda tek WebP atlasa çizildi → `frontend/assets/cards/deck.webp` (13×4, kart 240×349, 600 KB) + `CREDITS.md`. `batak-textures.js` `loadDeck` / `paintAtlasFace` (köşeler yuvarlatılır); atlas yüklenemezse eski kodla çizim (oyun durmaz). `createBatakBoard` atlası en fazla 4 sn bekler.
- Kart arkası yeniden: beyaz kenar, mor zemin, elmas desen, altın iç çerçeve, ortada amblem. Çuha biraz açıldı.
- `batak-board.js`: kartlar büyüdü (`cw = (W-20)/4.6`), elde yay (uçlar hafif aşağı ve dışa yatık), uç kartlar ekrandan taşmaz; rakip kart arkaları avatarın arkasından ortaya bakan yelpaze (en fazla 7 kart).
- CSS: rakip oyuncu kartı kutusuz (52 px avatar, altın halka, sıradaysa yeşil parıltı, koyu isim plakası); "Sen" plakası da aynı koyu renkte.

**Doğrulama:** Playwright ile telefon boyutunda önce/sonra ekran görüntüleri (ihale ve kart atma anı); 57 frontend testi, 4 Batak tarayıcı testi geçiyor.

**Aynı gün, kullanıcı geri bildirimi sonrası** ("ihale paneli sürekli önüme düşüyor, üst tuşlar kötü, geri ile pes et aynı işi yapıyor, ayarlar olsun"; frontend-design skill'i ile):
- Üst şerit kalktı: sol üstte El/Koz/İhale bilgisi, sağ üstte tek ⚙ Ayarlar (`table-kit.js` `settingsButton` + `openTableSettings`: oyun sesi, gerçek rakibi şikâyet et, oyundan çık = pes et). Geri ve pes et tuşları yok.
- Sohbet + mikrofon benim plakamın sağında (`seatActions`): ceviz zemin + pirinç halka yuvarlak tuşlar, çizgi ikon (`ui.js`'e settings/volume/volume-off/flag/door ikonları).
- İhale ve koz seçimi ortadaki büyük panel yerine elin hemen üstünde tek satırlık ahşap şerit (fildişi pullar; yalnızca verilebilecek ihaleler, durum yazısı şeridin üstünde).
- e2e: Batak için "Ayarlar → Oyundan çık" testi, ses testi Ayarlar anahtarıyla; 11/11 geçiyor.

**Hata: "ihale ekranı 4 kere kapanıp açılıyor"** (ölçülerek bulundu: sıra bendeyken 15 sn'de şerit 4-5 kez yeniden açılıyordu). İki sebep:
1. `play.js renderMatch` kendi masasını çizen oyunlarda (Okey, Batak, Ludo, Kelime, Bilardo) her yeni durumda `play-match` kutusunu sıfırdan yazıyordu; masa yeni kutuya taşınırken tarayıcı içindeki animasyonları baştan oynatıyordu (tıklama da kaybolabiliyordu). Artık kutu maç başına bir kez kurulur, sonuç ekranı yalnızca içeriği değişince yazılır. Bütün bu oyunlara yarar.
2. `batak.js` HTML katı tek parçaydı: bot balonu kaybolunca bile ihale şeridi yeniden yazılıyordu. Kat üç bölmeye ayrıldı (ana / şerit / el sonu tablosu), şeridin konumu dış kutuda.
- e2e testi: şerit görünürken durum iki kez yeniden istenir (`play:resume`), şeridin animasyonu 0 kez başlamalı. Düzeltme geri alınınca test kırmızı (2 kez), düzeltmeyle yeşil. 12/12 tarayıcı testi.

**Açık kalanlar:** Kullanıcının telefonda bakması. Sohbet panelinin kendisi (mesaj yazma ekranı) henüz eski stilde. Öbür oyunlar hâlâ eski üst şeritte. Kart köşe yazıları örnektekinden küçük; telefonda okunurluğu kullanıcıya sorulacak. Aynı yol öbür oyunlara.

## 2026-12-05 — Yeni oyunlarda tuş hataları + tarayıcı testleri (Playwright)

**Amaç:** Kullanıcı yeni oyunları telefonda denedi: "Batak'ta kaybettin/kazandın ekranı üst üste geliyor, butonlar çalışmıyor; geri tuşu çalışmadığı için adresi siliyorum, başka oyuna geçince beni direkt eski oyuna yönlendiriyor; bilardoda da bug var. Neden test yazmadın?"

**Ne yapıldı:**
- **Paneller masanın arkasında kalıyordu (asıl hata):** dik tam ekran oyunlar (`.play-screen.is-portrait-own`, z-index 60) panellerin (`.sheet-backdrop`, z-index 50) üstündeydi. Geri / pes et / sohbet / profil panelleri ve uyarılar açılıyor ama görünmüyordu. `play.js applyLandscape`: `overlay-root` ve `toast-root` artık dik tam ekran oyunlarda da oyun ekranının içine taşınıyor (yatay oyunlarda zaten öyleydi).
- **Başka oyuna zorla yönlendirme:** `play:state` başka oyundan gelirse artık "Süren bir maçın var" sorusu: "Maça dön" / "Pes et, burada kal" (`confirmSheet` `onStay` aldı).
- **Batak:** el sonu tablosu yeni elin ihale panelini kapatıyordu → ihale sırası bendeyse tek satırlık şerit (`bt-summary-strip`), tabloya dokununca kapanır. Oyuncu kartım (`seats[0]`) seçilip kalkan kartın üstüne biniyordu (dokunuş karta gitmiyordu) → kart ve durum yazısı yukarı alındı.
- **Gereksiz yeniden çizim:** `table-kit.js setHtml` katmanı yalnızca içerik değişince yazar (Batak, Ludo, Bilardo); tuşa basılırken tuş silinmez, paneller titremez. Biten maçın sonucu tekrar gelirse sonuç ekranı baştan çizilmez.
- **Tarayıcı testleri `e2e/`** (Playwright, kullanıcı onayıyla kuruldu, Chromium ~124 MB): kendi backend'i 8300'de boş veritabanıyla (`FRONTEND_DIR`, misafir girişi), Pixel 7 boyutunda. 11 test: altı oyunda botla başla → geri → devam → pes et → sonuç → lobi (panel en üstte mi: `elementFromPoint`); başka oyunda maç varken sorma (iki yol); Batak ihale Pas, oyuncu kartı/kalkan kart çakışması, sohbet/ses tuşları. CI'a `e2e` işi eklendi. CLAUDE.md'ye çalıştırma yazıldı.

**Doğrulama:** 11/11 tarayıcı testi; panel düzeltmesi geçici geri alınınca Ludo ve Batak testleri kırmızı (test hatayı yakalıyor). 269 backend + 57 frontend testi geçiyor. Tarayıcıda elle: Batak geri/devam/Pas/sohbet/profil, Kelime geri/pes et, Batak sürerken Ludo'ya geçince soru.

**Açık kalanlar:**
- Bilardo'daki hata: kullanıcı ne olduğunu henüz söylemedi (masaüstünde bota karşı sorun görülmedi).
- Oyun içi hamlelerin testleri yok (zar/taş, harf kaydırma, vuruş, kart atma).
- Bir denemede Batak'ta el kartları yukarı kaymış göründü, tekrarlanamadı.
- **Tasarım (yarın):** kullanıcı arayüzleri ve animasyonları beğenmiyor, "bu seninle olmayacak gibi" dedi. Konuşulan yol: tasarım dış araçla (Google Stitch / Figma; Mobbin/Dribbble fikir), görsel paketi (Craftpix, itch.io, GameDev Market; ücretli seçenekler kullanıcıya sorulacak), animasyon (LottieFiles, Rive); Claude ekran görüntüsünden birebir koda döker, beğenilen hal ekran görüntüsü testiyle sabitlenir. Kullanıcı başlangıç oyununu ve bütçeyi söyleyecek.
- Hiçbir şey commit'lenmedi / push edilmedi (onay bekliyor).

## 2026-12-04 (4) — Ludo, İhaleli Batak, Kelime Yarışı, 8 Top Bilardo

**Amaç:** Kullanıcı uygulamayı bitirmek istiyor; örnek resimleriyle (`ludo_ornek.webp`, `batak_ornekresim.webp`, `kelime_eşleştirme.webp`, `bilardo.jpg`) dört oyun, tavla ve okey kadar özenli. Şans tamamen tahmin edilemez kaynaktan; sesler bulunacak ya da üretilecek. Kararlar: Kelime = 2 kişilik yarış (aynı bulmaca), Batak = ihaleli tekli 4 kişi, Bilardo = 8 top 2 kişi, fizik sunucuda.

**Ne yapıldı:**
- Ortak: `base.py` `SECURE_RNG = random.SystemRandom()` (tavla/okey/eşleşme de buna geçti), `seats(options)` (Ludo 2/4), `setup(state, seats)`, `extra_seconds(state)` (bilardoda toplar dönerken geçen süre sıradakinin süresine eklenir). `play.py` koltuk sayısını motordan alıyor; bot hamlesi `asyncio.to_thread` ile (sunucu beklemesin). `play.js` değişken koltuk, dik tam ekran oyunlar (`is-portrait-own`), oyunun kendi hata gösterimi (`onPlayError`). Ortak HTML parçaları `table-kit.js` (üst şerit, oyuncu kartı, balon). `sound.js` gruplu (ludo, cards, ui, billiards) + kodla üretilen yedek sesler; Kenney CC0 paketleri `assets/sounds/*/` (lisanslarıyla).
- **Ludo** (`games/ludo.py`, `ludo*.js`): 2 ya da 4 kişi, 6 ile çıkış, 6'da tekrar, üç 6 yanar, yeme + ek atış, güvenli kareler, eve tam sayı; tek seçenek kendiliğinden oynanır. Tahta benim rengim sol altta olacak şekilde döner, piyonlar kare kare zıplar.
- **Batak** (`games/batak.py`, `batak*.js`): ihale 5-13 / pas (herkes pas derse dağıtan 5'ten alır), koz seçimi, renge uyma + yükseltme, koz kırılmadan kozla açılmaz; puan (tutturan +el, batan −ihale, el alamayan −ihale); 3 ya da 7 el. Eller gizli (yalnızca kendi elin gelir). Kartlar kodla çizildi, el sonu puan tablosu.
- **Kelime Yarışı** (`games/wordconnect.py`, `wordconnect.js`): sözlük Zemberek-NLP'den (`games/data/`, üretim betiği `build_words.py`, kaba kelimeler çıkarıldı): 2.346 sık kelime bulmacaya, 14.965 kelime "geçerli". Sunucu 5-6 harfli kökten 5-8 kelimelik çapraz bulmaca üretir; iki oyuncu aynı anda oynar, ilk bulan alır (harf sayısı kadar puan), bulmacada olmayan gerçek kelime +1 bonus, 150 sn. Bulunmamış kelimelerin harfleri istemciye gitmez. Ekran: manzara, kutular, parmakla kaydırılan harf çarkı.
- **8 Top Bilardo** (`games/billiards_physics.py`, `games/billiards.py`, `billiards*.js`): fizik sunucuda (sürtünme, top-top, bant, cep, takip/geri çekme, yan falso); vuruşun saniyede 30 karesi iki ekrana gider, ekranlar oynatır. Kurallar: açılışta beyaz çizginin gerisine, açık masa, ilk sokulan grubu belirler, fauller → rakip top elde, erken 8 kaybettirir, açılışta 8 girerse yerine konur. Bot hayalet top nişanıyla aday vuruşları dener (seviyeye göre sapma). Ekran: mavi çuha, solda güç çubuğu (çek-bırak), kılavuz çizgisi + hayalet top (yanlış hedefte kırmızı), falso paneli, sokulanlar rayı.
- Düzeltme: tavlanın yatay kip kuralı kendi masasını çizen yatay oyunların (Okey, Bilardo) alanını 28 px aşağı itiyordu; kapatıldı.

**Doğrulama:** 269 backend testi (%95 kapsam; yeni: `test_ludo` 13, `test_batak` 11, `test_wordconnect` 10, `test_billiards` 15), ruff temiz, 57 frontend testi (`ludo-rules.test.js` dahil), değişen JS'lerde `node --check`. Tarayıcıda dördü de bota karşı oynandı, konsol hatası yok. Bilardoda bot-bot maç ~20 vuruşta bitiyor; bir vuruşun hesabı ~60 ms.

**Açık kalanlar:** Telefonda (özellikle iPhone'da çevrilmiş yatay bilardo ve dik oyunlarda dokunma) ve iki gerçek hesapla deneme yapılmadı. Bilardoda cep söyleme yok (bilerek); fizik sadeleştirilmiş. Commit / push / yayın kullanıcı onayı bekliyor.

## 2026-12-04 (3) — Okey: işlek taş, sürükleyerek per/çift indirme, masada küçülme; Tavla: örnek düzen, hep yatay, ayarlar paneli, profil

**Amaç:** Kullanıcı iki örnek resim verdi (`101_okey_resim.jpg`, `tavla_ornek.webp`). Okeyde işlek taşlar görünsün; çift işlenebilsin (sürükleyip masaya bırakarak çift/per indirme); taş masaya gelince küçülsün. Tavla arayüzü üst üste biniyordu: hep yatay olsun (çevirme tuşu kalksın), ses / yardımlı / şikâyet / oyundan çık bir ayarlar paneline taşınsın, oyuncuya dokununca profil ve arkadaşlık isteği. Ayrıca CI'nin PostgreSQL adımı 24 Kasım'dan beri kırmızıydı.

**Ne yapıldı:**
- Okey: işlek taş (yerdeki bir pere işlenebilen, okey olmayan taş) ıstakada kırmızı hedefle işaretlenir (`paintIslek`, yardımlı/yardımsız ikisinde de; atılırsa +101). Masaya (SERİ/ÇİFT panosu) bırakma hedefi: tek taş → uygun pere işlenir; per/çift (en sağ taşından sürüklenen grup) → açmışsa yeni per/çift olarak indirilir (`onLayDown`, sunucuda `open` tek grupla). Sürüklenen taş masanın üstüne gelince masadaki boyuna yumuşakça küçülür, ıstakaya dönünce büyür. Çift Diz solda, Seri Diz sağda (101 Plus düzeni). Sürüklenen perin rozeti boş yerde kalmıyor.
- Okey hatası: tavla için yazılan yatay düzen kuralı (`.play-arena` absolute, üstte 28 px) okey masasını da aşağı itiyordu → `.is-own` için geri alındı.
- Tavla: `forceLandscape` (hep yatay, çevirme tuşu yok). Yeni düzen: tahta ortada tam yükseklikte, iki yanda dikey oyuncu kartları, durum tek satır üstte, Muti moru zemin. Tahta açık ahşap (keçe yerine), haneler krem/turuncu-kahve, koyu pullar siyah. Ekranda yalnızca ⚙️ Ayarlar + yol + Geri al; Ayarlar paneli: oyun sesi, yardımlı, rakibi şikâyet et (bot değilse), oyundan çık (pes etme sorusu `askResign`, play.js).
- Okey puanı 101 Plus'taki gibi: grup başına rozet yerine "Sen" kartının sağında tek mavi toplam rozeti (perlerin toplamı) + çift varsa mor "N çift" rozeti; açma sınırına gelince yeşil. Tavlada 💬 Mesaj ve 🎤 Sesli sohbet kendi kartımın altında (botla oynarken soluk; dokununca "oyuncuyla oynarken açılır").
- Tavla son düzen: tahta sol tarafın tamamını kaplar (tam yükseklik, genişliğe göre uzar; motor her orana uyar, en fazla 2,1 kat). Sağ sütun: üstte rakip kartı, altta benim kartım, ortada Geri al + Ayarlar, yol sayısı, Mesaj + Sesli sohbet.
- Ortak profil paneli `js/games/player-sheet.js` (okey ve tavla/diğer hızlı oyunlar): oyuncu kartına dokun → profil, "Arkadaşlık isteği gönder" (= takip; karşılıklı takip = arkadaş).
- CI: `remove_families` migration'ının geri alması tabloları ters sırayla kuruyordu (PostgreSQL yabancı anahtarda durur) → düzeltildi, push'landı (kullanıcı onayıyla), CI yeşil.

**Doğrulama:** 220 backend testi (yeni: çiftle açan tek çift indirir ve seriye işler), kapsam %94,6, ruff temiz; 52 frontend testi. Playwright: okey işlek işaretleri, masada küçülme, telefon dik/yatay; tavla 844×390, 390×844 (çevrilmiş), 1280×800, ayarlar paneli, pes etme sorusu, profil paneli. Konsol hatası yok.

**Yayın:** commit `b3db342` (md dosyaları dahil, referans resimler hariç) → push → GitHub CI yeşil → sunucuda `git pull` + `docker compose up -d --build` (kullanıcı onayıyla). `https://mutishow.tech` 200, yeni `player-sheet.js` canlıdan geliyor.

**Açık kalanlar:** İnsan rakiple tavla profil/şikâyet/mesaj/sesli sohbet ekranda denenmedi (botla denendi). Yeni tavla düzeninde zar atıp pul sürükleyerek tam oyun oynanmadı. Telefonda sol üstteki geri tuşu tahtanın köşesine birkaç piksel biniyor. Gerçek telefonda denenmedi.

## 2026-12-04 (2) — Okey: lobide Yardımlı/Katlamalı, ters okey taşı, Muti moru taş arkası, akıcı sürükleme

**Amaç:** Kullanıcı: lobide (oyuncuyla / botla oyna ekranı) yardımlı ve katlamalı seçilsin; okey taşı hep ters dursun, önünü açmaya gerek yok; taş arkası Muti temasına uygun olsun; telefonda tarayıcı kayıp sayfa çıkmasın; sürükleme tavladaki kadar akıcı olsun.

**Ne yapıldı:**
- `play.js` genel lobi ayarı düzeni: oyun görünümü `lobbyOptions` verir (ad, açıklama, get/set, `server`); lobide açma/kapama anahtarı olarak çizilir, seçim cihazda saklanır; `server: true` olanlar `play:queue` ile `options` olarak gider (sunucu bunu zaten destekliyordu: aynı kuralı seçenlerle eşleşme). Okeyde: Yardımlı (yalnızca cihaz), Katlamalı (masa kuralı).
- Taş arkası Muti moru degrade + ortada "M" amblemi (deste, rakibin çektiği taş). Okey taşı her yerde (ıstaka, per, yığın) bu arka yüzle görünür, altın yıldız kaldırıldı; sonuç kartında mor "M".
- Sürükleme: taş tutulduğu noktadan takip eder, 120 ms'de yumuşakça kalkar/büyür, gölgesi uzaklaşır; konumu her karede bir kez yazılır; bırakınca 170 ms kavissiz oturur (kavis yalnızca desteden gelen uçuşlarda); sürüklenen taş botun hamlesiyle gelen yeniden çizimde alta düşmüyordu → hep en üstte.
- Telefon tarayıcısı: `html { overscroll-behavior: none }` (aşağı çekince yenileme kapalı), oyun açıkken sayfa kaymaz (`overflow: hidden`, `touch-action: none`).

**Doğrulama:** 52 frontend testi; Playwright: lobi (390×844), katlamalı masa açıldı (kırmızı "Katlamalı" etiketi), sürükleme ortasında ekran görüntüsü. Konsol hatası yok.

**Açık kalanlar:** Gerçek telefonda denenmedi. Commit yok.

## 2026-12-04 — Okey: iki yarılı SERİ panosu, ıstakada seri sırası, sade sürükleme

**Amaç:** Kullanıcı: "seri tabakasını ikiye böl, birinci kısım dolunca ikinciye dizilsin, hücre sayısı yetsin; 7-9-8 dizince de kabul ediliyor, 7-8-9 ya da 9-8-7 olmalı; sürüklerken çerçeveler görünmesin, daha akıcı olsun".

**Ne yapıldı:**
- SERİ panosu iki yarı (`L.seriGrid`): her yarıda 16 sütun, ızgaranın hücresi yerdeki taşın boyu; perler önce sol yarıya alt alta, dolunca sağ yarıya. İkisi de dolarsa satırlar sıklaşır, taşlar küçülür. Ortada ayırıcı çizgi.
- `okey-rules.js` `analyzeInRack`: ıstakada seri taşları sırayla durmalı (artan ya da azalan; okey bulunduğu yerin sayısı). 7-9-8 artık per sayılmaz, değer rozeti ve "Aç" için seçilmez. `orderGroup`: Seri Diz önerilen perleri sıralı dizer. Testli.
- Sürüklerken hedef çerçevesi/vurgusu kaldırıldı; yerine oturma animasyonu 320 → 240 ms.

**Doğrulama:** 52 frontend testi; Playwright 844×390 (iki yarı, perler alt alta), per sürükleme ve yandan alma yeniden denendi, konsol hatası yok.

**Açık kalanlar:** Sunucu (`okey101.analyze`) taş sırasına bakmıyor; sıra kuralını istemci uyguluyor (açılan taşlar sunucuda zaten sıralı gösteriliyor). Commit yok.

## 2026-12-02 (2) — Okey: örnek düzen birebir + mor tema, per sürükleme, yan taş düzeltmesi

**Amaç:** Kullanıcı ilk sürümü "berbat" buldu. İstekler: (1) seriler ve çiftler ayrı panoda, alt alta dizilsin (örnek resimde büyük SERİ panosu + dar ÇİFT panosu); (2) taş boyutları güzel dursun; (3) perin en sağdaki taşı sürüklenince bütün per gitsin; (4) yandan alınan taş görünmüyor; (5) arayüz örnekteki gibi olsun, yalnızca tema/buton rengi farklı; (6) ortadaki kısım daha iyi dursun.

**Ne yapıldı:**
- `okeyLayout` baştan: üst şerit, kenarlarda dikey oyuncu şeritleri (isim yukarıdan aşağı), yanlarında atılan taş yuvaları + geçiş okları, ortada SERİ panosu, bilgi sütunu (Tek el, Yardımlı, gösterge, deste), dar ÇİFT panosu; tam genişlikte ıstaka; köşelerde dikey Seri Diz / Çift Diz.
- `meldPlacement`: her per kendi satırında, taşlar sayı sütununa hizalı (13 sayı + taşma = 16 sütun; 7-8-9'un 7'si 5-6-7-8'in 7'sinin altında). Kaç sütun kullanılacağı taşları en büyük gösteren seçeneğe göre (az perde büyük taş). Çiftler üç şeritte alt alta.
- Dokular: Muti moru zemin ve panolar, beyaz taş yüzü + gri kabartma yuvarlak, krem taş arkası (mor amblem).
- Per bütün halinde taşıma: geçerli grubun en sağdaki taşı tutulunca grup birlikte kayar; bırakınca `placeGroupInRack` (aradaki taşları aynı sırada boşluğa iter, yer yoksa dokunmaz). Atma/işlemeye bırakılırsa yalnızca o taş gider.
- Yandan sürükleyerek alınan taş: yığındaki asıl taş gizleniyordu ve hiç geri açılmıyordu → `hiddenId` ile yönetiliyor, bırakınca taş hemen yuvasında görünür.
- Per değeri rozeti ilk taşın sol alt köşesine (üstteki kart kapatıyordu); okey uyarıları küçük ve ıstakanın üstünde; sonuç kartında küçük taş yazıları düzeldi.

**Doğrulama:** 51 frontend testi (yeni: per bütün halinde taşınır), 219 backend testi önceki turda. Playwright: 844×390 (alt alta perler, merdiven düzeni, ceza), 390×844 çevrilmiş ekran, 1280×800 tablet; per sürükleme (8-9-10 → 27-28-29 birlikte), yandan sürükleyerek alma (taş bırakılan yuvada). Konsolda hata yok.

**Açık kalanlar:** Gerçek telefonda denenmedi. Commit / canlı yok.

## 2026-12-02 — 101 Okey ekranı baştan (gerçek 101 hissiyatı)

**Amaç:** Kullanıcı: "okey hiç olmamış, 101 hissiyatı istiyorum, frontend'de tam yap". Referans `ornek_resim.webp` (101 Okey Plus ekranı; logo/görsel kopyalanmadı, düzen alındı). İstekler: gösterge göster tuşu olmasın, satın al ve coin olmasın, oyuncu profili, mikrofon ve sohbet. Odalara bağlama ve ekonomi ileriki aşama (`PLAN.md`).

**Ne yapıldı:**
- Yarım kalan PixiJS masa motoru (`okey-board.js`, `okey-textures.js`) `okey.js`'e bağlandı; `okey.js` baştan yazıldı (masa canvas'ta, üstünde HTML katı). Kurallar `okey-rules.js`'ten (testli).
- Düzen (`okeyLayout`): üst şerit (çık, ses, sohbet, mikrofon, pes et; ortada karşı oyuncu), ortada lacivert ızgaralı per alanı ve sağında gösterge + deste (kalan sayı), iki yanda dikey oyuncu kartı + atılan taş yuvaları, altta tam genişlikte açık renk ahşap ıstaka, köşelerde Seri Diz / Çift Diz. Dokular kodla (`paintTable` şam deseni, krem taş arkası).
- Taşlar kayarak gider (desteden ıstakaya, ıstakadan yığına, rakibin çektiği/attığı); desteden/yandan sürükleyip istediği yuvaya bırakma; taşa dokun → hedefe dokun da çalışır. Yardımlı/Yardımsız düğmesi (grup çizgileri, per değerleri, işlenebilir per parlaması).
- Gösterge: elinde aynısı olan ilk turunda kendiliğinden gösteriyor (`autoShow`), tuş kalktı.
- Oyuncu kartı: avatar çevresinde süre halkası (son 5 sn kırmızı, sallanır), taş sayısı, açtı/çift, ceza, mikrofon rozeti, mesaj balonu; dokununca profil paneli (ülke, seviye, VIP, takip et, profili aç). Coin gösterilmiyor.
- Sesler: sıra gelince iki notalı zil, süre azalırken tik tak (`sound.js` `playTurn`, `playTick`).
- Mikrofon 4 kişilik masada: backend `play.py` grup kipi (Agora/LiveKit'te katılan hemen kanala girer; mesh yalnızca iki kişi). Masada iki insan varsa mesh'te de ikili sohbet. `play-voice.js` kimlerin bağlı olduğunu (`joined`) tutuyor. Mesaj artık kartta balon.
- El sonunda herkesin eli sonuç kartında küçük taşlarla.

**Doğrulama:** 219 backend testi (yeni: `test_group_voice_on_four_player_table`; okey masa testinde ikili sohbet), ruff temiz, 50 frontend testi. Tarayıcı (Playwright, headless Chromium; Chrome eklentisi bağlı değildi): 844×390 bota karşı çek/seç/at turları, botların açtığı perler masada, ceza uyarısı; 390×844 dik ekranda (CSS ile çevrilmiş) dokunma eşleşmesi ve oynama; 1280×800 tablet; iki misafir aynı masada mesaj balonu + mikrofon daveti. Konsolda hata yok (yalnızca favicon 404).

**Açık kalanlar:** Gerçek telefonda denenmedi. 4 gerçek oyuncu + Agora grup sesi canlıda denenmedi (testte mesh). Profil paneli takip etme tarayıcıda denenmedi. Commit / canlı yok (kullanıcı kararı).

## 2026-12-01 — 101 Okey (4 kişilik masa, eksik koltuğa bot) + tavla düzeltmeleri + "botlarla oyna" sorusu

**Amaç:** Kullanıcı: tavlada "Tamam" kalksın (son hamlede sıra kendiliğinden geçsin, geri al tur içinde çalışsın), sürükleme daha toleranslı olsun, yan çevirde isimler üstte karşı karşıya dursun, geri al renkli olsun; her oyunda rakip yoksa yarım dakika sonra "botlarla oynamak ister misin?" sorulsun; asıl iş gerçek kurallı, mobil görünümlü **101 Okey**, 4 kişilik masada eksik kişiler için çözüm bana bırakıldı.

**Ne yapıldı:**
- Tavla: motorda `confirm` aşaması kalktı (`backgammon.py`), son zar oynanınca `_end_turn`; süre dolunca da tur bitirilir. Tahtada `dropTarget`: pulun ve parmağın altındaki hane geçerli değilse pula en yakın geçerli hane seçilir (1,5 hane genişliğine kadar; dikeyde daha hoşgörülü), sürüklerken parlayan hane de buna göre. Yatay düzen: üstte tek sıra (geri · ben · durum · rakip · ses · pes et), tahta tam boy, iki yanında tuşlar; geri al turuncu, büyük.
- 101 Okey motoru `app/games/okey101.py` (kurallar pagat.com'daki anlatıma göre): 106 taş, gösterge/okey/sahte okey, 21-22 taş, 1 yalnızca küçük (12-13-1 yok), 101 ile açma ya da 5 çift (karışmaz), açınca aynı turda işleme, yan taş yalnızca o turda kullanılırsa (kullanılamazsa "geri bırak"), atılan okey yandan alınmaz, okey atma ve işlek taş atma +101, gösterge -101, puanlama (bitiren -101, çift ×2, okeyle ×2, elden -202 / 404, açmayan 202, en çok 404, eldeki okey 101), deste bitince yalnızca eldeki okey cezası. Tek el, en düşük puan kazanır. Bot: en iyi per dizilimini arar (`best_partition`, adım sınırlı), açar/işler, en işe yaramaz taşı atar. "Seri diz / Çift diz" önerisi aynı aramadan gelir.
- Masa (`realtime/play.py`): `play:queued` artık masada toplananları gönderir; dört kişilik oyunda en az iki kişi 25 sn bekleyince masa onlarla açılır, boş koltuklara bot oturur; tek kişiye istemci 30 sn'de bir "Botlarla oynamak ister misin?" sorar (bütün oyunlarda). Masadan çıkan ya da üst üste 3 tur süresi dolan oyuncunun yerine bot geçer (giden yenilmiş yazılır, maç diğerleri için sürer). Sesli sohbet yalnızca iki kişilik maçta; mesajlaşma 4 kişide de var.
- Ekran `frontend/js/games/okey.js` + CSS: hep yatay (iPhone'da 90° çevrilir), yeşil çuha masa, rakipler üst/sol/sağ (taş sayısı, açtı/çift, ceza), yığınlar köşelerde, deste + gösterge, yerdeki perler, ahşap ıstaka (2×15, dizilim cihazda saklanır), canlı per toplamı ("Per 78/101 · Çift 0/5"), sürükle-bırak (dizme, atma, işleme), sonuçta puan tablosu. Ana sayfadaki 101 Okey kartı `#/play/okey101`.

**Doğrulama:** 214 backend testi (yeni `tests/test_okey101.py` 13 test: per/okey kuralları, açma, yan taş, cezalar, puan tablosu, elden, deste sonu, bot oyunları bitiriyor ve taş sayısı korunuyor, iki insan + iki bot masası, çıkanın yerine bot) — kapsam %94; okey/play testleri 3 kez tekrar edildi; 46 frontend testi, ruff temiz. Tarayıcıda ayrı bir deneme sunucusunda (8100, geçici veritabanı; 8000'de EVA çalışıyordu) 844×390 telefon boyunda: bota karşı masa açıldı, bot gösterge gösterdi ve açtı, Seri diz (78), desteden çekme, taşı sürükleyip atma çalıştı, konsol hatası yok. Tavla yatay düzeni görüntülendi.

**Açık kalanlar:** Gerçek telefonda denenmedi (özellikle iPhone'da çevrilmiş ekranda sürükleme). 4 gerçek oyuncuyla masa denenmedi (test iki insanla). Tavlada toleranslı bırakma tarayıcı aracıyla denenemedi (PixiJS sentetik sürüklemeyi almadı); kod testi yok. Okeyde tek el oynanıyor (çok elli maç yok); bot orta seviye, deste çoğu elde bitiyor. Commit / canlı yok (kullanıcı kararı).

## 2026-11-28 (7) — Canlıya alma (commit `103ff02`)

**Amaç:** Kullanıcı bugünkü bütün işlerin (tavla, oyuncuyla/botla oyna, maçta sesli sohbet ve mesajlaşma, yatay kip) sunucuya alınmasını istedi ("her şeyi yap").

**Ne yapıldı:** Yerelde son kontroller → commit `103ff02` (md dosyaları ve `.claude/` hariç, Claude izi yok) → `git push`. Sunucuda (`/root/Muti`) önce `deploy/backup.sh` ile yedek (`deploy/backups/muti-2026-11-28_1604.sql.gz`), sonra `git pull --ff-only` ve `cd deploy && docker compose up -d --build`. Yalnızca uygulama konteyneri yeniden kuruldu; veritabanı ve Caddy çalışmaya devam etti.

**Doğrulama:** 201 backend + 46 frontend testi, ruff, pip-audit (açık yok), geçici veritabanında `alembic upgrade head` + `alembic check` (şema değişikliği yok). Canlıda uygulama production kipinde açıldı (`demo_mode=False, showcase_data=True`); site, API, yeni JS dosyaları ve ses dosyaları 200; canlı sayfada yeni modüller ve PixiJS 8.9.2 hatasız yüklendi, konsol hatası yok.

**Açık kalanlar:** GitHub CI sonucu bu bilgisayardan okunamadı (`gh` yok), kullanıcı Actions sekmesinden bakacak. Canlıda giriş yapılıp oynanmadı; kullanıcı telefonda tavla (bot, ses, sürükleme, yan çevir) ve iki hesapla mesajlaşma + sesli sohbeti deneyecek (sesli sohbet gerçek iki cihazla ilk kez denenecek). Ses dosyaları canlıda `application/octet-stream` olarak geliyor; tarayıcı çözüyor, sorun değil.

## 2026-11-28 (6) — Yatay tavla, maç içi mesajlaşma

**Amaç:** Kullanıcı tavlanın yan (yatay) durmasını ve oyunun içinde mesajlaşmayı istedi; sesli sohbetin olup olmadığını sordu (vardı).

**Ne yapıldı:**
- Yatay kip (`js/screens/play.js`, yalnızca `view.landscape` olan oyunlarda = tavla): başlıkta "📱 Yan çevir" tuşu, tercih `muti_play_landscape`. Önce `requestFullscreen` + `screen.orientation.lock('landscape')` denenir (Android). Ekran gerçekten yataysa düzen tam ekran: solda oyuncular, durum, mesaj/ses tuşları, Pes et; sağda 1.5:1 tahta. Ekran dikey kalırsa (iPhone) `.play-screen.is-rotated` ile 90° çevrilir; paneller (`#overlay-root`) ve uyarılar (`#toast-root`) da çevrilmiş ekranın içine taşınır, çıkınca yerine döner.
- Tahta (`backgammon-board.js`): `layout(genişlik, yükseklik)` her en/boy oranında çizer, kutu boyu değişince `fit()` yeniden ölçer. CSS ile çevrilmişken PixiJS'in dokunma noktası hesabı (`mapPositionToPoint`) 90° çevrilerek yapılır.
- Maç içi mesaj: sunucuda `play:chat` (yalnızca iki insan oyuncu, 1-120 karakter, birbirini engelleyenler yazışamaz, son 30 mesaj maç durumunda `chat` olarak saklanır, maç bitince de birkaç dakika yazışılabilir). Ekranda "💬 Mesaj" tuşu (okunmamış rozeti), panelde mesaj listesi + 8 hazır cümle + yazı alanı; gelen mesaj gönderenin kartının altında 4 sn balon.

**Doğrulama:** backend testleri (mesaj iki oyuncuya gider, saklanır, boş/uzun/engelli/bota mesaj reddedilir), ruff, frontend testleri + `node --check`. Tarayıcıda: gerçek yatay kipte tahta + zar + sürükleme; çevrilmiş kipte (pencere dikey gibi davrandırılarak) dokunarak seçme ve doğru haneye oynama; iki hesapla hazır cümle → karşıda balon + rozet. Konsol hatası yok.

**Açık kalanlar:** iPhone ve Android'de gerçek cihazla denenmedi. Çevrilmiş kipte telefonun klavyesi (mesaj yazarken) dik açılır; hazır cümleler bu durumda daha rahat.

## 2026-11-28 (5) — Oyuncuyla / botla oyna seçimi, onay pencereleri

**Amaç:** Kullanıcı zorluk seçimi istemedi (otomatik kalsın); lobide "oyuncuyla mı botla mı" seçimi, oyuncu gelmezse beklemeye devam; maçtayken sol üstteki geri tuşunun doğrudan çıkarmasını ve "Emin misin? Tekrar dokun" yazısını beğenmedi, büyük renkli tuşlar istedi. Eşleştirmenin nasıl çalıştığını sordu.

**Ne yapıldı:**
- Sunucu (`realtime/play.py`): `play:queue {game, mode}`; `mode="bot"` sıraya girmeden bota karşı maçı başlatır, `mode="human"` sırada bekler, bot hiç gelmez (`BOT_AFTER_SECONDS` / `bot_after` kaldırıldı). Geçersiz mod `invalid_mode`.
- Ekran (`js/screens/play.js`): lobide iki büyük renkli kart (👥 Oyuncuyla oyna / 🤖 Botla oyna); arama ekranında "Oyuncu aranıyor…", süre, "Beklemeden botla oyna" ve Vazgeç; "Tekrar oyna" son seçilen türle başlar. Maçtayken geri tuşu ve Pes et `openSheet` ile büyük yeşil "devam" / kırmızı "pes et" tuşlu onay paneli açar. Sonuç kartındaki tuşlar büyütüldü.

**Doğrulama:** backend testleri (bot modu hemen başlar, geçersiz mod, oyuncu modunda bot gelmeden bekleme), ruff, frontend testleri + `node --check`. Tarayıcıda: lobi, oyuncu arama, beklemeden botla oyna, geri tuşu onayı ("Oyuna devam et"), Pes et onayı → hükmen sonuç. Konsol hatası yok.

**Açık kalanlar:** yok.

## 2026-11-28 (4) — Tavla: ahşap sesler, maçta sesli sohbet, bot zorluğu, zar düzeltmeleri

**Amaç:** Kullanıcı çip seslerini tavla gibi bulmadı; zarın rastgeleliğini ve hangi kütüphanenin kullanıldığını sordu; maçta mikrofon/hoparlörle konuşmak istedi; hamlesi olmayan atışta da zarın dönmesini (sonra soluk kalmasını), hiç ihtimal yoksa hiç döndürülmemesini istedi; botun zorluğunu sordu.

**Ne yapıldı:**
- Ses: Kenney "Impact Sounds" (CC0) ahşap vuruşları (`impactWood_light/medium/heavy`) pul koyma, toplama, kırma için; zar için "Casino Audio"dan tek zar düşüşleri, iki zar ayrı ayrı + tahtada hafif tıkırtı. Çip kayıtları silindi. Lisanslar `assets/sounds/backgammon/LICENSE-Kenney-*.txt`.
- Zar: maç yöneticisinin rastgele kaynağı `random.SystemRandom()` (os.urandom; tohumsuz, tahmin edilemez). Önceden `random.Random(secrets.randbits(64))` (Mersenne Twister).
- Hamlesiz atış: istemci `last.passed` zarlarını önce yuvarlar, sonra soldurur. Hiçbir zar değeriyle tek hamle yoksa (`can_move_at_all`, ör. kırık pul + altı kapı kapalı) sunucu zar attırmadan sırayı geçirir (`state.blocked`), ekranda uyarı.
- Bot zorluğu (`Backgammon.BOT_LEVELS`): kolay = büyük rastgelelik + %25 rastgele hamle; orta = eski bot; zor = açık pulun 36 atıştan kaç atışla kırılacağını sayan (`_shots`), blok ve ev kapılarını ödüllendiren puanlama, rastgelelik yok. Seçim oyuncunun o oyundaki puanına göre (`bot_level_for`: <950 kolay, <1150 orta, üstü zor); kartta "BOT · Orta".
- Maçta sesli sohbet (bütün hızlı oyunlarda, yalnızca iki insan oyuncu): `play:voice_join` / `play:voice_leave` / `play:voice` / `play:voice_signal`; sağlayıcıya `match_join_info` (Agora / LiveKit kanalı `match-<id>`, mesh'te sinyali sunucu iki oyuncu arasında taşır). Biri katılınca diğerinde "Rakip konuşmak istiyor · Katıl" parlar, ikisi katılınca bağlanır. Ekranda mikrofon aç/kapa, hoparlör (karşı tarafın sesi) aç/kapa, kapat. Ses bağlantısı aramadaki `voice/call-media.js` (yeni `setSpeakerEnabled`). İstemci modülü `js/play-voice.js`.

**Doğrulama:** backend testleri (sesli sohbet akışı + sinyal taşıma, bota karşı yok, üç sağlayıcının maç kanalı, kapalı kapıda geçiş, bot seviyeleri ve atış sayımı), ruff, frontend testleri + `node --check`. Tarayıcıda iki hesapla (127.0.0.1 ve localhost) eşleşme → davet → vazgeç; bota karşı tavlada "BOT · Orta". Konsol hatası yok.

**Açık kalanlar:** Gerçek ses bağlantısı (mikrofon izni + Agora) iki cihazla denenmedi; otomatik tarayıcı izin penceresine dokunamıyor. Telefonda sesin kulaklıktan mı hoparlörden mi çıkacağını web sayfası seçemiyor. Kullanıcı isterse zorluğu kendisi de seçebilir (şimdilik otomatik).

## 2026-11-28 (3) — Tavla: PixiJS tahta, gerçek sesler

**Amaç:** Kullanıcı sesleri indirmemi, pulları daha gerçekçi yapmamı, kayarken pulların solmamasını ve tahtanın PixiJS ile (mobil oyunlar gibi akıcı) çizilmesini istedi.

**Ne yapıldı:**
- `js/games/backgammon-board.js` (yeni): PixiJS 8.9.2 (jsDelivr'dan ilk açılışta yüklenir) ile tahta motoru. 30 pul sprite'ı bir kez kurulur; her yeni durumda pullar eski konumlarıyla eşleştirilir (sunucunun hamle listesine göre, yoksa en yakın pul) ve kayarak gider; aynı pulun art arda hamleleri ara duraklardan geçen tek yolculuk. Kalkan pul büyür, gölgesi uzaklaşır. Sürükle-bırak ve dokun-dokun; pul parmağın biraz üstünde durur. Yardımlı kipte oynanabilir pullarda altın halka, hedef hanelerde parlayan üçgen ve pulun ineceği yerde beyaz halka. Zarlar atanın yarısına yuvarlanarak, sekerek ve yüz değiştirerek gelir; çift zarda yarım örtü. Pullar hiçbir durumda saydamlaşmaz.
- `js/games/backgammon-textures.js` (yeni): bütün dokular canvas'ta, ekranın piksel yoğunluğunda: dalgalı damarlı ve budaklı ceviz çerçeve, keçe gürültüsü, kakma çizgili haneler, pirinç menteşeler, oyulmuş toplama kanalı, eğimli kenarlı + iki oyuk halkalı + parlamalı pul (fildişi kemik lekeli, abanoz ahşap damarlı), yumuşak gölge, oyuk noktalı zar.
- `js/games/backgammon.js` sadeleşti: tahtayı yerleştirir (canvas her çizimde silinmez, yeni yerine taşınır), tuşlar, zar at tuşu (HTML, tahtanın üstünde), durum yazısı. Eski HTML/CSS tahta ve ilgili CSS silindi.
- Ses: Kenney "Casino Audio" paketinden (CC0, lisans dosyası yanında) zar atma, çip koyma, çarpışma, yığma kayıtları `frontend/assets/sounds/backgammon/`. `sound.js` kayıtları bir kez çözer, her çalışta rastgele biri + hafif hız farkı; tarayıcı .ogg çözemezse (eski iPhone) kodla üretilen sese düşer.

**Doğrulama:** frontend testleri (46) + bütün JS dosyalarında `node --check`; backend değişmedi (son tam koşu 194 test). Tarayıcıda bota karşı: başlangıç zarı, zar atma animasyonu, sürükleme, kurala aykırı bırakmada geri dönme + uyarı, dokunarak oynama, geri al, Tamam, botun turu, süre dolunca otomatik oynama; ses dosyaları tarayıcıda çözüldü. Konsol hatası yok. Ses kulakla dinlenmedi (araç ses duyamıyor).

**Açık kalanlar:** PixiJS CDN'den geliyor (internet yoksa tahta yerine "Tekrar dene" çıkar); istenirse `frontend/vendor/` altına konabilir. Telefonda gerçek cihazla denenmedi. Görsel kalite daha da artırılmak istenirse tasarımcı / Blender çizimi pul ve zar resimleri doku yerine konabilir (motor aynı kalır).

## 2026-11-28 (2) — Tavla: akıcılık, gerçekçi pullar, ses, otomatik oynama

**Amaç:** Kullanıcı "Kaybettin (hükmen)" ekranının ne olduğunu sordu (süre dolmuştu), sürüklemeyi yavaş/akıcı değil buldu, pulları yavan buldu, zar ve pul sesi istedi; Google Play'deki tavlalar kadar akıcı olmasını istiyor.

**Ne yapıldı:**
- Sürükleme: kopya pul `.bg-checker`'ın `transition: transform 0.15s` kuralını taşıyordu, her harekette 150 ms geriden geliyordu → `.bg-ghost` geçişsiz, `translate3d` + `requestAnimationFrame` (saniyede ~60 kare), pahalı `filter: drop-shadow` yerine `box-shadow`. Hamle kayması mesafeye göre 150-340 ms.
- Pullar: `css/app.css` içinde `--ck-light` / `--ck-dark` SVG'leri (eğimli kenar, iki oyuk halka, iç çanak, feTurbulence ile kemik / ahşap dokusu, parlama). Bir kez çizilir, bütün pullar aynı resmi kullanır.
- Ses: `js/games/sound.js` (Web Audio ile üretilen tık + tok; zar takırtısı, pul koyma, kırma, toplama). İlk dokunuşta açılır (tarayıcı kuralı). Aç/kapa `muti_game_sound`.
- Süre: `backgammon.on_timeout` artık turu oyuncunun yerine oynuyor (zar sunucuda `SystemRandom`, hamleler bot mantığıyla), `last.auto` ile ekranda uyarı. `idle` sayacı oyuncu kendisi oynayınca sıfırlanır; `MAX_IDLE_TURNS = 3` turda hükmen.
- Bot hızı: `GameEngine.bot_pace` (varsayılan 1); tavlada ilk pulda normal düşünür, sonrakiler 0.35 katı → bütün tur birkaç saniye.

**Doğrulama:** tavla + oyun testleri (24), tam backend testi, ruff, frontend testleri. Tarayıcıda bota karşı: yeni pullar, sürükleme, yanlış bırakmada geri dönme, Tamam, botun hızlı turu; konsol hatası yok. Ses tarayıcı aracıyla duyulamadığı için kulakla denenmedi.

**Açık kalanlar:** Play Store tavlaları gibi tam oyun motoru hissi için tahtanın Canvas/WebGL'e (PixiJS) taşınması ve tasarımcı / Blender çizimi görseller kullanıcıya önerildi, karar bekliyor. Gerçek kayıt sesler (CC0, ör. Kenney ses paketi) indirme onayı bekliyor.

## 2026-11-28 — Tavla: gerçekçi tahta, bütün kurallar, sürükle-bırak

**Amaç:** Kullanıcı tavlayı "oyuncak gibi" buldu: gerçekçi görünüm, gerçek zarlar, bütün kurallar (geri alma, mars...), pulu sürükleyerek oynama, yardımlı (gidilecek yer parlar) / yardımsız (hiçbir şey parlamaz) kip istedi. Sonradan: çift gelince 4 değil 2 zar görünsün, her hamlede zarın yarısı solsun.

**Ne yapıldı:**
- Motor (`games/backgammon.py`): yeni aşamalar `opening` (iki oyuncu birer zar atar, eşitse tekrar, büyük atan iki zarı yeniden atıp başlar), `confirm` (zarlar bitince "Tamam" beklenir). `undo` bu turun hamlelerini tek tek geri alır (kırma da geri gelir); geçmiş `history` istemciye gitmez. `reach`: bir pulun tek sürüklemede gidebileceği bütün yerler (iki zarı birden kullanan yollar dahil; ara durakta kırmayan yol seçilir). Süre dolduğunda yalnızca onay eksikse hükmen yenilgi yerine onaylanmış sayılır (`on_timeout`). `turn_no` her yeni turda artar.
- Maç yöneticisi (`realtime/play.py`): `on_timeout` oyunu bitirmezse maç sürer, yeni süre başlar; `turn_no` değişince süre baştan başlar (başlangıç zarından sonra ilk turun süresi eksik kalıyordu, tarayıcı denemesinde yakalandı).
- Ekran (`js/games/backgammon.js`, `css/app.css`): ahşap damarı ve keçe dokusu SVG gürültü filtresiyle, haneler krem/bordo, pullar halkalı fildişi/abanoz, 5'ten fazla pul üst üste biner (container query), bar menteşeli, toplanan pullar yan yatmış dilim. Zar noktalı küp; atılınca yuvarlanır, yüzü değişerek durur; zarlar atanın yarısında durur. Çift zar: iki zar, oynanan her hamlede birinci zarın yarısı, sonra tamamı, sonra ikinci zar solar. Pointer olaylarıyla sürükle-bırak (fare + dokunmatik), bırakılan pul sunucu cevabına kadar yerinde durur, kurala aykırıysa geri kayar. Rakibin hamlesi kayarak gelir, kırılan pul bara uçar. Yardım anahtarı tarayıcıda hatırlanır (`muti_bg_assist`). `play.js`'e `attach` / `afterRender` / `onError` kancaları eklendi (diğer oyunlar etkilenmez).
- Görseller internetten alınmadı: telif sorunu olmasın, her ekranda keskin dursun diye hepsi kodla çizildi.

**Doğrulama:** backend testleri (tavla 12 test: başlangıç zarı, geri al/onay, iki zarlık sürükleme, yolda kırmama, süre dolunca onay, yönetici akışı), ruff temiz, frontend testleri. Tarayıcıda bota karşı: başlangıç zarı, zar atma, sürükleme, geri al, yardımsız kipte yanlış yere bırakınca geri dönme ve uyarı, Tamam → bot oynadı; çift zarın yarım solması çizim denemesiyle görüldü.

**Açık kalanlar:** çok elli maç (3 / 5 el, mars = 2 sayı) yok, maç tek el. Ses efekti (zar, pul) yok. Telefonda dokunmatik sürükleme gerçek cihazda denenmedi.

## 2026-11-24 (3) — Tavla

**Amaç:** Kullanıcı Ludo yerine önce tavlayı istedi. Kararlarım: Türk tavlası, tek el, mars = rakip hiç pul toplayamadan bitirmek, katlama zarı yok (ileride "5'e maç" + katlama eklenebilir).

**Backend `app/games/backgammon.py`:** 24 hane (pozitif = sıra 0, negatif = sıra 1), bar, toplanan. Sıra: `"roll"` (zarı sunucu atar, motorlara `apply(..., rng)` parametresi eklendi) → tek tek pul hamlesi `{"from": hane | "bar", "to": hane | "off"}`. Giriş, kapı (2+ pul), kırma, toplama (tam zar ya da daha uzakta pul yoksa büyük zar). **Zorunlu hamle:** bütün azami hamle dizileri hesaplanır (aynı ilk hamleyle aynı yere varan yollar bir kez), hamle bunlardan birinin başı olmalı; yalnızca bir zar oynanabiliyorsa büyüğü. Oynanacak hamle yoksa sıra kendiliğinden geçer (`last.passed`). `view`: kalan yol (pip), sırası gelene `legal` hamleler. Bot: bütün dizileri basit puanla (yol farkı, kırma, kapı, açık pul cezası) değerlendirip en iyisini adım adım oynar. Süre: 60 sn / el.

**Frontend:** `js/games/backgammon.js` — kişi kendi evini sağ altta görür (sıra 1 için tahta aynalanır), ahşap tahta, üçgen haneler, pul yığınları (5'ten fazlası sayıyla), bar, sağda toplama yerleri, ortada zar (kullanılan soluk) / "Zar at" düğmesi; dokun: pul → parlayan hedef; son hamle iniş animasyonu, zar dönme animasyonu; "oynanacak hamle yok" bildirimi; sonuçta "MARS!". Oyun ekranına `view.handle` / `view.statusText` kancaları eklendi. Ana sayfada Tavla "Hızlı oyna".

**Doğrulama:** `pytest` 187/187 (`backgammon.py` %98), ruff temiz; yeni `tests/test_backgammon.py` (7: başlangıç + zar, kırma + bardan giriş zorunlu, kapalı giriş + kendiliğinden pas, iki zar zorunlu + büyük zar kuralı, toplama + mars, geçersiz hamleler, bot-bot tam oyun pul sayısı korunur). Tarayıcıda (ayrı port 8100, geçici veritabanı) bota karşı ~10 el: kırılma, bardan giriş, pas; tahtada pul sayısı 15/15; pes et → hükmen sonuç.

**Açık kalanlar:** İki insan arası tavla tarayıcıda denenmedi (eşleşme altyapısı TKM'de denendi, aynı kod). Zar görseli Unicode karakter (sonra çizim). 5'e maç / katlama zarı. Ludo.

## 2026-11-24 (2) — Hızlı oyun: eşleşme, bot, istatistik (1. aşama)

**Amaç:** Kullanıcı oyunlarda eşleşme / rakip arama istedi. Kararlar: ücretsiz (kazanılan coin hediyeyle elmasa → paraya dönerdi, kullanıcı kendisi fark etti), bot olsun, önce eşleşme altyapısı mevcut iki oyunla, sonra Ludo. Unity yok (HTML5). Plan `PLAN.md`.

**Backend:**
- `app/games/` — oyun motorları (yalnızca kurallar, ağ/DB yok): `base.py` sözleşme (`new_state`, `to_move`, `apply` → `Outcome`, `on_timeout`, `view` = gizli bilgiyi saklar, `bot_move`), `connect4.py` (kazanan dörtlü hücreleri, bot: kazan → engelle → rakibe kazanç bırakma → orta, %25 rastgele), `rps.py` (seçim rakipten gizli, en fazla 9 tur). Yeni oyun = yeni motor + `ENGINES`.
- `realtime/play.py` — `PlayManager`: oyun başına bekleme sırası, puan penceresi (150 + 50/sn) ile eşleşme, `BOT_AFTER_SECONDS=12` sonra bot (`id` negatif, `is_bot`), koltuklar rastgele, hamle süresi (motorun `move_seconds`; TKM'de biri seçince diğerinin süresi uzamaz), sürüm (`version`) ile eski zamanlayıcı/bot görevleri geçersiz olur, `leave` = hükmen, `resume`, son bağlantı kopunca sıradan çıkar. DEMO: bellek içi.
- Kanal `/ws/me` (yeni olaylar `play:queue/cancel/move/leave/resume` → `play:queued/state/cancelled/idle/error`), olay sınırı 40/10 sn.
- Tablolar `game_results` (maç × oyuncu) ve `game_stats` (kişi × oyun, Elo 1000'den, K=32; bota karşı puan değişmez) — migration `1e4418694ae8`. `game_service` (`record_match`, `list_games`, `leaderboard`), router `games` (`GET /games`, `GET /games/{oyun}/leaderboard`).

**Frontend:** `js/screens/play.js` (`#/play/:oyun`: lobi + istatistik + sıralama, radar animasyonlu arama ekranı + sayaç, oyuncu kartları + süre çubuğu, Pes et (iki dokunuş), sonuç kartı + konfeti + puan değişimi, Tekrar oyna; bağlantı geri gelince `play:resume`), `js/games/views.js` (Dört Bağla tahtası: taş düşme + kazanan dörtlü parlama; TKM: skor, açılan seçimler, seçim düğmeleri), ana sayfada Dört Bağla / TKM "Hızlı oyna" etiketiyle oyun ekranına gider. Oda içindeki masalar değişmedi (3. aşamada aynı motora geçecek).

**Doğrulama:** `pytest` 180/180, kapsam %95 (`play.py` %95), ruff temiz; yeni `tests/test_play.py` (8: motor kuralları, bot kazanır/keser, TKM gizlilik, Elo, iki kişi eşleşip oynar + istatistik + sıralama, bot gelir + puan değişmez, iptal/resume/pes/süre dolumu). `node --test` 46/46. Tarayıcıda (ayrı port 8100 + geçici veritabanı; kullanıcının açık backend'ine dokunulmadı): bota karşı Dört Bağla baştan sona, Muti ↔ Mert TKM eşleşmesi (seçim gizli, +16 / −16), konsol hatası yok.

**Açık kalanlar:** Ludo (2. aşama). Oda masalarının aynı motora geçmesi. Kazanana ödül (XP/görev) kararı. Kullanıcının açık backend'i eski kodla çalışıyor → yeniden başlatılmalı (yeni tabloları `create_all` kurar).

## 2026-11-24 — Animasyon sistemi (panelden yönetilen Lottie / SVGA)

**Amaç:** Kullanıcı hediye/giriş animasyonlarının kod yazmadan, panelden ve veritabanından yönetilmesini istedi ("modern standartta"). Kararlar: biçim Lottie + SVGA, başlangıç içeriği 4 örnek + panelden yükleme, ses var. Plan `PLAN.md`.

**Backend:**
- Yeni tablo `animations` (`models/animation.py`: biçim, dosya/ses anahtarı, gösterim `fullscreen`/`banner`, süre, en-boy, boyut, aktif). `gifts.animation_id` ve `store_items.animation_id` (giriş efekti), `lazy="selectin"` ilişki; pasif animasyon istemciye gitmez. Migration `86a8b55ea97d`.
- `animation_service`: biçim içerikten tanınır. Lottie denetimi (alanlar, süre 0,2-10 sn, en-boy ≤ 4096, **expression = JavaScript reddedilir**, dış adresten görsel reddedilir); SVGA 2.x denetimi (zlib + elle protobuf okuma: fps/kare/en-boy, açılınca en fazla 40 MB = zip bombası koruması; 1.x zip reddedilir); mp3 sihirli bayt, ≤ 600 KB; dosya ≤ 3 MB.
- Panel uçları (`catalog.manage`; silme `recent_auth`): `GET/POST /admin/animations`, `PATCH /admin/animations/{id}`, `PUT .../file`, `PUT/DELETE .../sound`, `DELETE /admin/animations/{id}` (bağlar boşalır, dosyalar silinir), `GET/PATCH /admin/catalog/entry-effects`, hediye PATCH'ine `animation_id` (null = kaldır). Hepsi `audit` + personel işlem kaydı.
- Herkese açık `GET /media/animations/{ad}`: yalnızca kayıtlı dosya, bir yıl `immutable` önbellek (dosya değişince adı değişir), `nosniff`, CORS `*`.
- `GiftOut.animation`, `EntryEffect.animation` → `gift:sent` ve `room:user_joined` olaylarında da gider.
- Başlangıç animasyonları `app/assets/animations/` (aşağıdaki ek). `ensure_starter_animations` açılışta yalnızca hiç animasyon yoksa ve personel daha önce animasyon silmediyse ekler (canlıda da gelir).

**Frontend:**
- `js/fx/queue.js` (saf sıra mantığı: öncelik büyük > giriş > orta, kendi hediyen öne geçer, sıra 20'yi aşınca en düşük öncelikli en eski atılır) + `js/fx/player.js` (oynatıcı kütüphaneleri ilk gerekince indirilir: `lottie_light` 5.12.2 cdnjs — expression çalıştırmaz, `svgaplayerweb` 2.3.2 jsdelivr; Lottie verisi bellekte saklanır, oda açılınca boşta önceden indirilir; açılamazsa CSS animasyonuna düşer; sekme gizliyken oynatmaz; `prefers-reduced-motion`; ses yalnızca ayar açıksa).
- Oda: büyük CSS hediyesi ve tam ekran CSS girişi de aynı sıraya alındı (eskiden ayrı kuyruklar üst üste biniyordu). Canlı yayın: animasyonlu hediye ve giriş efekti.
- Ayarlar → Animasyonlar: "Hediye ve giriş animasyonları" ve "Animasyon sesi" anahtarları (cihazda).
- Panel → Animasyonlar (`js/admin/animations.js`): yüklemeden önce önizleme, kartlarda dönen önizleme, ses ekle/kaldır, dosya değiştir, sil (iki dokunuş), hediye ve giriş efekti bağlama tabloları. Panel sayfaları artık temizlik fonksiyonu döndürebiliyor.

**Doğrulama:** `pytest` 172/172, kapsam %95, ruff temiz; yeni `tests/test_animations.py` (5: güvensiz/bozuk dosyalar, Lottie+SVGA+ses yükleme ve değiştirme, yetki, başlangıç animasyonlarının odaya gitmesi, bağlama/silme/CSS'e dönüş). `node --test` 46/46 (yeni `fx-queue.test.js`). Geçici veritabanıyla tarayıcıda: panelde liste/önizleme/bağlama, odada Taç (tam ekran) ve Kalp (şerit) animasyonu, konsol hatası yok. SVGA: yükleme, yerel ve sunucudaki dosyanın çözülmesi denendi; gerçek bir SVGA dosyasıyla görüntü denenmedi (elde yoktu). Hata düzeltmesi denemede çıktı: `.room > *` kuralı animasyon katmanını ekran dışına itiyordu → `position: absolute !important`.
- Yerel `backend/app.db`: `gifts` ve `store_items`'a `animation_id` elle eklendi (yedek `backend/app.db.bak`); `animations` tablosunu açılışta `create_all` kurar.

**Ek (aynı gün):** Kullanıcı elle çizdiğim 4 animasyonu "CSS gibi, göze hoş değil" buldu → silindi (`generate.py` dahil). LottieFiles'ın herkese açık arama servisinden (GraphQL) hediyelere uyan ~110 aday indirilip bizim denetimimizden geçirildi (11'i expression/süre yüzünden elendi), galeride gözle bakılıp en iyi 15'i seçildi: Gül, Kahve, Pasta, Zar, Taç (2), Spor araba, Havai fişek (Yat), Yakut (Şato), Roket (2), Ejderha, Gezegen, Kıvılcım, Elmas (bağsız). Kaynak adresleri `backend/app/assets/animations/CREDITS.md`. Odada spor araba, taç ve pasta denendi. Not: ücretsiz Lottie'lerin çoğu düz (flat) çizim; TopTop seviyesinde gerçekçi 3D hediye için ücretli SVGA paketi ya da tasarımcı gerekir.

**Açık kalanlar:** Gerçekçi 3D hediyeler (ücretli SVGA / şeffaf video). Gerçek SVGA dosyasıyla deneme. Mağazada giriş efekti önizlemesi hâlâ CSS (animasyonu göstermiyor). Dosyalar sunucu diskinde (`MEDIA_DIR`); çok sunucuda nesne deposu gerekir. VAP / şeffaf MP4 biçimi yok.

## 2026-11-23 (7) — Aile kaldırıldı, VIP 2.0 (seviye puanla yükselir, ayrıcalıklar), oda teması yeniden

**Amaç:** Kullanıcı aileyi gereksiz buldu (ajans var). Xena benzeri VIP: önce VIP alınır, sonra seviye yükselir; oda teması VIP'e bağlı olsun (hazır tema, kendi fotoğrafı yükseldikçe). Araştırma ve kararlar `PLAN.md`.

**Aile kaldırıldı:** `family_service`, aile uçları ve şemaları, `FAMILY_MESSAGE` olayı, sıralamadaki "families" türü, etkinlikteki `family_gifts`, `UserOut.family` rozeti, profil başarısı "Aile Ferdi", örnek veri, aile testleri; frontend `families.js`, rotalar, API metotları, isim yanındaki aile rozetleri, panel kullanıcı tablosu sütunu. CP korunuyor: `models/family.py` → `models/couple.py`. Migration `remove_families` (önce `family_members`, sonra `families`: PostgreSQL yabancı anahtar sırası elle düzeltildi). Canlıda varsa aile verisi silinir.

**VIP 2.0 (backend):**
- `vip_service` baştan: tek üyelik (`MEMBERSHIP_PRICE` 3.000 coin / 30 gün) → VIP 1. VIP'ken harcanan coin (`POINT_TYPES`: hediye, mağaza, çark, kırmızı zarf, ücretli arama, VIP uzatma) `User.vip_points`; eşikler 0 / 5k / 20k / 50k / 120k / 300k / 800k → VIP 1-7. Puan ve seviye düşmez; üyelik bitince ayrıcalıklar durur, yenileyince devam. Puanı `wallet_service.change_balance` içinden `vip_service.add_points` yazar (tek komut, üyelik yoksa yazmaz).
- Seviye eşyaları stil adıyla (`level_item_styles`, `sync_items`): isim rengi, taç girişi, neon balon, kraliyet çerçevesi, tam ekran ejderha, altın isim. Günlük ödül seviyeye göre 30-800 coin.
- Ayrıcalıklar (`PERKS`, sunucuda denetlenir): oda teması VIP 2 / hareketli VIP 3 (`ROOM_THEMES`, `PATCH /rooms/{id}` `theme`), kendi oda arka planı VIP 4 (`background_url`, yeni yükleme türü `room_background`, yalnızca kendi yüklediği), GIF avatar/arka plan VIP 6 (medyada GIF tanıma), atılmama VIP 5 ve susturulmama VIP 7 (yalnızca oda sahibi yapabilir; `vip_protected`), gizli profil ziyareti VIP 5, özel ID VIP 7 (`User.vanity_id` benzersiz, gerçek bir ID ile çakışamaz; `PUT /vip/vanity-id`).
- `VipStatus` yeni alanlar (puan, sonraki seviye, saklı seviye, seviye listesi); `POST /vip/purchase` artık gövdesiz. Panelden VIP verme 1-7.
- Mağazada oda teması satışı kapandı (`ensure_extra_items` var olanları da satıştan kaldırır).
- Migration `vip_points_vanity_id_room_theme`.

**Frontend:** yeni VIP ekranı (üyelik kartı, ilerleme çubuğu, 7 seviyenin ayrıcalıkları kilitli/açık, günlük ödül, VIP 7'de özel ID formu); oda arka planı = yüklenen görsel ya da hazır tema (`backdropHtml`), 6 tema CSS (Kuzey Işıkları, Gece Şehri, Sahil; hareketli: Galaksi, Neon Kulüp, Yağmurlu Gece); oda ayarlarında VIP kilitli tema seçici + arka plan yükleme; VIP 3+ odaya girişte altın duyuru; profilde özel ID; GIF seçilince küçültülmüyor (animasyon korunur).

**Doğrulama:** `pytest` 167/167, kapsam %95, ruff temiz. Yeni `tests/test_vip_perks.py` (3), VIP testleri yeniden yazıldı. `node --test` 42/42. Yerel `app.db`'ye yeni kolonlar elle eklendi. Tarayıcıda denenmedi.

**Açık kalanlar:** Animasyonlar (ayrı çalışma, PLAN.md 4). VIP'e özel hediyeler (Xena'da var) yok. Oda teması önizlemesi tarayıcıda görülmedi.

## 2026-11-23 (6) — Etkinlik 2.0, sıralama ödülleri, yeni mağaza eşyaları, kırmızı zarf, şans çarkı, şifreli oda, oda seviyesi, hediye duvarı

**Amaç:** Kullanıcı "eksik özelliklerin hepsi" dedi (PLAN.md A-D). Özel ID ve rastgele eşleşme sonraya kaldı (aşağıda).

**A. Etkinlik 2.0 + sıralama ödülleri (backend):**
- `Event`: `gift_id`, `prizes` (sıra aralığı → coin ve/veya eşya + gün), `goal` + `goal_prize` (hedefe ulaşan herkes). Türler: `gifts_sent`, `gifts_received`, `gift_count` (belirli hediye adedi), `room_gifts` (ödül oda sahibine), `family_gifts` (ödül aile reisine). Eski `rewards` (coin listesi) okunmaya devam ediyor.
- `event_service` yeniden yazıldı: `finalize` (sıra + hedef ödülleri, idempotency anahtarları `event:<id>:r<sıra>` / `:goal`), `finalize_due`, panel için `admin_list/create/update/delete` (kurallar: tarih, hediye seçimi, çakışan sıra, boş ödül, hedef yalnızca kişi türlerinde; dağıtılmış etkinlik değiştirilemez/silinemez; `staff_service.record` + audit).
- Panel uçları: `GET/POST /admin/events`, `PUT/DELETE /admin/events/{id}`, `GET /admin/reward-items`; yeni yetki `events.manage` (yalnızca admin rolünde).
- `leaderboard_service`: `gift_count` puanı, `room_scores` / `family_scores`, haftalık ödül `award_last_week` (geçen haftanın Zengin + Çekici ilk 3'ü: 20.000 / 10.000 / 5.000 coin + 7 günlük altın/gümüş/bronz çerçeve), `recent_winners`. Yeni tablo `leaderboard_awards` (hafta+tür+sıra benzersiz → bir kez). Uç `GET /leaderboards/winners`.
- `app/jobs.py` (yeni): dakikada bir biten etkinlikleri dağıtır, haftalık ödülü verir, süresi dolan kırmızı zarfları iade eder. `BACKGROUND_JOBS` ayarı (testlerde kapalı, testler `client.portal.call(jobs.run_once)` ile çağırır).
- Ödül eşyaları satılmaz (`is_active=False`); **hata düzeltmesi:** `store_service.set_equipped` satışta olmayan eşyayı "bulunamadı" diye reddediyordu, kazanan ödül çerçevesini takamazdı → takarken yalnızca sahiplik kontrol ediliyor.

**B. Mağaza:** yeni türler `name_color` (renkli isim), `mic_wave` (konuşurken koltukta dönen halka), `room_theme` (sahibinin odalarının arka planı), `badge` (isim yanında rozet; profilde rozet duvarı), tam ekran giriş efekti (`entry-full-*` stili). `UserOut`'a `name_color`, `mic_wave`, `room_theme`, `badge`. `catalog_service.EXTRA_ITEMS` + `ensure_extra_items` (katalog doluyken de eksikleri ekler: canlıdaki veritabanına da gelir).

**C. Oda canlılığı:**
- Kırmızı zarf: tablolar `red_packets`, `red_packet_claims` (`models/fun.py`), `red_packet_service` (5 sn sonra açılır, pay "kalan ortalamanın en fazla 2 katı", tek komutla düşme + yeniden deneme, kişi başı bir kez, 3 dk sonra kalan iade, idempotency). Uçlar `POST/GET /rooms/{id}/red-packets`, `POST .../{pid}/claim`. Olaylar `room:red_packet`, `room:red_packet_claimed`.
- Şans çarkı: `wheel_service` (100 coin, 8 dilim, coin dönüşü ~%78 + çerçeve; sunucu çeker; aynı istek iki kez çevirmez). Uçlar `GET /wheel`, `POST /wheel/spin`.
- Oda seviyesi: `room_service.room_level` (odada bugüne kadar gönderilen hediye toplamı → Lv.1-10), `RoomOut.level/gift_total/next_level_at`.
- Şifreli oda + hoş geldin mesajı: `Room.password_hash` (bcrypt), `Room.welcome_message`; `PATCH /rooms/{id}` `password` ("" kaldırır) ve `welcome_message`; `POST /rooms/{id}/unlock` (10 dk'da 5 yanlış deneme sınırı); WebSocket girişinde şifre kontrolü (kapanış kodu 4423); sahip ve yöneticiler şifresiz.

**D. Sosyal:** profilde hediye duvarı `GET /users/{id}/gift-wall` (defterden, tür başına adet).

**Frontend:** etkinlik ekranı (ödül tablosu, hedef çubuğu, oda/aile sıralaması), sıralamada haftalık ödül şeridi + geçen haftanın kazananları, panelde "Etkinlikler" sayfası, mağazada 4 yeni sekme, `ui.userName` (renkli isim + rozet: oda sohbeti, koltuk, yayın sohbeti, profil), oda teması katmanı, tam ekran giriş, `red-packets.js` (zarf yığını + bırakma paneli), `wheel.js` (SVG çark), şifre kapısı ekranı, oda ayarlarında şifre + hoş geldin mesajı, başlıkta Lv. rozeti, profilde rozet ve hediye duvarı. Özelleştir panellerine kırmızı zarf + şans çarkı.

**Doğrulama:** `pytest` 167/167, kapsam %95, ruff temiz. Yeni testler: `test_events.py` (4), `test_store_extra.py` (2), `test_fun.py` (5). 3 Alembic migration'ı (`event_prizes_and_leaderboard_awards`, `red_packets_room_password_welcome`). `node --test` 42/42. Tarayıcıda denenmedi.

**Açık kalanlar:** Yerel `backend/app.db` eski şemada kalır (otomatik oluşturma var olan tabloya kolon eklemez) → silinmeli ya da `alembic stamp 8cd346dc3a12 && alembic upgrade head`. Özel ID (güzel numara) ve rastgele sesli eşleşme yapılmadı (eşleşme yabancılar arası sesli görüşme: yaş kapısı ve şikâyet akışı ayrıca düşünülmeli). Telefonda deneme.

## 2026-11-23 (5) — Alt çubuk ikonları, maskot avatar, profil kapağı, fotoğraf büyütücü, Anılar paylaş düğmesi

**Amaç:** Kullanıcı daha özgün ve modern bir görünüm istedi; yeni hesaplara insan fotoğrafı yerine maskot avatar; profilde kapak fotoğrafı; fotoğraflara dokununca büyütme; Anılar'daki kalem simgesi yerine daha iyisi.

**Ne yapıldı (yalnızca frontend):**
- Alt çubuk (`app.js` `TAB_ICONS`, `css` "ALT SEKME ÇUBUĞU"): kendi çizdiğimiz iki katmanlı ikonlar (Muti = içinde ses dalgası olan ev, Anılar = üst üste iki fotoğraf, Odalar = mikrofon, Mesajlar = iki balon, Profil = yuvarlatılmış kare içinde kişi). Seçili değilken çizgi, seçilince gövde degrade dolgu. Seçili sekmenin altında üç çubuklu küçük "ses dalgası" (hareket azaltma ayarında durur). Çubuk yüzen cam dock; ortadaki Odalar düğmesi hafif dönük kare, seçilince yuvarlağa döner.
- Varsayılan avatar: `assets/default-avatar.svg` (insan değil, ses balonu maskotu); `ui.avatarImg` fotoğrafı olmayana bunu verir, tonu kullanıcı id'sine göre döner (`--hue`). `config.DEFAULT_AVATAR_URL` değişti.
- Profil: üstte kapak fotoğrafı (yoksa kişiye göre tonlu degrade; kendi profilinde "Kapak fotoğrafı ekle" → profil düzenleme), avatar kapağın kenarına biner. Kapak ve profil fotoğrafına dokununca büyür.
- `ui.openPhotoViewer`: tam ekran; iki parmakla / çift dokunuşla yakınlaşma (4x'e kadar), yakınken sürükleme, aşağı çekince ya da dışına dokununca kapanma, Esc. Sohbet fotoğrafı, Anılar (tek dokunuş büyütür, çift dokunuş yine beğenir), profil/kapak.
- Anılar: kalem yerine "artı + parıltı" ikonlu, yazılı "Paylaş" düğmesi.

**Doğrulama:** `node --check` tüm ekranlar, `node --test` 42/42. Tarayıcıda görsel kontrol yapılmadı (kullanıcı bakacak).

**Ek (kullanıcı geri bildirimi):** Çizgi ikonlar sönük bulundu → hepsi içi dolu: Muti = uygulama logosu (yuvarlatılmış kare içinde M), Anılar/Mesajlar dolu, Profil sekmesinde kişinin kendi profil fotoğrafı (yoksa dolu kullanıcı ikonu; profil düzenlenince `profile-updated` olayıyla yenilenir). Maskot avatar beğenilmedi → klasik kullanıcı silüeti (baş + omuzlar, mor degrade, tonu kişiye göre).
Sonra: ikonlar seçili değilken sönük bulundu → her sekmenin kendi canlı degradesi her zaman açık (Muti mor-pembe, Anılar turuncu-pembe, Mesajlar mavi, Profil yeşil-mavi; hafif renkli parıltı). Seçili sekme: beyaz kalın yazı, ikon biraz büyür/yükselir, altında ses dalgası.

## 2026-11-23 (4) — Çok kişilik canlı yayın (konuk) + yayın PK'si; müzik düzeltmeleri

**Amaç:** Yayına birkaç kişi eklenebilsin ve PK atılabilsin (PLAN.md 4. aşama, kullanıcının sadeleştirdiği hali: aynı yayına konuk). Yayın bitince müzik çalmaya devam ediyordu; normal kullanıcılar "Müzik" simgesini görmemeli, yalnızca "Müziği kapat".

**Backend:**
- `live_service`: `Camera.guests` (sahne: yayıncı + konuklar, en fazla `MAX_STAGE` = 6) ve `Camera.invites` (60 sn geçerli davet). `invite_guest` (yalnızca yayıncı; izleyen kişi; sahne dolu değil; `voice_provider.supports_live_guests` — yalnızca Agora), `accept_invite`, `remove_guest` (kendisi / yayıncı / oda yöneticisi; başkası indirirse Agora bağlantısı da kesilir), `stage_ids`. Konuk da `camera/join`'de gönderme izni alır. Konuk yayın ekranından çıkınca sahneden iner. Yayın bitince (`_stop`) müzik (`music_service.end_room_music`) ve PK (`activity_service.end_pk`) da biter. Audit: `live_guest_invited/joined/removed`.
- `activity_service` PK: yayın odasında takımlar kişi bazlı (`red_users`/`blue_users`): sahne çift sayıda (2/4/6) olmalı (`pk_needs_even_stage`), ilk yarı kırmızı. Hediye alıcının takımına yazılır.
- Uçlar (`routers/activities.py`): `POST /rooms/{id}/live/invites/{user_id}`, `POST /rooms/{id}/live/guests` (kabul), `DELETE /rooms/{id}/live/guests/{user_id}`. PK aynı `POST/DELETE /rooms/{id}/pk`. Event: `live:guest_invite` (kişiye özel kanal); `room:camera_updated` artık `camera.guests` taşır.
- Şemalar: `LiveCameraOut.guests`, `PkOut.red_users/blue_users`. `VoiceProvider.supports_live_guests` (Agora True).

**Frontend:** `live-video.js` Agora: her kişiye bir kutu, ekran kişi sayısına göre bölünür (`setStage`); yalnızca sahnedekiler çizilir. `live.js`: davet paneli ("Yayına katıl"), sahneye çıkınca/inince gönderen↔izleyen olarak yeniden bağlanma, kutularda ad + PK takım rengi, üstte PK çubuğu (puan, süre, kazanan), hediye sahnedeki herkese. `live-tools.js`: yayıncıya "Konuk ekle" (davet/indir) ve "PK başlat/bitir" (1/3/5/10 dk), konuğa mikrofon/çevir/"Yayından in". Müzik simgesi yalnızca oda sahibi/yöneticide; diğerlerine "Müziği kapat"; "♪" şeridine dokunmak normal kullanıcıda müziği kendi için kapatır.

**Doğrulama:** `pytest` 156/156, kapsam %95, ruff temiz. Yeni `tests/test_live_guests.py` (3 test: mesh'te kapalı, davet/kabul/inme/yetkiler + PK puanları + yayın bitince PK sonu, sahne sınırı) ve `test_music_stops_when_live_ends`. `node --test` 42/42. Tarayıcıda denenmedi; çok kişilik yayın yalnızca Agora'da çalışır (geliştirmede `VOICE_PROVIDER=agora` gerekir).

**Açık kalanlar:** Telefonda iki-üç hesapla deneme. Konuk daveti yalnızca yayın ekranındayken görünür. Farklı yayınlar arası PK (iki ayrı yayıncının yayınlarını birleştirme) yok.

## 2026-11-23 (3) — Canlı yayında "Özelleştir" paneli, oda/yayın müziği, paylaş (PLAN.md 1-3. aşama)

**Amaç:** Canlı yayında yönetim, müzik ve paylaşma yoktu; odalarda müzik yoktu. Kullanıcı kararları PLAN.md'de. PK (4. aşama) sonraya.

**Backend:**
- Yeni tablo `music_tracks` (`models/music.py` `MusicTrack`: sahibi, başlık, süre, boyut, depo anahtarı) + Alembic migration `20261123_8cd346dc3a12_add_music_tracks`.
- `services/music_service.py` (yeni): şarkı yükleme (MP3/M4A/OGG sihirli bayt kontrolü, 15 MB, saatte 20, kişi başı 30, süre 1 sn–30 dk, misafir yükleyemez), şarkılarım, silme (çalan listeden de çıkar), herkese açık dosya. Oda müziği bellek içi (DEMO): liste, çal/duraklat/önceki/sonraki/sar, şarkı bitince sunucu zamanlayıcısıyla sıradakine geçer (`version` ile eski zamanlayıcı geçersiz). Yalnızca oda sahibi/yöneticisi ve yalnızca KENDİ şarkısı. Event `room:music_updated`; `GET /rooms/{id}/activities` cevabında `music`. Oda kapanınca (`moderation_service.shut_down_room`) müzik unutulur; hesap silinince şarkı dosyaları silinir (`auth_service`). Audit: `music_uploaded`, `music_deleted`, `room_music_set`.
- `routers/music.py` (yeni): `POST /music?title=&duration=`, `GET /music/mine`, `DELETE /music/{id}`, `GET /music/files/{ad}` (Range destekli), `PUT|DELETE /rooms/{id}/music`, `POST /rooms/{id}/music/control`.
- `config.py`: `MUSIC_MAX_BYTES`, `MUSIC_UPLOADS_PER_HOUR`, `MUSIC_TRACKS_PER_USER`. `media_storage.KEY_PATTERN`: `music/` klasörü.
- Yayında yönetim için yeni uç gerekmedi: yayın odası da `Room`; rol/susturma/atma uçlarının yayında çalıştığı testle doğrulandı.
- `demo/seed.py`: örnek geçmiş 30 → 45 gün, ajans katılımı 20 → 40 gün (`AGENCY_JOINED_DAYS`). Neden: ayın 20'sinden sonra geçen aya ajans kazancı düşmüyordu, `test_agency_month_settlement_pays_once` ayın gününe göre kırılıyordu (müzikle ilgisiz, eski hata).

**Frontend:** `live-tools.js` (Özelleştir ızgarası, role göre; izleyiciler: yönetici yap/al, 30 dk sustur, at), `music.js` (çalar + panel; her cihaz kendisi çalar, 5 sn'de bir / 1,5 sn sapmada düzeltir, "arka plan sesi" cihazda saklanır), `music-sync.js` + `share-link.js` (saf, testli), `share-sheet.js` (kopyala, telefonun paylaş menüsü, sohbetlere gönder). Canlı yayında alt çubuk: Özelleştir + Hediye/Bitir; mikrofon/çevir panele taşındı; izleyici yayın sesini kendi cihazında kapatabilir (`setOutputMuted`). Odada "Daha fazla" paneline Müzik, Arka plan sesi, gerçek Paylaş. Sohbette oda/yayın linki "Katıl" kartı.

**Doğrulama:** `pytest` 152/152, kapsam %95 (`music_service` %92), ruff temiz. Yeni `tests/test_music.py` 5 test. `node --test` 42/42 (yeni `music-share.test.js` 4 test). Tarayıcı/telefonda denenmedi.

**Ek (aynı gün):** Odalara da alt çubukta "Özelleştir" simgesi (`live-tools.js` `roomToolItems` + ortak `openToolGrid`): müzik, arka plan sesi, mikrofon (koltuktaysa), odadakiler, etkinlikler (PK/video/karaoke), oyunlar, paylaş, oda ayarları (yönetici), odayı kapat (sahip) / şikâyet. Kullanıcının "m4a yükleyince Not Found" hatası: çalışan backend eski koddu (yeniden başlatılmamıştı, `/api/v1/music` yoktu) — kod hatası değil.

**Açık kalanlar:** Telefonda deneme. Şarkı telifi: şikâyetle panelden kaldırma yok (YOL_HARITASI). Yayından atılanın Agora token'ı süresi dolana kadar geçerli (ekranı kapanıyor). PK (4. aşama) ayrı plan.

## 2026-11-23 (2) — Aramada / canlı yayında görüntünün kaybolması

**Amaç:** Telefonda görüntülü aramada ve canlı yayında görüntü sık sık gidiyor, ancak bir yere (mikrofon tuşu vb.) dokununca geri geliyordu.

**Sebep:** Telefon tarayıcıları çalan `<video>`/`<audio>` öğesini kendiliğinden duraklatır: mikrofon/kamera açılınca (iOS ses oturumunu değiştirir), uygulamadan çıkıp dönünce, ekran kilitlenince ya da "kullanıcı dokunmadı" diye. Bizde duraklayanı yeniden başlatan kod yoktu. Dokunuş tarayıcıya izin verdiği için görüntü ancak o zaman dönüyordu. Ayrıca `AgoraRTC.onAutoplayFailed` tek bir yere yazılabiliyordu: oda, arama ve yayın sırayla üstüne yazıyordu (arama/yayın açılınca odanın "dokununca sesi aç" dinleyicisi siliniyordu); aramada hiç yoktu.

**Ne yapıldı:**
- `frontend/js/voice/playback.js` (yeni): `watchMedia(kutu)` kutudaki (Agora'nın kendi eklediği dahil) bütün video/ses öğelerini izler, durunca hemen yeniden başlatır; tarayıcı izin vermezse ilk dokunuşta (nereye olursa) başlatır; uygulamaya dönülünce (`visibilitychange`) duranları başlatır. 5 sn'de 3'ten fazla durursa döngüye girmez, dokunuşu bekler. `onAutoplayBlocked` Agora'nın autoplay haberini ortak kayda bağlar (kimse kimseyi silmez).
- `call-media.js`: Agora'da mikrofon/kamera artık kanala girmeden önce açılıyor (karşı görüntü gelmeden; iOS duraklatacak bir şey bulmasın). Uzak/yerel görüntü `watchMedia` altında; aramada sesin autoplay'i de dokununca açılıyor. Mesh'teki tek seferlik dokunuş dinleyicisi ortak `runOnNextTap`'e geçti.
- `live-video.js` (Agora + mesh) ve oda `agora.js`: `watchMedia` + ortak autoplay kaydı.

**Doğrulama:** `node --test "frontend/tests/*.test.js"` 38/38 (yeni `playback.test.js` 7 test: durunca başlatma, kalkan/biten öğeyi başlatmama, dokunuşu bekleme, döngü sınırı, geri dönünce başlatma, tek dokunuşta çoklu iş, autoplay dinleyicilerinin birbirini silmemesi). Telefonda denenmedi.

**Açık kalanlar:** Telefonda (iOS + Android) görüntülü arama ve canlı yayın denemesi. Sorun sürerse Agora'nın kendi `video-state-changed` olayına bakılacak.

## 2026-11-23 — Canlı yayın ve aramalar arka planda (kare mini pencere)

**Amaç:** Odadaki gibi canlı yayından ve sesli/görüntülü aramadan da küçültüp uygulamada gezebilmek (WhatsApp gibi). Sağ alttaki yuvarlak oda düğmesi kare olsun, hepsinde aynı.

**Ne yapıldı:**
- `frontend/js/session-rules.js` (yeni): arka planda açık kalabilen oturumun (oda / canlı yayın) kuralları — ne zaman kapanır (`shouldCloseSession`), kısayolda ne görünür (`sessionTile`). DOM'suz, testli.
- `app.js`: `activeRoom` → `activeSession` (oda ya da yayın; aynı anda tek). Yayın da odadaki gibi "park" edilir; başka oda/yayına girince ya da çıkış yapınca kapanır. `#room-bubble` → `#session-tile` (kare, altta ODA / kırmızı CANLI etiketi, köşede ×).
- `live.js`: üstte küçült tuşu (⌄), `liveSession` (odadaki `roomSession` gibi); çık / atılma / yayın kapandı artık `liveSession.exit()` ile gerçekten kapatır.
- `call.js`: aramada sol üstte küçült tuşu (gelen arama çalarken yok). Küçülünce katman sağ altta kare pencere olur: görüntülüde karşı tarafın görüntüsü, seslide fotoğraf + süre, köşede kırmızı kapat; dokununca büyür. Arkada oda/yayın kısayolu varsa onun üstüne dizilir (CSS `:has`).

**Doğrulama:** `node --test "frontend/tests/*.test.js"` 31/31 (yeni `session-rules.test.js` 7 test); `node --check` app/call/live. Tarayıcıda elle denenmedi.

**Açık kalanlar:** Tarayıcı/telefon denemesi. Yayın küçükken mini pencerede görüntü yok (yayıncı fotoğrafı gösteriliyor; görüntüyü taşımak oynatmayı durdurabileceği için yapılmadı). Arama + oda aynı anda açıkken iki ses birbirine karışır (önceden de böyleydi).

## 2026-11-10 (6) — Tam ekran kameralı canlı yayın

**Amaç:** Kullanıcı (5) kaydındaki "sesli odanın üstünde kamera" düzenini istemedi: yayın tek kişinin yüzünü gösterdiği tam ekran olmalı (Bigo/TikTok canlısı). Ayrıca Agora'nın ücretsiz 10.000 dakikası bununla kullanılabilir mi sorusu.

**Ne yapıldı:**
- Agora ücretsiz dakikası (resmî belgede doğrulandı): hesap başına ayda 10.000 dakika, ses ve görüntü aynı havuzdan düşer, her katılımcının her dakikası sayılır. Eski tasarımda izleyici iki kanala (ses + görüntü) girdiği için dakikası çift sayılırdı; yeni tasarımda tek kanal.
- Backend: `Room.kind` (`voice` | `live`). `live_service`: `open_my_stream` (yayıncı başına tek yayın odası, koltuksuz), `start` (yalnızca `live` odada, sahibi, onaylı yayıncı, yayın ekranında), takipçilere `live_started` bildirimi (30 dk bekleme, en fazla 1000 kişi), `join_info` (yayıncı ses + görüntü gönderir). Uç: `POST /rooms/live`. Kameralı yayın odaları yalnızca yayındayken Canlı sekmesinde görünür; diğer listeler ve "Odalarım" yalnızca sesli odalar.
- Frontend: `screens/live.js` (tam ekran görüntü, üstte yayıncı + takip + izleyici sayısı, altta saydam sohbet, hediye; yayıncıda önizleme → başlık → "Yayını başlat", mikrofon, kamera çevirme, "Bitir" + özet). `voice/live-video.js` artık ses + görüntü taşıyor, önizleme ve kamera çevirme var. Canlı sekmesinde "Canlı yayın aç" tuşu (yayıncı değilse başvuru paneli). Bildirimden yayına gidiş. Sesli odadaki kamera katmanı (`room-camera.js`) silindi; `live` odasına `#/room/` ile gelen `#/live/`'a yönlenir.

**Doğrulama:** 147 backend testi (%95), `test_live.py` yeni akışa göre yeniden yazıldı (hediye ve takipçi bildirimi dahil), 24 frontend testi, ruff, `alembic check` temiz. Başsız Chrome (mesh, sahte kamera): Canlı → Yayın aç → önizleme → başlık → yayına çık; ikinci hesapta görüntü + ses izi geldi; izleyici mesajı ve hediyesi yayıncıda göründü; Canlı'da yayın kartı; panelden kapatınca izleyicide "kapatıldı". Konsol hatası yok.

**Açık kalanlar:**
- Agora ile iki gerçek telefonda denenmedi (kod hazır; canlıda VOICE_PROVIDER=agora).
- Otomatik görüntü denetimi ve yayıncı kimlik doğrulaması yok (canlıya açmadan önce şart).
- Yayın sırasında yayıncıyla birlikte ikinci kişi (konuk/PK yayını) yok.
- Güzelleştirme filtresi yok (TopTop/Bigo'da var; ücretli SDK eklentisi ister).

## 2026-11-10 (5) — Coin bayileri, kameralı canlı yayın, yayıncı geliri oranları

**Amaç:** Yol haritasının 2, 5 ve 7. maddeleri. Kullanıcı kararı: bağımsız yayıncı %50 iyi; ajansa katılan yayıncı hem bağımsızdan fazla alsın hem ajans komisyon alsın.

**Ne yapıldı:**
- **Gelir (7):** `services/revenue_service.py` tek yer: `split_income` (hediye / şanslı hediye / arama), `record_agency_share`, `rates`. `.env`: `AGENCY_HOST_SHARE_PERCENT=60`, `CALL_AGENCY_HOST_SHARE_PERCENT=60`, `AGENCY_COMMISSION_MAX_PERCENT=15`, `PLATFORM_MIN_SHARE_PERCENT=20` (config doğrulayıcısı), `COIN_PRICE_PER_1000_KURUS=3000`. Ajans komisyonu artık hediye değerinin yüzdesi; her hediyede `agency_earnings` satırı (o anki oran ve üyelik kayda geçer), `settle_month` ve tahmini komisyon bu satırların toplamı. `GET /economy/rates`, `/wallet/income` → `share_percent`, `agency_name`. Örnek verideki ajans hediyelerine kazanç satırı eklendi.
- **Bayiler (2):** `models/dealer.py` (`CoinDealer` stok + günlük sayaç, `DealerStockOrder` toptan satış kaydı), `services/dealer_service.py`, `routers/dealers.py` (`/dealers`, `/dealers/me`, `/dealers/me/sales`), panel `/admin/dealers...` (yetki `dealers.manage`, finans + yönetici). `change_balance` artık `dealer_coin` para birimiyle bayi stoğunu da değiştiriyor (tek kapı kuralı korunuyor). Defter türleri: `dealer_stock`, `dealer_sale`, `dealer_topup`. Frontend: cüzdanda "Bayiden coin al" + "Bayi paneli" girişi, `screens/dealer.js`, panelde "Coin Bayileri" ve "Gelir Oranları" sayfaları.
- **Kameralı yayın (5):** `services/live_service.py` (bellekte, DEMO), `POST/DELETE /rooms/{id}/camera`, `GET /rooms/{id}/camera/join`, `DELETE /admin/rooms/{id}/camera`; `VoiceProvider.live_join_info` / `stop_live` (Agora token'ında yalnızca yayıncıya görüntü izni, ses izni yok), mesh sinyali `live:signal`, olay `room:camera_updated`, `RoomOut.camera_user_id`, Canlı sekmesinde kameralılar üstte. Frontend: `voice/live-video.js` (Agora / mesh), `screens/room-camera.js` (oda üstünde görüntü alanı, menüde "Kameralı yayın başlat").

**Doğrulama:** 147 backend testi (%90 üstü kapsam) (yeni: `test_dealers.py`, `test_live.py`, ajans/oran testleri güncellendi), 24 frontend testi, ruff, `alembic check` temiz. Başsız Chrome (CDP) ile: cüzdan bayi listesi + gelir payı, bayi panelinden 1.200 coin satışı, muti kamerayı açtı → mert odada görüntüyü aldı (mesh, sahte kamera), Canlı'da 🎥 rozeti, panel sayfaları, panelden kapatınca görüntü alanı kapandı. Konsol hatası yok. İlk denemede izleyici odaya katılmadan görüntü kanalına bağlanmaya çalışıp 403 alıyordu; bağlantı `chat:history` sonrasına alındı.

**Açık kalanlar:**
- Agora ile kameralı yayın gerçek hesapla denenmedi (görüntü ücreti sesten pahalı; maliyet hesabı lazım).
- Otomatik görüntü denetimi yok; canlıya açmadan önce şart. Yayıncı kimlik doğrulaması da.
- Ses ve görüntü ayrı kanalda: küçük dudak senkronu kayması olabilir.
- Bayi satışının geri alınması (iade) yok; panelden bakiye düzeltmesiyle yapılır. Bayi sözleşmesi metni yok.
- Oranlar `.env`'de; panelden değiştirilemiyor (bilerek: para ayarı kod incelemesiyle değişsin).

## 2026-11-10 (4) — Sohbette fotoğraf + Odalar'da geri tuşu

**Amaç:** Sohbetteki fotoğraf gönderme de profil/anı ile aynı olsun. Odalar → Ben → bir odaya girip geri basınca Keşfet'e düşülüyordu; nereden gelindiyse oraya dönülmeli.

**Ne yapıldı:**
- `photo-upload.js` → `choosePhoto(kind)` (izin paneli → galeri/kamera → küçült; Blob döner), `uploadPhoto` onu kullanır; yeni tür `chat`. `chat.js` `sendPhoto` bunu kullanır, gönderirken 📷 tuşu kilitlenir. Kullanılmayan `pickAndShrink` silindi.
- Neden Keşfet'e düşülüyordu: seçili sekme yalnızca bellekteydi, adres hep `#/rooms` kalıyordu; geri gelince ekran varsayılanla açılıyordu. `rooms.js` `syncUrl`: sekme/tür/ülke `history.replaceState` ile adrese yazılır (`#/rooms?tab=mine`). Geçmişe yeni kayıt eklemez, ekranı yeniden çizdirmez.
- Ana sayfadaki oyun kısayolu artık `?filter=game&jump=1`: listeye kaydırma yalnızca oradan gelince olur, geri dönünce olmaz.

- Kaydırma konumu (`app.js`): sayfa kaydırıldıkça konum o sayfanın geçmiş kaydına (`history.state.scroll`) yazılır (durunca, 150 ms sonra). Geri/ileri ile dönünce ekran çizildikten sonra o konuma inilir; liste parça parça yükleniyorsa 2 sn boyunca her karede yeniden denenir, kullanıcı kendisi kaydırırsa bırakılır. Bütün sayfalarda geçerli.

**Doğrulama:** `node --check` + 24 frontend testi geçti. Başsız Chrome (CDP betiği) ile: Odalar → Ben → kaydır → Yayın odam → geri = `#/rooms?tab=mine`, Ben seçili, konum aynı (93); Keşfet → en alta kaydır → odaya gir → geri = Keşfet, konum aynı (476). Konsol hatası yok. Fotoğraf akışı (galeri/kamera) telefonda elle denenmedi.

**Açık kalanlar:** yok (bu iş için).

## 2026-11-10 (3) — Fotoğraf yükleme (mock görsel yok) ve Mesajlar rozetleri

**Amaç:** Profil fotoğrafı, kapak ve anı paylaşımında hazır görsel listesi olmasın; şık bir "fotoğraf yükle" alanı, önce erişim izni sorsun. Mesajlar'daki "Etkinlik 1" rozeti bakıp çıkınca da 1 kalıyordu.

**Ne yapıldı:**
- `frontend/js/photo-upload.js` (yeni): ortak yükleme alanı (degrade çerçeve, altın kamera rozeti, yüklenirken dönen gösterge). İlk dokunuşta "Fotoğraflarına erişim" paneli (neden istendiği yazar; telefonda Galeri / Kamera seçimi, kamera `capture` ile). İzin bir kez verilince bilgisayarda doğrudan dosya penceresi açılır.
- Profili Düzenle: kapak üstte, avatar kapağın altına taşan yuvarlak (profil sayfasındaki gibi). Anı paylaşma: büyük fotoğraf alanı + kaldır tuşu. Oda Ayarları kapağı da aynı bileşene geçti (hazır liste ucu kalktığı için).
- `ui.js` `openSheet` → `onClose` seçeneği; `image-picker.js` → kamera seçeneği, tür/boyut (25 MB) kontrolü. Eski `.picker-*`, `.image-picker*` stilleri silindi.
- Backend: `GET /users/me/media-options`, `GET /moments/image-options` ve `app/demo/content.py` silindi. Avatar/kapak/anı/oda kapağı yalnızca kişinin kendi yüklediği fotoğraf (ya da zaten kayıtlı adres) olabilir.
- Rozetler: `InboxSeen` tablosu (kişi × bölüm → `seen_at`), `inbox_service`, `GET /users/me/inbox-badges`, `POST /users/me/inbox-badges/{requests|events|visitors}/seen`. Etkinlik/İstekler/Ziyaretçiler ekranı açılınca bölüm "görüldü" olur. Eskiden ziyaretçi ve istek rozetleri de toplamı gösteriyordu, onlar da düzeldi.

**Doğrulama:** 143 backend testi (%95 kapsam; yeni rozet testi, eski hazır görselin reddedildiği testler), 24 frontend testi, ruff, `alembic check` temiz. Yerel sunucu yeniden başlatıldı; curl ile: etkinlik rozeti 1 → ekrana bakınca 0.

**Açık kalanlar:** Tarayıcıda (özellikle telefonda galeri/kamera) elle denenmedi. Misafir hesap fotoğraf yükleyemez (eski kural), dokununca sunucunun hata mesajı çıkar. Mobil uygulamada izin paneli gerçek iOS/Android iznine bağlanacak. Sohbetteki fotoğraf gönderme eski seçiciyi kullanıyor.

## 2026-11-10 (2) — Geri tuşu, Ben düzeni, fotoğraf yükleme, yayıncılık, ajans komisyonu

**Amaç:** `YOL_HARITASI.md` 1, 3 ve 4. maddeler (kullanıcı isteği; 2. madde coin bayileri sonra). Kararlar: yayıncılık başvuru + panel onayı; ajans komisyonu bizim payımızdan (yayıncının kazancı düşmez); fotoğraf profil/kapak, anı, sohbet, oda kapağı; Ajans kutusu = müşteri hizmetleriyle iletişim.

**Ne yapıldı:**
- Geri tuşu: ekranlardaki sabit `href="#/home"` sebepti. `app.js` geçmişe derinlik numarası yazar; `data-back` tuşu önceki sayfa varsa `history.back()`, yoksa kendi adresine gider. 14 ekranın geri tuşu bağlandı.
- Ben: Yayın odam + Ajans kutuları Keşfet'ten Ben'in başına; altında yayıncılık kutusu (`screens/host-sheets.js`). Ajansı olmayana tanıtım + "Müşteri hizmetlerine yaz" → `GET /app-info` `support_user_id` (`.env` `SUPPORT_USERNAME`, boşsa `ADMIN_USERNAME`) ile sohbet açılır, kutuya hazır mesaj (`#/chat/:id?draft=`).
- Fotoğraf: `models/media.py` `MediaUpload` (kim, ne için yükledi), `services/media_service.py` (tür + sihirli bayt kontrolü, 5 MB, saatte 60, misafir yükleyemez), `POST /media?kind=`, herkese açık `GET /media/images/{ad}` (sohbet fotoğrafı bu yoldan verilmez, `nosniff`), sohbette `POST /conversations/{id}/image` (`Message.kind = image`, yalnızca iki üye). Profil, anı ve oda kapağı "hazır liste ya da kişinin kendi yüklediği, o iş için yüklediği görsel" kuralına geçti. Frontend `js/image-picker.js` fotoğrafı küçültür ve konum bilgisini (EXIF) siler; geliştirmede 5500/8000 farkı için `app.js`'te resim adresi yedeği.
- Yayıncılık: `models/host.py` `HostApplication`, kullanıcıda `is_host`/`host_since`, `services/host_service.py` (18+ sunucuda, misafir yok, tek bekleyen başvuru, ret sonrası 7 gün), `GET /hosts/me`, `POST /hosts/apply`, panel `GET /admin/host-applications`, `POST /admin/host-applications/{id}/review`, `POST /admin/hosts/{id}/revoke` (ajanstan da çıkarır). Yetki `hosts.review` (admin, moderatör). Profilde "🎙️ Yayıncı" rozeti. Ajansa davet, başvuru ve kabul yalnızca yayıncılara.
- Ajans komisyonu: `AgencySettlement` (ajans + ay tekil), `agency_service.settle_month` (bitmiş ay, tek transaction, idempotency, `agency_commission` defter kaydı, bildirim, personel kaydı), panel "Ajans Komisyonu" sayfası (yetki `agencies.settle`: admin + finans, şifre tazeliği ister). Ajans sahibi panelinde ödenen aylar görünür.
- Panel: "Yayıncı Başvuruları" ve "Ajans Komisyonu" sayfaları.
- `YOL_HARITASI.md`: 9 aşama, ajansta kim ne yapar / artı-eksi, şans oyunları için hukuki risk notu, soğuk başlangıç önerileri.

**Güvenlik incelemesi:** Yeni kapılar tek tek gözden geçirildi. İki açık bulunup kapatıldı:
(1) Ajans sahibi, ay kapanmadan önce çok kazanmış bir yayıncıyı alıp onun ajans öncesi kazancından komisyon alabiliyordu → artık yalnızca katıldıktan sonraki kazanç sayılıyor.
(2) Hesap silinince fotoğraflar diskte kalıyordu → profil/anı/oda fotoğrafları siliniyor (sohbet fotoğrafları karşı tarafın sohbetinde kalır).
Kalan riskler "Açık kalanlar"da.

**Doğrulama:** ruff temiz; 142 backend testi, kapsam %95. Yeni `tests/test_hosts_media.py`: başvuru kuralları, ret/onay, yetki, ajans yayıncı şartı, yayıncılığı geri alma, ay sonu ödemesi bir kez, fotoğraf tür/sahiplik/gizlilik, hesap silinince fotoğraf. Eski ajans testleri yayıncı şartına göre güncellendi. 24 frontend testi + bütün JS dosyalarının sözdizimi. Tarayıcı denemesi yapılmadı (token tasarrufu).

**Açık kalanlar:**
- Yaş beyana dayanıyor (kimlik doğrulama yok).
- Fotoğraflarda otomatik içerik denetimi yok.
- Müşteri hizmetleri şu an yönetici hesabıyla; canlıda ayrı destek hesabı (`SUPPORT_USERNAME`) açılmalı.
- Ajans seviye bonusları hâlâ yalnızca gösteriliyor.
- Komisyonun katılma tarihi kuralının ayrı testi yok (geçmiş ay verisi API'den kurulamıyor).
- Panelde ret sebebi tarayıcı penceresiyle soruluyor.

**Sonradan (aynı gün):** Kullanıcı yerelde denedi, girişte 500 hatası aldı. Sebep: `app.db` eski şemadaydı (`users.is_host` yoktu; geliştirmede `create_all` yeni tabloları açar ama var olan tabloya sütun eklemez). Veri silinmeden `is_host` ve `host_since` sütunları elle eklendi; ajans üyeleri ve örnek yayıncılar işaretlendi (yedek scratchpad'de `app.db.bak`). İkinci bildirim: odadaki "çık" ve "küçült" tuşları hâlâ `#/home`'a gidiyordu. Ortak `goBack` (`ui.js`) eklendi; geri tuşu, odadan çıkma ve küçültme önceki sayfaya döner (geçmiş yoksa `#/rooms`). Tarayıcıda denenmedi; kullanıcıya Ctrl+Shift+R ile önbelleği temizlemesi söylendi.

## 2026-11-10 — Odalar: Ben / Keşfet / Canlı; sohbet: saat, sesli mesaj, hediye, ücretli arama

**Amaç:** Kullanıcının TopTop ekran görüntülerine göre: Odalar'da Ben (odam, son girdiklerim, takip ettiklerim), Keşfet'e ülke seçimi, yeni Canlı sekmesi (ikili ızgara); sohbette gönder tuşu kutunun yanında, mesaj saatleri, sesli mesaj, hediye, üstte sesli + görüntülü arama (arayan dakika başı öder). Kararlar (kullanıcı onayı): Canlı şimdilik mikrofonunda biri olan sesli odalar (kameralı yayın sonraki iş); arayan öder, aranan elmas payı alır; ülke kayıtta tarayıcıdan tahmin + profilden değişir.

**Ne yapıldı (backend):** `User.country` (ISO kodu), `RoomVisit` (odaya girişte `room_socket` yazar), `GET /rooms?country=&category=live`, `GET /rooms/recent`, `GET /rooms/countries`. `Message.kind` (text/voice/gift/call) + medya/hediye/arama alanları; `message_service._store_message` tek yol. Sesli mesaj: `POST /conversations/{id}/voice` (gövde ses dosyasının kendisi — `python-multipart` bağımlılığı eklemeden; tür/boyut 1 MB/süre 60 sn sunucuda), dosya `services/media_storage.py` (yerel disk, sözleşmeli; S3/R2'ye geçilebilir), yalnızca sohbetin iki üyesine `GET .../messages/{id}/media`. Sohbette hediye: `POST /conversations/{id}/gift` → mevcut `gift_service.send_gift` (oda yok) + hediye mesajı, idempotency tekrarında ikinci mesaj yok. Arama: `models/call.py`, `services/call_service.py`, `routers/calls.py` — çalma (30 sn sonra cevapsız), açınca ilk dakika peşin, her dakika başında `call_charge`/`call_income` (tek transaction, kilit sırası, dakika başına idempotency anahtarı), coin bitince ya da taraflardan biri uygulamadan çıkınca kapanır, bitince sohbete arama izi, `audit`. Ses sağlayıcısına `call_join_info` (Agora: `call-<id>` kanalı + video izni; mesh: sinyal `/ws/me` `call:signal`; LiveKit). Fiyatlar `.env`: `CALL_VOICE_PRICE_PER_MINUTE=30`, `CALL_VIDEO_PRICE_PER_MINUTE=60`, `CALL_RECEIVER_SHARE_PERCENT=50`. Docker: `MEDIA_DIR=/data/media` + `media_data` volume. DEMO kısayolu: arama zamanlayıcıları bellekte, açılışta yarım kalan aramalar kapatılır.

**Ne yapıldı (frontend):** `rooms.js` üç sekme; `countries.js` (bayrak, Türkçe ad, tahmin); `screens/chat.js` yeni sohbet ekranı (`.chat-composer` — eski `.composer` sınıfı Anılar'la çakışıp gönder tuşunu alta itiyordu); `chat-format.js` saat/tarih çizgisi; `gift-sheet.js` ortak hediye paneli (oda da bunu kullanıyor); `call.js` tam ekran arama katmanı (gelen arama her ekranda çıkar, `inbox.js` yükler); `voice/call-media.js` (Agora ve mesh, ses + kamera).

**Doğrulama:** ruff temiz; 136 backend testi, kapsam %95 (yeni: `tests/test_rooms_messages_calls.py` — ülke, canlı, son odalar, sesli mesaj yetkisi/sınırları, hediye idempotency, arama kabul/ret/cevapsız/meşgul/sinyal/coin bitince kapanma); 24 frontend testi (`chat-format.test.js` yeni). Başsız Chrome (sahte mikrofon/kamera, mesh) ile iki hesap: Keşfet + Almanya filtresi, Canlı ızgara, Ben, yazı + saat, sesli mesaj kaydet/çal, hediye, karşı taraf görüyor, sesli arama (30 coin düştü), görüntülü arama (karşı görüntü geldi), arama izi — hepsi geçti, konsol hatası yok.

**Açık kalanlar:** Windows'taki tarayıcılar bayrak emojisi çizmez ("TR" yazar); yanına ülke adı yazıldı, istenirse bayrak görseli eklenir. Agora'da birebir arama gerçek hesapla denenmedi (mesh denendi). Uygulama kapalıyken gelen arama bildirimi yok (push, mobil işi). Çeviri yok. Kameralı canlı yayın yok.

## 2026-11-05 — Canlıya alındı (commit `3835106`)

**Amaç:** Arayüz yenileme, Anılar ve bakım turunu canlıya almak; canlı veriler değişmesin, md dosyaları GitHub'a gitmesin (kullanıcı isteği).

**Ne yapıldı:** Gönderilmemiş `2ee9821` commit'i md'siz yeniden kuruldu; tek commit `3835106` push edildi (CLAUDE.md, GECMIS.md, KOD_OKUMA.md silinmesi, learning/app-dersleri yerelde kaldı). Yayından önce bulunan risk: `seed_social` vitrin modunda canlı veritabanına örnek anı, ziyaretçi ve "muti" hesabına oda + elmas ekleyecekti; artık yalnızca `DEMO_MODE`'da çalışıyor (`app/main.py`). Sunucuda önce `deploy/backups/pre-deploy-20261104-2131.sql.gz` yedeği alındı, sonra `git pull` + `docker compose up -d --build`; migration'lar (moments, moment_likes, profile_visits, moment_comments) yalnızca yeni tablo ekledi.

**Doğrulama:** ruff temiz, 127 backend + 21 frontend testi geçti. Canlıda yayından önce ve sonra kullanıcı 35, işlem 2003 (aynı), anılar 0. `https://mutishow.tech` 200, `/api/v1/moments` 401 (uç var, giriş istiyor). CI sonucu buradan okunamadı (`gh` yok).

**Açık kalanlar:** Canlıda Anılar boş (örnek eklenmedi). CI sonucu GitHub'dan bakılmalı. Sunucuda zamanlar UTC.

## 2026-11-04 — Bakım turu: ölü kod temizliği ve sorgu hızlandırma (davranış aynı)

**Amaç:** Projeyi kullanılmayan koddan arındırmak ve sık çalışan yolları hızlandırmak; hiçbir işlevin çıktısı değişmeyecek.

**Nasıl bulundu:** `ponytail-audit` skill'i yalnızca `SKILL.md` olarak `.claude/skills/` altına kopyalandı (içinde kod yok). Üç paralel tarama: backend ölü kod (AST + grep, 1021 tanım), frontend ölü kod (export/CSS/asset/event eşlemesi), backend performans (N+1, tekrar sorgu, O(n²)). Hazır paketler `senior-frontend` (boş iskelet) ve `ui-ux-pro-max` (Muti'ye uymayan öneri) incelendi, kurulmadı.

**Hızlandırmalar (hepsi çıktı ve sıra bakımından birebir aynı):**
- `room_service.present_seats`: koltuk yayını artık tam oda özetini (oda sırası, dinleyici sayısı, yönetici listesi, takip) hesaplamıyor; her koltuk değişiminde 1 sorgu + bütün odaları sıralama tasarrufu. `publish_seats` ve `seats_payload` bunu kullanır.
- `state.room_ranks`: tek oda sorulunca bütün odaları sıralamak yerine O(n) sayım (eşitlikte sözlük sırası korunur, `sorted` kararlılığıyla aynı).
- `RoomHub`: oda → kullanıcı → bağlantı dizini (`_by_user`); tek kişiye gönderim ve bağlantı kapatma odadaki herkesi taramıyor. `room_socket._relay_voice_signal` koltuk listesini kopyalamak yerine `seat_index_of` soruyor (sinyal başına, 300/10 sn'ye kadar).
- `leaderboard_service.user_entries`: kişinin kendi sırası için bütün göndericileri çekmek yerine ilk 30 + iki küçük sorgu (`_viewer_rank`: kendi puanı, önündeki kişi sayısı; eşitlik kuralı `score desc, user_id` ile aynı). Etkinlik detayı da bundan yararlanır.
- `admin_service.search_users`: kullanıcı başına 3 sorgu yerine toplu (şikâyet sayıları tek GROUP BY, `present_users` tek seferde).
- `agency_service._present_many`: ajans başına 4 sorgu yerine toplu; sahibi silinmiş/banlıysa aynı `NotFoundError`.
- Tek sorguya indirilen toplamlar (CASE ile): `message_service.total_unread` (rozet ucu), `wallet_service.income_summary` (bugün/hafta/toplam), `family_service._gift_totals` (hafta + toplam), `room_service.list_my_rooms` (toplam + bu ay).

**Silinenler:** `STAFF_ROLES`, `PkTeam`, `ChestClaim` şeması; frontend'in hiç çağırmadığı `GET /banners` (ve `demo/content.py` `BANNERS`) ile `GET /leaderboards/gifters` (ve `gift_service.list_top_gifters`, `TopGifter`; yerini `/leaderboards?kind=rich` almıştı); `assets/covers/banner1-3.jpg`; frontend'de `DEFAULT_COVER_URL`, `COLUMNS`, yazılıp hiç okunmayan `channel.room`, kullanılmayan CSS kuralları (`.tab-panel`, `.reward*`, `.rank-N .rank-no`, admin `--purple/--pink/--blue`), gereksiz `export` anahtarları; üç ekrandaki aynı `daysLeft` tek yardımcıya (`ui.js`) taşındı. `KOD_OKUMA.md` kaldırıldı. `CLAUDE.md` router satırı güncellendi.

**Yan bulgu (hata düzeltme):** Son commit (`2ee9821`) mock katmanını silerken `api.js` içindeki `class ApiError` tanımını da silmiş, kullanımları kalmıştı. Başarısız her istekte `ReferenceError` fırlıyordu; giriş yapılmamış tarayıcıda uygulama "Sayfa yüklenemedi" diyordu. Sınıf aynen geri kondu.

**Doğrulama:** ruff temiz; backend 127 test, frontend 21 test geçti; `node --check` temiz. Eski hesapları (çok sorgulu) yeni servis çıktılarıyla aynı yerel veritabanında karşılaştıran denklik betiği: sıralama (her kullanıcı × 2 ölçüt × 3 dönem), okunmamış toplam, gelir özeti, aile toplamları, yayın odam sayıları, yönetici araması, ajans listesi, oda sırası (eşitlikler dahil) → 184 kontrol birebir aynı. Tarayıcıda (yeni kodla çalışan sunucu) gezilen ekranlar: Muti, Odalar, oda içi + koltuğa oturma (`room:seats_updated` yolu), Sıralama, Yayın odam, Aileler, Mesajlar, Cüzdan, Mağaza, VIP, Profil, Ajans, Anılar; konsol hatası yok. Yerel veritabanı 28 Ekim'de üretildiği için bu ay/hafta sıralamaları veri gereği boş (hata değil).

**Açık kalanlar:** Commit kullanıcıda. `.claude/worktrees/voice-mic-logs` + `worktree-voice-mic-logs` dalı: tek farkı ana dalda zaten uygulanan ses planı notu; silme geri alınamaz sayıldığı için kullanıcıya bırakıldı. Yapılmayan (çıktıyı değiştirebilecek) öneriler: hediye gönderiminde tekrar eden engel kontrolü/kullanıcı sunumu (~25 sorgu), toplu duyuruda tek commit, hesap silmede takip kenarlarının toplu silinmesi, admin finansın SQL'de toplanması; eksik indeksler (`reports(target_type,target_id)`, `transactions(user_id,type,created_at)`, `transactions(room_id,type)`) migration ister. `.claude/` klasörü hâlâ git dışında.

## 2026-11-05 — Muti, Anılar, Mesajlar ve Odalar ekranları TopTop ekran görüntülerine göre

**Amaç:** Kullanıcı dört TopTop ekran görüntüsü verdi: oyunlar üçlü sıra halinde aşağı doğru ve ekrana sığsın; Anılar, Muti, Mesajlar ve Odalar o ekranların havasını versin; Odalar'da "Önerilen"de Popüler dursun, aramanın yanında günlük giriş ve sıralama olsun. Commit istenmedi.

**Ne yapıldı (frontend):**
- **Muti (home.js):** üst çubuk avatarım · bakiye (+) · mağaza, sağda görevler ve arama. Günlük giriş şeridi (alınmadıysa "Al", alınınca görevlere bağlantı; `getCheckin`/`claimCheckin`). "Klasik oyunlar" + "Özel oda +" (oda açma paneli). Oyunlar üç sütunlu büyük renkli kart (`game-card`, adı kartın içinde, "Yeni"/"Yakında" etiketi); 8 oyun + "Diğer oyunlar" kartı (alttan açılan panelde 16'sı). Altında Sana Özel vitrin kartları. "Muti" yazısı kalktı (referansta yok; avatar var).
- **Odalar (rooms.js):** başlıkta Benim / Keşfet sekmeleri (`head-tabs`), sağda takvim (günlük giriş, alınmadıysa kırmızı nokta) · taç (sıralama) · arama. Keşfet: süren etkinlikler şeridi → Yayın odam (turuncu) + Ajans (mor) kutuları → filtre çipleri (Önerilen, Oyun, PK, Sohbet, Müzik, Yeni İnsanlar) → Önerilen'de Popüler mozaiği → oda satırları (kare kapak, ad, duyuru, yayıncı + seviye + tür; sağda PK rozeti ve kişi sayısı). Benim: odalarım (takipçi, elmas) + takip ettiğim odalar (`listFollowedRooms` yeniden kullanıldı).
- **Anılar (moments.js):** sekmeler başlıkta Benim (takip ettiklerim) / Önerilen, sağda zil (bildirim noktası burada). Kart: avatar solda; ad + doğrulama + VIP, altında yaş / seviye / aile çipleri; takip etmediğim kişide "+" takip düğmesi (dokununca o kişinin bütün kartlarından kalkar); yazı, küçük yuvarlatılmış görsel (%62 genişlik), "N gün önce"; beğeni ve yorum sayıları simgenin yanında; sağda "Sohbet" (özel mesaj açar). Kişi şeridi ve paylaşma çubuğu kalktı; sağ altta yüzen + (`fab`).
- **Mesajlar (messages.js):** sağ üstte kişi bul; dört yuvarlak renkli kısayol: Arkadaşlık isteği, Etkinlik (süren etkinlik sayısı), Bildirim, Ziyaretçi; satırda ad yanında VIP ve seviye rozeti.
- `ui.js`'e takvim simgesi eklendi. CSS: eski oyun şeridi, iki sütunlu oda kartları, kişi şeridi, eski anı kartı ve Odalar kutuları silindi; yeni blok dosyanın sonunda ("2026-11-05: referans ekranlara göre düzen"). Ölü sınıf taraması: yalnızca dinamik `duel-p1/2` kaldı.

**Doğrulama:** `node --check` bütün modüller; headless Chromium (CDP, `muti`): /home, /rooms, /rooms?tab=mine, /moments, /messages çekildi, konsol hatası yok; görüntüler referanslardaki düzenle örtüşüyor.

**Açık kalanlar:** kullanıcı bakacak, beğenirse commit → push → canlı. Oyun görselleri hâlâ emoji + renk. Odalar'daki etkinlik şeridi yalnızca süren/yaklaşan etkinlik varsa görünür. `frontend-design` skill'i projenin `.claude/skills/` klasöründe ve aktif.

## 2026-11-04 (gece) — Odalar sekmesi ortaya geri geldi; mock katmanı ve ölü CSS silindi

**Amaç:** Kullanıcı düzeltti: Odalar ayrı bir sekme olacak ve ortada duracak; Muti'de yalnızca havuz odaları + oyunlar; "kullanılmayan bütün CSS'i ve bütün mock veriyi sil, proje sadeleşsin".

**Ne yapıldı:**
- Alt çubuk yine 5 sekme, ortada büyük **Odalar** düğmesi (`tab-center`). `#/explore`, `#/my-rooms`, `#/agency`, `#/tasks`, `#/leaderboard`, `#/families`, `#/events` Odalar sekmesine bağlı.
- **Muti (home.js):** yalnızca başlık + bakiye, Sana Özel (en kalabalık 8 oda, geniş vitrin kartı, "Tüm odalar" bağlantısı) ve Oyunlar. Oyuna dokununca `#/rooms?filter=game`.
- **Odalar (rooms.js, yeniden):** Yayın odam kartı + Ajans kartı → Popüler (kısayollar + ilk 3 oda) → Diğer odalar (filtre çipleri + iki sütunlu kart listesi; "Hepsi"de Popüler'dekiler tekrar etmez). Kart yardımcıları (`seatedAvatars`, `statusPill`, `listenerCount`) buradan dışa açılır, home.js kullanır.
- **Mock katmanı silindi:** `js/mock-data.js`, `api.js` içindeki `mockApi` ve localStorage mock durumu (~930 satır; dosya 1245 → 311 satır), `realtime.js` içindeki `MockRoomChannel` ve `simulateServerEvent` (219 → 127 satır), `config.js` `USE_MOCK` ve `mockState`, mesajlardaki sahte otomatik cevap, `voice/index.js` mock dalı, `room.js` `room:speaking` (yalnızca mock) dinleyicisi. `api` artık doğrudan `export const api = {...}`.
- Kullanılmayan parçalar silindi: `following.js` (#/following, hiçbir yerden bağlantısı yoktu), geçici `_shot.html`, `api.listBanners` ve `api.listTopGifters` (hiçbir ekran çağırmıyordu; backend uçları duruyor).
- **Ölü CSS:** app.css'teki sınıf adları JS/HTML'de tarandı (betik: scratchpad `deadcss.py`); 33 sınıfa ait 61 kural silindi (eski profil kapağı/istatistik/sekmeler, `quick-tiles`, `post-images`, `admin-*` — panel kendi `admin.css`'ini kullanıyor —, `composer-bar`, `following-list` vb.). Dinamik üretilenler (`art-*`, `rank-*`, `tone-*`, `roulette-*`, `duel-p*`, `c4-*`, `podium-*`) korundu. `app.css` 1677 → 1523 satır.

**Doğrulama:** `node --check` bütün modüller, `node --test frontend/tests` 21/21 geçti. Headless Chromium (CDP, `muti` hesabı): /home, /rooms, /room/104211, /messages çekildi; konsol hatası yok; oda ekranı mock kanal olmadan sohbet/koltuk/duyuru ile açılıyor.

**Açık kalanlar:** kullanıcı bakacak → commit → push → canlı. Backend'de artık frontend'in kullanmadığı iki uç var: `GET /banners` ve `GET /leaderboards/gifters` (ve `content.py` banner içeriği); istenirse backend temizliğinde kaldırılır. Oyun kutuları hâlâ emoji + renk.

## 2026-11-04 (akşam) — Kullanıcının maddeli isteğine göre arayüz: dört sekme, tek uzun ana sayfa

**Amaç:** Kullanıcı "proje çorba oldu" deyip ekran ekran ne istediğini yazdı; o sıraya birebir uyuldu, kendi kafamıza göre ekleme yapılmadı.

**Ne yapıldı (yalnızca frontend, backend değişmedi):**
- Alt çubuk 4 sekme: Muti · Anılar · Mesajlar · Profil. Ortadaki "Odalar" düğmesi ve `rooms.js` kaldırıldı; eski `#/rooms` adresi ana sayfaya yönlenir (`app.js`).
- **Muti (home.js)** tek uzun sayfa, istenen sırayla: Muti yazısı + bakiye (+) → **Sana Özel** (en kalabalık 6 oda, geniş vitrin kartı; yeni kullanıcı ilk bunu görür) → **Oyunlar** (16 oyun, iki sıra yana kayar; Rulet/Dört Bağla/Taş Kağıt Makas odada oynanır, kalanı yalnızca görsel "Yakında") → **Odalar** (Yayın odam kartı: oda sayısı, toplam takipçi, hediyeden kazanılan elmas, "Yönet"/"Oda aç"; altında Ajans kartı) → **Popüler** (Etkinlikler/Sıralama/Aileler/Görevler kısayolları + ilk 3 oda mozaiği) → **Diğer odalar** (filtre çipleri + iki sütunlu kapaklı kart listesi, aşağı indikçe uzar; "Hepsi"de Sana Özel'dekiler tekrar listelenmez).
- **Yayın odam (my-rooms.js)** olduğu gibi kaldı (oda aç, toplam kazanç, "Para kazanabilir miyim?", oda başına takipçi/hediye/elmas, destekçiler, ajans); geri tuşu ana sayfaya.
- **Ajans:** diğer platformlar (Bigo, Yalla, Plamfy ajans sayfaları) tarandı; ortak kalıp zaten bizdeki model (davet/başvuru → aylık elmas hedefi → seviye bonusu, ajansa komisyon). Ajanssız kullanıcıya üç adımlık "Nasıl çalışır?" bölümü eklendi. Yaygın olup bizde olmayan tek şey: geçerli yayın günü/saati şartı (ileride).
- **Anılar:** sekmeler "Keşfet" / "Takip Ettiklerim"; kişi şeridi (hikâye halkası) iki sekmede de üstte; paylaşma çubuğu kalktı, sağ üstteki + paylaşır. `mountMomentFeed` artık `{ stop, compose }` döner.
- **Mesajlar:** üstte istekler/bildirimler/ziyaretçiler zaten vardı; her sohbet satırına üç nokta eklendi (Profili gör, Engelle, Şikâyet et); sohbet ekranındaki menüyle aynı fonksiyon (`openPeerMenu`).
- **Profil:** sekmeler kendi profilde "Paylaştıklarım / Hakkımda", başkasında "Paylaşımlar / Hakkında"; tıklanmayan "Arkadaş" sayacı kaldırıldı (kalan üç sayaç tıklanır). VIP merkezi / Cüzdan / Mağaza / Görevler kısayolları duruyor.
- CSS temizliği: eski ana sayfa (banner, hızlı kategoriler, yayıncı şeridi, eski oyun kartı), ortadaki sekme düğmesi, satır tipi oda listesi ve tekrarlayan kurallar silindi; yeni `showcase-*`, `game-strip` (2 sıra), `broadcast-card`, `room-grid/room-card`, `how-steps`, `conversation-more` eklendi. `app.css` 1677 → ~1560 satır.

**Doğrulama:** `node --check` tüm ekranlar, `node --test frontend/tests` geçti. Chrome eklentisi yine bağlı değildi; bunun yerine headless Chromium CDP ile (`muti` hesabı, 430 px) /home, /moments, /messages, /profile, /my-rooms, /agency ekranları çekildi: konsol hatası yok, bütün bölümler istenen sırada görünüyor. Backend testleri çalıştırılmadı (backend dokunulmadı).

**Açık kalanlar:** kullanıcı tarayıcıda bakacak; beğenirse commit → push → canlı (bekleyen `moments` migration'ları açılışta çalışır). Oyun kutuları hâlâ emoji + renk; gerçek oyun görselleri gelince `art-*` sınıfları değişecek. Vitrin odaları şimdilik "en kalabalık 6"; canlıda ayrıca "öne çıkan" işareti istenirse backend'e `is_featured` alanı gerekir.

## 2026-11-04 — Yeni düzen: Muti ana sayfası, Instagram tarzı Anılar, Odalar sekmesi

**Amaç:** Kullanıcı 11-03 arayüzünü beğenmedi ("oda kartları ekranı kaplıyor, anılar Instagram'a benzemiyor, Odalar sekmesi yok"). İstenen düzen birebir uygulandı.

**Ne yapıldı:**
- *Alt çubuk:* Muti · Anılar · Odalar (ortadaki büyük düğme) · Mesajlar · Profil. "Oda Aç" düğmesi kaldırıldı.
- *Ana sayfa (`home.js`):* Muti başlığı → küçük oda şeridi (104 px kartlar, en kalabalık 10) → yana kayan oyun şeridi → Anılar akışı (aşağı indikçe yüklenir).
- *Anılar (`moments.js`):* Instagram kartı: kişi + zaman, 4:5 görsel (çift dokununca kalp patlar ve beğenir), beğen · yorum · paylaş, "N beğenme", açıklama ("devamı"), "N yorumun hepsini gör". Görselsiz anı tweet gibi büyük yazı. Yorum paneli (yaz, sil). "Neler oluyor?" paylaşma çubuğu, yeni paylaşma paneli. Akış `mountMomentFeed` ile ana sayfada ve Anılar sekmesinde ortak.
- *Odalar sekmesi (yeni `rooms.js`, `#/rooms`):* Yayın odam + Ajans kartları → Etkinlik/Sıralama/Aile/Görev kısayolları → Popüler (ilk 3) → yapışkan filtreler (Hepsi, Oyun, Canlı PK, Sohbet, Müzik, Yeni İnsanlar) ve sayfa sayfa yüklenen oda listesi. Yayın odam ekranına "Oda oluştur" düğmesi.
- *Profil:* Takipçi / Takip sayısına dokununca iki sekmeli liste, satırdan takip et.
- *Backend:* `MomentComment` modeli + `moments.comment_count` (migration `c0ae30259f22`), `GET/POST /moments/{id}/comments`, `DELETE /moments/{id}/comments/{comment_id}` (yazan ya da anı sahibi; silme audit'e yazılır, yoruma bildirim gider); `GET /users/{id}/followers` ve `/following` (engel varsa boş); `RoomOut.has_pk` ve `GET /rooms?category=pk` (PK'si süren odalar).
- Kullanılmayan eski stiller (hero-card, room-grid, moment-*) silindi.

**Doğrulama:** ruff temiz, 127 backend testi geçti (yeni: yorumlar, takip listeleri, PK filtresi), 21 frontend testi ve `node --check` geçti, `alembic upgrade head && alembic check` temiz. Çalışan sunucuya API denemesi yapıldı. **Tarayıcıda denenemedi** (Chrome eklentisi bağlı değildi). Yerel `app.db`'ye `comment_count` sütunu elle eklendi (yerel veritabanı alembic'le değil `create_all` ile kuruluyor).

**Açık kalanlar:** kullanıcı tarayıcıda bakacak; mock modunda yorum yazılamaz; görsel yükleme hâlâ yok (hazır görsellerden seçiliyor); "Arkadaş" sayısına dokununca liste açılmıyor.

## 2026-11-03 — Arayüz yenileme: ana sayfa, Anılar, mesajlar, profil, yayın odam, ajans

**Amaç:** Kullanıcının tarifine göre arayüzü elden geçirmek. Ana sayfa yukarıdan aşağı şu sırada: Muti + bakiye, Sana özel odalar, Oyunlar, Odam + ajans, Popüler, Tüm odalar. Yeni Anılar sekmesi Instagram havasında (Keşfet / Takip). Mesajlarda üstte istekler, bildirimler ve ziyaretçiler, sohbette üç nokta menüsü (profil, engelle, şikâyet). Profil Instagram düzeninde. Yayın odam ekranında oda istatistikleri ve kazanç. Ajans sistemi diğer uygulamalara bakılarak genişletildi. Tasarımda Anthropic'in `frontend-design` skill'i kullanıldı; kullanıcı bunu `.claude/skills/frontend-design/` içine kopyaladı.

**Ne yapıldı:**
- *Backend:* yeni tablolar `moments`, `moment_likes`, `profile_visits` (`models/moment.py`, migration `2bd556efcc08`). `moment_service` (imleçli akış, paylaşma, beğeni, silme; misafir paylaşamaz, görsel yalnızca hazır listeden `MOMENT_IMAGE_CHOICES`). `profile_service` (ziyaret kaydı `GET /users/{id}` içinde, ziyaretçiler, takipçiler, gerçek verilerden başarılar). Profil ekleri artık sabit içerik değil; `PROFILE_EXTRAS` silindi. `room_service.list_my_rooms` / `list_room_followers` (para defterinden oda başına hediye). `agency_service` içinde başvuru (`applied` durumu), başvuru kabulü, açık ajans listesi ve yayıncı seviyeleri `AGENCY_TIERS` (maaş tablosu, bonus yalnızca gösterilir). Yeni uçlar: `/moments`, `/moments/image-options`, `/moments/{id}/like`, `/users/me/followers`, `/users/me/visitors`, `/users/{id}/moments`, `/rooms/mine`, `/rooms/{id}/followers`, `GET /agencies`, `/agencies/{id}/apply`, `/agencies/me/application`, `/agencies/me/applications/{id}/accept`. Örnek veri: `seed.seed_social` (anı tablosu boşsa anılar, ziyaretçiler ve ana kullanıcının odası "Muti'nin Odası"; eski demo veritabanlarına da eklenir).
- *Frontend:* alt çubuk Ana Sayfa · Anılar · (+) · Mesajlar · Profil (Cüzdan profildeki kısayola taşındı). Yeni ekranlar `screens/moments.js`, `screens/my-rooms.js`, `#/requests`, `#/visitors` (`messages.js` içinde). Yeniden yazılanlar: `home.js`, `profile.js`, `messages.js`, `agency.js`. Başlıklar için ikinci yazı tipi Bricolage Grotesque eklendi. Oyun görselleri şimdilik renk + emoji; 12 oyun, 3'ü odada oynanıyor, gerisi "Yakında".
- `test_api.py::test_public_lists_load` bu değişiklikten önce de kırıktı: 30 günlük rastgele örnek geçmiş tarihe bağlı olduğu için birinci gönderici değişti. Test, örnek verinin büyük göndericilerinden birini kabul edecek şekilde düzeltildi.

**Doğrulama:** ruff temiz. 125 backend testi geçti (8'i yeni, `tests/test_moments.py`), kapsam %95. `alembic upgrade head && alembic check` geçici veritabanında temiz. Frontend'de 21 test geçti ve bütün JS dosyalarında `node --check` temiz. Tarayıcıda (Chrome, yerel) ana sayfa, Anılar (Keşfet, Takip, beğeni), mesajlar ve sohbet menüsü, profil (Paylaşımlar, Hakkında), Yayın odam ve Ajans açıldı; konsolda hata yok. Bulunan küçük düzen hataları (sekme paneli kenar boşluğu, başlıktaki + düğmesi) düzeltildi. Tarayıcı eski JS'i önbellekten getirdi, sorun Ctrl+Shift+R ile çözüldü; canlıdaki önbellek sorunu hâlâ açık. Commit ve canlıya alma yapılmadı.

**Açık kalanlar:** Görsel yükleme yok: anılarda yalnızca hazır görseller seçilebiliyor. Anılarda yorum ve şikâyet yok; `REPORT_TARGET_TYPES` içinde `moment` yok. Ziyaretçi kutucuğundaki sayı "okunmamış" değil, toplam ziyaretçi sayısı. Ajans bonusu ve komisyonu ödenmiyor. Oyun görselleri yer tutucu. Canlıya alırken migration açılışta kendiliğinden çalışır (`alembic upgrade head`). Yerel `app.db`'ye `seed_social` örnek veri ekledi.

## 2026-10-31 — Canlıya alma ve yayın sonrası ses sorunu

**Amaç:** Kullanıcı SSH ile sunucuya bağlanmayı ve yayın almayı öğrensin; yayın sonrası bilgisayarda ses bağlanmama sorununun nedeni bulunsun.

**Ne yapıldı:** Kullanıcı `f637af3` commit'ini kendisi canlıya aldı. Canlı kayıtları salt okunur incelendi, kod değiştirilmedi. Neden: bilgisayardaki sekme yayından önce yüklenmişti ve eski `room.js` ile çalışıyordu. Eski kod ses iznini odaya girmeden istiyor (`voice 403`, `Room joined` satırından önce), bir kez deneyip vazgeçiyordu. Telefon yeni kodla çalıştı.

**Doğrulama:** Kayıtta bilgisayarda 16:40:58 ve 16:41:05'te 403 var, telefonda önce `Room joined` geliyor ve `mic_flowing` görünüyor. Kullanıcı sonra iki cihazda denedi, "buglar çözüldü" dedi. CI sonucu bu oturumda kontrol edilmedi.

**Açık kalanlar:** Yayın sonrası açık sekmeler eski kodla kalıyor; sürüm kontrolü önerildi, onay bekliyor. Yedekler uygulamayla aynı sunucuda. Sıradaki iş sırası: arayüz, oyunlar, yayın, ekonomi.

## 2026-10-31 — Ses dayanıklılığı: kopma, yeniden bağlanma, tek cihaz

**Amaç:** Kullanıcı sesi düzeltmek için koltuk değiştirmek ya da odadan çıkıp girmek zorunda kalmasın.

**Ne yapıldı (backend):**
- `room_socket.py`: ağ kopmasında koltuk 20 sn tutulur (`SEAT_GRACE_SECONDS`, DEMO: bellek içi görev). Kişi kendisi çıkarsa (kapanış kodu 1000) ya da sunucu kapatırsa beklenmez. Dönen kişi yeni giriş sayılmaz.
- `?resume=true` ile dönen kişiye güncel koltuklar gönderilir.
- Aynı hesap ikinci bağlantıyla girince eskisi 4409 (`CLOSE_REPLACED`) ile kapanır, koltuk korunur.
- `room_service.get_voice_join`: odada ya da koltukta olmayana ses izni yok (`not_in_room`). Bu yüzden frontend sesi `chat:history` gelince başlatır.
- Yeni tanı olayları: `voice_reconnected`, `reconnect_failed`, `voice_banned`, `token_renew_failed`, `mic_track_ended`.

**Ne yapıldı (frontend):**
- `voice/agora.js`: tek yeniden bağlanma yolu `reconnect()`; yayın, abonelik, token ve ilk bağlantıda 1-2-4 sn aralıklı deneme (`voice/retry.js`). Olmazsa odada "Yeniden bağlan" tuşu. Yayın hatasında mikrofon nesnesi temizlenir. `track-ended` dinlenir. Mikrofon izni hatası tek uyarı verir. Agora kişiyi çıkardıysa (`UID_BANNED` vb.) otomatik deneme yok.
- `realtime.js`: odadan çıkış 1000 koduyla, 4409'da yeniden bağlanma yok.

**Doğrulama:** Backend 117/117, kapsam %95, ruff temiz; JS testi 21/21 (`frontend/tests/`, sahte Agora, CI'a eklendi); `node --check` temiz. Yerelde iki gerçek Chrome ve gerçek Agora ile 17/17 uçtan uca kontrol geçti: dinleyici sesi aldı, WebSocket kopmasında koltuk durdu, dönüşte koltuklar güncellendi, tuş sesi geri getirdi, ikinci cihaz eskisini çıkardı, çıkışta koltuk hemen boşaldı. `test_public_lists_load` önceden de kırıktı (rastgele örnek geçmişe bağlı 2. sıra beklentisi); yalnızca 1. sıra kontrol edilecek şekilde düzeltildi.

**Açık kalanlar:** Agora bağlantısının tamamen düşmesi ve token süresinin dolması yalnızca sahte Agora ile denendi. Telefonda ve gerçek ağ kesintisinde denenmedi. WebSocket 5 denemeden sonra hâlâ "Sayfayı yenile" der. Canlı logları okunmadı. Token süresi hâlâ 1 saat.

## 2026-10-31 — Canlı ses sorunu: log incelemesi ve tarayıcı hata kaydı

**Amaç:** Bazı kullanıcılarda mikrofon/ses çalışmama sorununun nedenini tahminle değil kayıtla bulmak.

**Canlı log incelemesi (2026-10-28 → 10-30, salt okunur):** 40 oda oturumu, 6 kullanıcı, medyan 25 sn. Koltuk ve `/voice` isteklerinin hepsi 200. 10-29 15:54-15:58 arasında iki kullanıcı odaya defalarca girip çıkmış (sorunu çözmeye çalışma izi olabilir). Yalnızca 3 yeniden girişte öncesinde oda isteği yok; bunlar kendiliğinden yeniden bağlanma olabilir (kesin değil). Kopma açıklaması (`room_socket.py:265`, koltuk boşalır ve yeniden bağlanınca koltuk listesi gitmez) koddaki gerçek bir açık, ama bu kayıtla sorunun ana nedeni olduğu kanıtlanmadı.

**Ne yapıldı:** `POST /api/v1/diagnostics/voice` (giriş şart, olay adları sabit liste, kişi başına dakikada 60). `agora.js` şunları bildirir: bağlanma hatası, bağlantı durumu, token bitmesi, mikrofon hatası, sunucunun konuşma iznini vermemesi, abonelik hatası, koltukta görünmeyen konuşmacı, otomatik oynatma engeli; oda WebSocket'i yeniden bağlanınca da bildirilir.

**Doğrulama:** Backend testleri 107/107, ruff temiz, `node --check` temiz. Gerçek Agora hatasıyla uçtan uca denenmedi.

**Açık kalanlar:**
- Kayıt okuma: sunucuda `docker compose logs app | grep voice_client_event`.
- Güvenlik: uvicorn erişim kaydı WebSocket adresini yazıyor, adreste access token var (`/ws/...?token=`). Token kayıtlara düşüyor; kapatılmalı.
- Canlıda 3 `refresh_token_reuse` kaydı var; aynı anda iki sekme yenileme yapıyor olabilir, incelenmedi.

## 2026-10-30 — Oda küçültme: arka planda çalışan oda ve yuvarlak balon

**Amaç:** Kullanıcı odadan çıkmadan uygulamada dolaşabilsin; çıkış ayrı bir tuş olsun.

**Ne yapıldı:**
- `room.js`: başlıkta iki tuş (`minimize`, `leave`). Çıkış, atılma ve oda kapanması artık `roomSession.exit()` üzerinden.
- `app.js`: açık oda `activeRoom` içinde tutulur; başka sayfaya geçince `cleanup` çalışmaz, ekran `.is-parked` ile gizlenir. Oda ekranı `#screen` içinde kalır; sökülse YouTube oynatıcısı baştan yüklenirdi.
- Oda artık varsayılan olarak açık kalır: küçült tuşu, tarayıcının geri tuşu ve odadaki profil/cüzdan bağlantıları odayı kapatmaz. Kapatan: çık tuşu, balondaki ✕, menüdeki "Odadan çık", atılma, oda kapanması, başka odaya girme, oturumu kapatma.
- `index.html` + `app.css`: `.device` içinde `#room-bubble`; sayfa kaysa da yeri değişmez, telefon çerçevesinden taşmaz.

**Doğrulama:** Görünmez Chrome ile yerel backend'e karşı uçtan uca 9 kontrol geçti (WebSocket sayısı/durumu dahil), JS hatası yok; `node --check` temiz. Ses tek kişiyle denenmedi; iki kişiyle gerçek ses ve Agora kullanımı elle denenecek.

**Açık kalanlar:**
- Agora güvenliği: `room_service.get_voice_join` kişinin odada olup olmadığına bakmıyor; token 1 saat (`agora.py`). Odaya girişte `connectRoom` ile `joinVoice` aynı anda başladığı için kontrol eklenirken sıra düzeltilmeli. Normal çıkışta `remove_participant` kullanılmamalı: 60 dk sese girişi engeller.
- Balon açıkken odadan gelen koltuk daveti gibi paneller başka sayfanın üstünde açılabilir.
- Sohbet ekranında balonun mesaj kutusuyla çakışıp çakışmadığı görsel olarak kontrol edilmedi.

## 2026-10-28 — Yönetim paneli: roller, panel oturumu, ekip ve işlem kaydı

**Amaç:** Paneli birden fazla kişinin güvenle kullanabileceği hale getirmek: rol bazlı tek panel, sektör standardı oturum güvenliği.

**Ne yapıldı:**
- `users.is_admin` → `users.staff_role` (`admin` | `moderator` | `finance` | boş). Rol → yetki tablosu tek yerde: `app/core/permissions.py`. Router'lar rolü değil yetkiyi sorar: `staff: Staff("users.ban", recent_auth=True)` (`core/deps.py`). Yetki her istekte veritabanından okunur; rol alınınca açık panel bir sonraki istekte kapanır.
- Panel oturumu (`core/security.py` "Panel oturumu"): `POST /admin/session` şifreyle `X-Staff-Token` verir; her panel cevabında süre 15 dk'ya uzar (kayan pencere), token'daki `auth_time` değişmez. Kritik işlemler `auth_time` 5 dk'dan eskiyse `401 staff_reauth_required` döner. 12 saat sonra uzatma durur. Ayarlar: `STAFF_IDLE_MINUTES`, `STAFF_REAUTH_MINUTES`, `STAFF_SESSION_MAX_HOURS`.
- Yeni tablo `staff_actions` (`models/staff.py`) + `staff_service.record`: ban, ban kaldırma, bakiye, VIP, şikâyet kararı, oda kapatma, mesaj okuma, katalog, duyuru, ajans, rol değişikliği yazılır. Uçlar: `GET/PUT /admin/staff`, `GET /admin/staff/actions`.
- Personel banlanamaz (`cannot_ban_staff`); kendi rolünü değiştiremez; misafire rol verilmez. Migration `5a07247dcd02`: eski yöneticileri `admin` rolüne taşır (veri korunur).
- Demo veride `moderator` ve `finance` hesapları (parola `demo1234`, yalnızca `DEMO_MODE`; canlı vitrine girmez).
- Frontend: `api.js` panel token'ını sessionStorage'da tutar (sekme kapanınca silinir), `/admin/` isteklerine ekler, yenisini cevaptan alır; `staff_` kodlu 401'de access token'ı yenilemeye çalışmaz, panelin şifre penceresini açar ve isteği tekrarlar. `admin/main.js`: menü yetkiye göre, kilit ekranı, "şifreni onayla" penceresi, "Paneli kilitle" butonu, Ekip ve İşlem Kaydı sayfaları; kullanıcı panelinde butonlar yetkiye göre.

**Doğrulama:** ruff temiz; 103 test geçti (yeni `tests/test_staff.py` 5 test), kapsam %94,75. Migration: upgrade → `alembic check` → downgrade → upgrade temiz; eski şemada `is_admin=1` olan hesabın `admin` rolüne taşındığı denendi. Tarayıcı: moderatör menüsü (finans/katalog/ekip yok), genel bakış finanssız, kilit (yanlış şifre reddedildi, doğru açtı), ban/ban kaldırma şifre onay penceresiyle, yönetici Ekip'ten rol verdi, İşlem Kaydı doğru; konsolda hata yok. Ekran görüntüsü alınamadı (Chrome penceresi yanıt vermedi), kontroller sayfa içinden yapıldı.

**Bug araştırması (ban kaldırınca "kullanıcı adı veya şifre hatalı"):** Yerelde test ve tarayıcıyla üretilemedi: banlıyken `account_disabled`, ban kalkınca giriş 200. Canlı sunucu kayıtlarına bakma izni verilmedi. Kullanıcı kayıtlı/örnek hesapta gördüğünü söyledi; tekrar görülürse hangi hesap ve hangi ekranda olduğu not edilmeli (kayıtta `login_failed reason=` sebebi yazar).

**Ek (aynı gün) — panel ayrı adreste:** Kullanıcı bug buldu: uygulamada başka hesaba geçince açık panel de çıkıyordu. Sebep: panel ve uygulama aynı adresten açılıyor, localStorage adrese göre ayrıldığı için access token ortak. Güvenlik açığı değildi (sunucu panel token'ı ile access token'ın aynı kişiye ait olmasını istiyor), ama sektördeki yaygın düzene geçildi: `deploy/Caddyfile` → panel `admin.{$DOMAIN}` (kök adres `/admin.html`'e yönlenir); ana adreste `/admin.html` ve `/api/v1/admin/*` 404 (panelin tek kapısı alt adres, ileride IP kısıtı oraya). `config.js` `APP_URL`/`ADMIN_URL`: canlıda `admin.` alt adresi, geliştirmede uygulama `127.0.0.1:5500`, panel `localhost:5500` (tarayıcı ayrı site sayar). Profil menüsü ve paneldeki uygulama linkleri bunları kullanır. Doğrulama: tarayıcıda panel localhost'ta admin, uygulama 127.0.0.1'de başka hesaba girdi → panel admin olarak çalışmaya devam etti; JS sözdizimi temiz. Caddyfile yerelde çalıştırılamadı (Caddy/Docker yok): ilk sunucu güncellemesinde `docker compose logs caddy` ile bakılmalı. Alt adres ücretsiz (yeni alan adı gerekmez); DNS'te `admin` → `187.126.11.90` A kaydı kullanıcıda. **Bu yetmedi:** kullanıcı paneli yine aynı adresten (`127.0.0.1:5500/admin.html`) açınca bug sürdü, çünkü çözüm hangi adresin yazıldığına bağlıydı. Asıl düzeltme `config.js` `STORAGE_KEYS`: `admin.html` sayfasında token anahtarları `muti_panel_access_token` / `muti_panel_refresh_token`, uygulamada `muti_...`; adres ne olursa olsun iki oturum ayrı. Tarayıcıda aynı adreste denendi: uygulamada zeynep varken panele admin girdi → uygulama zeynep kaldı; uygulamada muti'ye geçildi → panel admin kaldı. Ayrı alt adres güvenlik için (tek kapı, ileride IP kısıtı) duruyor.

**Canlıya alındı (aynı gün, kullanıcı kendisi yaptı):** commit `eb7ba49` main'e merge + push, sunucuda yedek (`muti-2026-10-28_1447`), `git pull`, `docker compose up -d --build`. Migration çalıştı; `.env`'e yazılan yönetici hesabı oluştu ve `admin` rolü aldı. Ders: Caddyfile değişince `--build` Caddy'yi yeniden başlatmaz (hazır imaj, tarif aynı) → `docker compose up -d --force-recreate caddy` gerekir; güncelleme komutuna bu eklenmeli. Canlıda bulunan iki hata yerelde düzeltildi (henüz commit edilmedi): kullanıcı detay paneli mesaj okuma kapalıyken (`ADMIN_CAN_READ_MESSAGES=false`) sohbet isteği reddedilince "Yükleniyor..."da kalıyordu → sohbet isteği hata verirse bölüm atlanıyor, panel yine açılıyor; menü 12 sayfaya çıkınca ekrana sığmıyordu → kenar menü kendi içinde kayıyor (`overflow-y: auto`). Yerelde mesaj okuma kapalı backend ile denendi: panel açıldı.

**Açık kalanlar:** Panel token'ı sunucuda iptal edilemez (stateless; çıkışta tarayıcıdan silinir, en çok 15 dk geçerli). Paneli Caddy ile ofis IP'sine kısıtlamak (ofis IP'si bekleniyor). Süreli uzaklaştırma ve uyarı henüz yok (ban hâlâ süresiz). Commit/push kullanıcı onayından sonra.

## 2026-10-27 — Öğrenme dersleri 14–20 (dizinin sonu)

**Amaç:** Ders dizisini bitirmek (kod yazılmadı).

**Ne yapıldı:** Ders 14 (pytest, fixture, assert, `-m`, coverage, GitHub Actions; `test_launch.py` örneği; robot testleri yazmaz, bizim testleri + hazır kontrolleri çalıştırır), 15 (fiziksel sunucu / VPS / bulut, kiralamanın otomasyonu), 16 (Docker: image/container, Docker Hub, `Dockerfile` ve `docker-compose.yml` satır satır, volume, sunucunun klasör haritası, açılış sırası, `docker`/`dockerd`), 17 (yedekleme; kullanıcı ilgilenmedi, kısa geçildi), 18 (güncelleme akışı; yarın pratikte), 19 (Redis ve pub/sub, push, gerçek ödeme, iade, web'den satış, elmas çekimi, ajans üzerinden ödeme), 20 (React Native + Expo, mağaza hesapları ve kuralları). Anlatım dersi: araçları insanlaştırmadan, açılan dosyadan satır satır ve "program okuyup çalıştırıyor" diliyle anlatmak işe yaradı (hafızaya yazıldı).

**Doğrulama:** Sunucuda salt okunur kontroller: 3 kutu ayakta, Docker açılışta başlıyor (`enabled`), Ubuntu 24.04, gece 04:00 yedeği son 3 gecedir alınıyor (veri klasörü 65 MB, yedek sıkışık 54 KB, `COPY` biçiminde), volume `/var/lib/docker/volumes/deploy_db_data/_data`.

**Açık kalanlar:** İş listesine eklendi: gerçek ödemeden önce bedava satın alma kapısını kapatmak, şanslı hediye olasılıklarını göstermek (loot box kuralı; frontend'de gösterim bulunamadı), `frontend/legal.html` boşluklarını doldurmak. Yedeği sunucu dışına taşımayı kullanıcı Claude'a bıraktı. Sunucunun kökündeki `/docker` klasörüne bakılmadı.

## 2026-10-26 — Öğrenme dersleri 9–13

**Amaç:** Ders dizisine devam (kod yazılmadı).

**Ne yapıldı:** Ders 9 (bcrypt, JWT, refresh token rotation, ban listesi), 10 (WebSocket, HTTP ile birlikte çalışması, açılış sırası, push yokluğu), 11 (TCP/UDP, WebRTC, NAT, mesh, STUN/TURN, SFU/Agora), 12 (yarım iş, race condition, idempotency, defter, ACID; gerçek örnekler), 13 (yetki, CORS, audit, `.env`; admin mesaj okuma ve hukuk, moderatör rolleri, oda yönetimi, sektörde yönetim paneli). Notlar defterde. Anlatım dersi: kod satırı link listeleri işe yaramadı; benzetme + sıfırdan kavram kurma işe yaradı (hafızaya yazıldı).

**Doğrulama:** Anlatımlar koddan kontrol edildi. Düzeltme: giriş/kayıt uçlarında IP başına hız sınırı VAR (`core/ratelimit.py`, bellekte); CLAUDE.md'deki "HTTP hız sınırı yok" yalnızca diğer uçlar için doğru.

**Açık kalanlar:** İş listesine eklendi: aktif oturumlar ekranı, yönetim paneli rolleri (sahip/moderatör/finans/destek; mesaj okuma için KVKK danışması), panel 2FA + ek korumalar. Sırada Ders 14.

## 2026-10-25/26 — Öğrenme dersleri 1–8

**Amaç:** Kullanıcı canlıya çıkıştan sonra uygulamadaki her kavramı sırayla öğrenmek istedi (kod yazılmadı).

**Ne yapıldı:** 20 derslik plan çıkarıldı; Ders 1–8 anlatıldı (genel akış, Caddy/https/portlar/reverse proxy, PostgreSQL erişimi, frontend-backend, hash, api.js, FastAPI/REST, katmanlar, veritabanı ve Alembic). Defter: `learning/app-dersleri/README.md`.

**Doğrulama:** Canlı adresler curl ile denendi (`/store` 404, `/index.html` 200, `/docs` 200 ve herkese açık, `/api/v1/gifts` token'sız 401). `frontend/_shot.html` git ve Docker dışında, canlıda yok. Yerel `app.db`'de `alembic_version` tablosu yok (create_all ile kurulu).

**Açık kalanlar (derslerden çıkan iş listesi):**
- Yedekler aynı VPS'te (`deploy/backups/`); sunucu dışına kopyalanmalı, `crontab`'ın kurulu olduğu doğrulanmalı.
- Mock (`mockApi`, `mock-data.js`, `USE_MOCK`) kaldırılacak; kullanıcı kararı.
- Canlıda `/docs` açık; kapatılsın mı, karar bekliyor.
- Idempotency eksik: `api.js` `sendGift` vb. her çağrıda yeni anahtar üretiyor; aynı anahtar yalnızca 401 yenilemesinde tekrar gidiyor. Ağ hatasında aynı anahtarla otomatik tekrar + istek sürerken tuş kilidi gerekli.
- Sırada Ders 9 (giriş sistemi).

## 2026-10-23 gece — Canlıda: https://mutishow.tech

**Amaç:** Gösterim (vitrin) yayınını açmak.

**Ne yapıldı:**
- Sunucu: Hostinger VPS KVM 1 (Almanya, 1 aylık, Ubuntu 24.04 + Docker şablonu, 4 GB RAM), IP `187.126.11.90`, ad `srv2090964.hstgr.cloud`. Alan adı `mutishow.tech` (Hostinger, 1 yıl ücretsiz). DNS: `@` A → 187.126.11.90 (TTL 300), `www` CNAME → mutishow.tech.
- Kullanıcının SSH anahtarı: `C:/Users/HYPER/.ssh/id_ed25519` (sunucuya root olarak anahtarla giriş). Repo public yapıldı (geçmiş tarandı: .env/anahtar yok; yalnızca eski, kullanılmayan bir SECRET_KEY `backend/core/auth.py` ilk sürümlerinde).
- Sunucuda: kod `/root/Muti`, ayarlar `/root/Muti/deploy/.env` (chmod 600; veritabanı parolası ve SECRET_KEY sunucuda üretildi, Agora bilgileri yerel .env'den kopyalandı), ufw yalnızca 22/80/443. `docker compose up -d --build` → app + PostgreSQL + Caddy. Caddyfile'a www → ana adres yönlendirmesi eklendi.
- Yedek: cron her gün 04:00 UTC (07:00 TR) `deploy/backup.sh` → `deploy/backups/`, 14 gün. İlk yedek alındı.

**Doğrulama:** Let's Encrypt sertifikası alındı (mutishow.tech + www). `https://mutishow.tech` 200, `www` 301 ve `http` 308 ile ana adrese. `app-info` vitrin hesabını veriyor. Tarayıcıda misafir girişi → oda açıldı, WebSocket çalışıyor, Agora SDK yüklendi ve Agora sunucularına bağlandı, sayfa güvenli bağlam (mikrofon açılabilir), konsolda hata yok. Demo hesabıyla giriş ve konuşma kullanıcı tarafından denenecek.

**Güncelleme nasıl:** bilgisayarda commit + `git push` → sunucuda `cd /root/Muti && git pull && cd deploy && docker compose up -d --build`. Güncelleme anında bellekteki oda durumu sıfırlanır.

**Açık kalanlar:** Yönetici hesabı (`ADMIN_USERNAME/PASSWORD` sunucu .env'de boş; kullanıcı dolduracak, sonra `docker compose up -d`). Hostinger'da VPS (2. ay 810,99 TL) ve alan adı (2.988,99 TL/yıl) otomatik yenilemesi kapatılmalı. `legal.html` köşeli parantezler (sağlayıcı satırı: Hostinger, Almanya). Yedekler aynı sunucuda (sunucu giderse yedek de gider; ara sıra bilgisayara indirilmeli).

---

## 2026-10-23 — Yayın öncesi kontrol, vitrin modu, VPS dosyaları

**Amaç:** Müşteriye gösterilecek (gösterimlik) web yayınından önce eksikleri kapatmak. Railway bugün kesintide ve yeni hesap açmayı durdurdu → VPS'e geçiliyor; https için ücretsiz `sslip.io` adresi (kullanıcı kararı).

**Ne yapıldı:**
- *Vitrin modu* (`SHOWCASE_DATA=true`): canlıda da örnek odalar/kullanıcılar yüklenir, örnek hesaplara `demo1234` ile girilir (kullanıcı kararı). Demo yönetici hesabı yüklenmez (`seed_database(with_admin=False)`), yönetici yalnızca `ADMIN_USERNAME/PASSWORD`. Koltuklar boş, sahte dinleyici yok.
- `GET /api/v1/app-info` (girişsiz): örnek veri yüklüyse `demo_login` döner; giriş ekranı ipucunu buna göre gösterir (eskiden yalnızca 5500 portunda).
- `deploy/`: `docker-compose.yml` (app + PostgreSQL 16 + Caddy 2.8; veri `db_data` diskinde), `Caddyfile` (otomatik https), `server.env.example`, `backup.sh` (günlük pg_dump, 14 gün).
- Testler artık geliştiricinin `.env`'indeki `VOICE_PROVIDER`'dan etkilenmiyor (conftest).

**Doğrulama:** 98 test geçti, kapsam %94,6, ruff temiz. Canlı ayarlarla (production + vitrin, ayrı geçici veritabanı, alembic) açıldı: 8 oda, 0 koltukta kişi, `muti/demo1234` 200, `admin/demo1234` 401, env yöneticisi 200; tarayıcıda giriş ekranında ipucu görünüyor. Docker bu bilgisayarda yok: compose dosyası yalnızca YAML olarak doğrulandı, ilk gerçek deneme VPS'te.

**Açık kalanlar:** VPS seçimi ve kurulumu; `legal.html` köşeli parantezler (sağlayıcı satırı hâlâ Railway); misafirlerin Agora dakikası harcaması (arka planda bekleyen sekmeyi sesten düşürme önerildi); güncelleme anında bellekteki oda durumu sıfırlanır.

---

## 2026-10-23 — Agora ses sağlayıcısı

**Amaç:** Mesh'in iki sorununu (kalabalık odada konuşmacının interneti yetmiyor, sıkı ağlarda TURN olmadan ses bağlanmıyor) sunucu kurmadan çözmek. Kullanıcıya Docker ve mesh/SFU farkı anlatıldı.

**Ne yapıldı:**
- `backend/app/voice/agora.py`: `AgoraVoiceProvider`. Token (AccessToken2, "007") kendi kodumuzla üretiliyor; yeni paket yok. Konuşma izni yalnızca koltukta ve mikrofonu engelsiz olana. Atılan kişi / kapanan oda Agora REST API'siyle (kicking-rule) sesten de çıkarılır; bunun için `AGORA_CUSTOMER_ID/SECRET` gerekir, boşsa atlanır.
- `frontend/js/voice/agora.js`: Agora Web SDK 4.24.8 (jsdelivr). "live" kipi: koltuğa oturunca yeni token + host, kalkınca audience. Koltukta olmayan/susturulanın sesi dinleyici tarafında çalınmaz (mesh ile aynı kural).
- Ayarlar: `VOICE_PROVIDER=agora`, `AGORA_APP_ID`, `AGORA_APP_CERTIFICATE` (+ isteğe bağlı customer id/secret). `VoiceJoinInfo`'ya `app_id`, `channel` alanları eklendi.

**Doğrulama:** Token, Agora'nın resmî Python koduyla (AgoraIO/Tools) aynı girdilerde bayt bayt aynı çıktı. Test: imza, izinler, REST çağrısı (sahte HTTP). 97 test geçti, kapsam %94,6, ruff temiz.

**Sonradan:** Kullanıcı gerçek Agora hesabıyla denedi, ses çalışıyor.

**Açık kalanlar:** Ücretsiz paket 10.000 dk/ay (herkesin süresi ayrı sayılır, dinleyici dahil); bitince ses durur, kart eklenmezse fatura çıkmaz. Misafirlerin sese bağlanması dakika tüketebilir, sınır düşünülecek. Koltuktan inen kişinin token'ı süresi dolana (1 saat) kadar yayın izni taşır; sesi dinleyicilerde çalınmaz ama sunucu tarafında kesmek için kicking-rule `publish_audio` eklenebilir.

---

## 2026-10-21 — Web yayınına hazırlık (A grubu)

**Amaç:** Uygulamayı bugün web'e açık beta olarak çıkarmak; GitHub'a push edilince kendiliğinden güncellensin.

**Ne yapıldı:**
- *Tek adres:* backend `FRONTEND_DIR` doluysa sayfaları da sunar (`NoCacheStaticFiles`, `Cache-Control: no-cache` → eski/yeni JS karışması biter). `config.js` 5500 portu dışında aynı adresi kullanır, https'te `wss`.
- *Docker + Railway:* `Dockerfile` (root olmayan kullanıcı, açılışta `alembic upgrade head`, `--proxy-headers`), `.dockerignore`, `railway.json` (healthcheck `/health`).
- *Veritabanı:* Alembic (`backend/alembic.ini`, `migrations/`, ilk migration 27 tablo). Canlıda `create_all` yok. `postgresql://` adresi otomatik `postgresql+asyncpg://` olur. Elle id verilen satırlardan sonra PostgreSQL sayaçları ileri alınır (`database.sync_id_sequences`).
- *Katalog:* hediye/mağaza/paket listesi örnek veriden ayrıldı (`services/catalog_service.py`), canlıda da yüklenir.
- *Beta ayarları:* `FREE_COIN_PURCHASE` (ödeme almadan coin; fiyat yerine "Ücretsiz (beta)"), `ADMIN_USERNAME`/`ADMIN_PASSWORD` (ilk yönetici ortam değişkeninden), `ADMIN_CAN_READ_MESSAGES` (canlıda false: mesaj okuma uçları 403).
- *Hız sınırı:* giriş/kayıt/misafir IP başına dakikada 10 (`core/ratelimit.py`, bellek içi — DEMO KISAYOLU, Redis'e taşınacak).
- *Yasal:* `frontend/legal.html` kullanım koşulları + KVKK aydınlatma taslağı; giriş ekranı ve ayarlardan bağlantı. Demo parola ipucu yalnızca geliştirmede görünür.
- *CI:* migration'lar modellerle uyumlu mu (`alembic check`), bütün testler bir de PostgreSQL 16 üzerinde. CI'da SECRET_KEY rastgele üretilir.

**Doğrulama:** 96 test (SQLite) geçti, kapsam %94,5; PostgreSQL'de ilk denemede 95/96 (kalan hata testin kendisindeydi, düzeltildi). Canlı ayarlarla yerelde açıldı: sayfa/legal 200 + no-cache, `muti/demo1234` reddedildi, yönetici env'den oluştu, mesaj okuma 403, 11. denemede 429, katalog dolu, ücretsiz satın alma çalıştı. Tarayıcıda giriş ekranı ve cüzdan denendi, konsol hatası yok.

**Açık kalanlar:** Railway kurulumu (kullanıcı hesabı gerekli); `legal.html` köşeli parantezler + hukukçu; veritabanı yedeği (Railway PostgreSQL yedekleri planına bağlı); TURN sunucusu (bazı mobil ağlarda ses bağlanmayabilir); canlıda ilk boş oda listesi (ilk odaları kurucu açacak); tek sunucu kopyası şart (oda durumu bellekte; Railway'de replika 1 kalmalı).

## 2026-10-19 — Gün özeti: konuşulanlar, kararlar, yarın nereden devam

**Yarın buradan başla:** Önerilen sıra (kullanıcı henüz seçmedi): (1) PostgreSQL + Alembic migration — şema değişince veritabanı silinmesin; (2) canlıya çıkış: Docker, sunucu, alan adı, HTTPS, TURN, giriş hız sınırı, Sentry; (3) gerçek ödeme + yasal metinler; (4) mobil uygulama + mağaza; (5) büyük oyunlar ve kalan özellikler. Kullanıcı hiç ürün yayınlamadı: her adım ne işe yarar, sade ve örnekle anlatılacak. Tam liste: "Yapılmayanlar listesi" (yukarıda).

**Kullanıcıya anlatılanlar (soru-cevap):**
- *"Oturumun sona erdi" neden çıktı:* veritabanı sıfırlanınca tarayıcıdaki refresh token sunucuda bulunamıyor. Access token (JWT) 15 dk, refresh token 30 gün; JWT kullanmamaktan değil süresi dolunca biter; refresh ilk istekte, tek kullanımlık (rotation), sunucu üretir. Sekmeyi kapatmak çıkış değildir ("beni hatırla"); çalınma tespiti, çıkış, şifre değişikliği koruması anlatıldı.
- *Telefondan girmek:* kod hazır (`HOST=0.0.0.0`, adres sayfadan alınıyor); engel Windows güvenlik duvarı (Wi-Fi "Ortak" profilde, 5500/8000 portları kapalı) — çözüm: ağı "Özel" yap + port kuralı. `127.0.0.1` / `0.0.0.0` / `192.168.x.x` farkı anlatıldı. Telefonda mikrofon http'de çalışmaz (HTTPS gerekir).
- *Ses nasıl çalışıyor:* şu an mesh WebRTC (LiveKit kurulu değil). Sunucu yalnızca "tanışma" mesajlarını (`voice:signal`) WebSocket'ten taşır, ses tarayıcıdan tarayıcıya doğrudan gider. STUN / TURN / SFU (LiveKit) farkı anlatıldı.
- *WebSocket:* HTTP (mektup) ile WebSocket (açık telefon hattı) farkı; `learning/websocket/` altında 3 ders (echo, herkese yayın, event/payload). Kullanıcı ders planının devamını (çoklu oda, token, yeniden bağlanma, tarayıcı, ses tanışması) sonra yapmak istedi.
- *Log nedir, sektörde nasıl izlenir:* uvicorn'un eski satırları ile yeni kayıtların farkı (istek numarası, kullanıcı, süre, güvenlik/para olayları); sektörde merkezi log (Loki/ELK/Datadog), uyarılar, Sentry, metrik ve izleme (observability). Not: "CP hatasını log sayesinde buldum" ifadesi abartıydı, düzeltildi.
- *Mesajlar nerede tutuluyor:* özel ve aile mesajları veritabanında; oda sohbeti önceden yalnızca bellekteydi, artık `room_messages` tablosunda. Veritabanı DB Browser for SQLite ile görülebilir (canlıda PostgreSQL + DBeaver/pgAdmin). Yöneticinin mesaj okumasının KVKK/mağaza riski anlatıldı; önerilen şikâyete bağlı erişim.

**Kullanıcı kararları:**
- Müşteri demosu acil değil; önce özellikler, sonra genel değerlendirme ve yayın.
- Hedef özelliklerin 4 grubu da yapılsın (yapıldı). Süre tahmini verme ("haftalar sürer" demek yanlıştı).
- Çalışma şekli: her işte test, güvenlik taraması, tarayıcıda deneme, CI yeşil, GECMIS kaydı (Claude hafızasına da yazıldı).
- Demo için yönetici bütün özel mesajları ve oda mesajlarını görebilsin (her okuma denetim kaydında; canlıda yeniden konuşulacak).
- Yönetim paneli gerçek sesli sohbet uygulamaları gibi, zengin olsun (masaüstü panel yapıldı).

**Kullanıcının açık sorusu:** "CLAUDE.md seni iyi kontrol edemiyor galiba." Öneri verildi (kritik kuralları dosyanın başına kısa liste, uzun dosya haritasını ayrı dosyaya; kesin kurallar için hook), kullanıcının hangi durumu kastettiği henüz konuşulmadı. Bugün bulunan sapma: "önce frontend sonra backend" kuralına uyulmadı.

**Gün içinde bulunan önemli sorunlar (ayrıntıları ilgili kayıtlarda):** starlette'te 14 güvenlik açığı (FastAPI güncellendi); ara sıra takılan WebSocket testleri; CI JS kontrolünün `import` içeren dosyalarda hatayı görmemesi (`frontend/package.json` ile çözüldü); tarayıcı önbelleğinin eski JS dosyası yüzünden boş sayfa (yayında `Cache-Control` gerekli); hız sınırında hamlelerin sessizce kaybolması; `backend/.coverage` dosyasının yanlışlıkla commit'lenmesi; `backend/app.db.bak` yedeğinin kaybolması (sebep bulunamadı).

**Giriş bilgileri (demo):** uygulama `http://127.0.0.1:5500` (hesap `muti` / `demo1234`), yönetim paneli `http://127.0.0.1:5500/admin.html` (`admin` / `demo1234`). Veritabanı bugün birkaç kez sıfırlandı; açınca yeniden giriş gerekebilir.

## 2026-10-19 — Masaüstü yönetim paneli ve mesaj inceleme

**Amaç:** Kullanıcı (müşteri isteği): yönetici kullanıcıların özel mesajlarını ve oda mesajlarını görebilsin; panel gerçek bir sesli sohbet uygulamasının yönetim paneli gibi olsun (coin alım-satımı vb.). Hukuki risk konuşuldu (KVKK, mağaza kuralları, önerilen: şikâyete bağlı erişim); kullanıcı kararı: demo için hepsi görünsün.

**Ne yapıldı:**
- **Oda sohbeti artık kalıcı:** `RoomMessage` tablosu; mesaj ve günlük görev sayacı tek işlemde yazılır; odadan silinen mesaj kayıtta kalır, `deleted_at` ile işaretlenir (şikâyet kanıtı).
- **Masaüstü yönetim paneli** (`frontend/admin.html`, ayrı sayfa, solda menü): Genel Bakış (8 özet kartı, 14 günlük coin satışı/hediye ve yeni kullanıcı grafikleri — bağımlılıksız SVG, en çok harcayan/kazanan/oda), Finans (7/14/30/90 gün, harcama dağılımı, işlem türüne göre toplamlar), Para Hareketleri (tür ve kullanıcı süzgeci, sayfalama), Kullanıcılar (sıralama: en yeni / en zengin / en çok şikâyet; sağdan açılan detay: bakiye, ban, bakiye düzeltme, ücretsiz VIP verme, özel sohbetleri, son hareketler), Mesajlar (bütün özel sohbetler ve konuşma; KVKK uyarısı ekranda), Odalar (sohbet geçmişi, odaya git, kapat), Şikâyetler, Hediye & Paketler (fiyat, şanslı, satışta; paket coin/bonus/etiket — kullanıcılar hemen görür), Ajanslar, Duyuru (bütün kullanıcılara bildirim).
- Telefon içindeki küçük yönetim ekranı kaldırıldı (iki panel bakımı olmasın); profil menüsü masaüstü paneli yeni sekmede açar.
- Yeni uçlar: `/admin/finance`, `/admin/transactions`, `/admin/conversations(/{id}/messages)`, `/admin/rooms/{id}/messages`, `/admin/catalog/gifts|packages`, `/admin/users/{id}/vip`, `/admin/broadcast`, `/admin/users?sort=`. Her mesaj görüntüleme `admin_viewed_conversation` / `admin_viewed_room_chat` olarak denetim kaydına yazılır.
- Örnek veri: son 30 günün sabit tohumlu satış/hediye/VIP geçmişi (grafikler dolu görünsün; bakiyeler bundan hesaplanmaz), oda sohbet örnekleri (biri reklam: şikâyet kanıtı).

**Doğrulama:** 86 test (yeni 6), kapsam %95, takım 3 kez art arda geçti; ruff, pip-audit, JS sözdizimi temiz. Tarayıcıda gerçek backend'le: giriş ekranı, genel bakış grafikleri, kullanıcı tablosu ve detay paneli, mesajlar, oda sohbet geçmişi, finans; diğer sayfalar içerik okunarak; konsolda hata yok. Detay panelinde etiketlerin şeride dönmesi düzeltildi.

**Açık kalanlar:** Mesaj okuma canlıda şikâyete bağlanmalı ve gizlilik metni yazılmalı (avukat). Yönetici rolleri tek seviye (süper yönetici / moderatör ayrımı yok). Panel ayarları (banner, mağaza eşyaları, VIP fiyatları) henüz düzenlenemiyor. Örnek verideki bugünkü büyük hediye toplamları grafikte bugünü çok yüksek gösteriyor.

## 2026-10-19 — İşletme (4. grup): yönetim paneli ve ajans sistemi

**Amaç:** CLAUDE.md "D. Hedef Özellikler" 4. grup. Bununla dört grup tamamlandı.

**Ne yapıldı:**
- **Yönetim paneli** (`#/admin`, yalnızca `is_admin`; demo hesabı `admin` / `demo1234`): özet sayılar; şikâyet listesi (açık / karara bağlanan) ve karar (reddet / kullanıcıyı banla / odayı kapat; aynı hedefin bütün açık şikâyetleri birlikte kapanır, karar notu saklanır); kullanıcı arama (banlılar dahil), detay, son 20 para hareketi; ban/ban kaldırma; gerekçeli bakiye düzeltme (`admin_adjustment` olarak deftere); oda listesi ve kapatma; ajans kurma.
- **Ban anında etkili:** hesap kapanır, refresh token'lar iptal, açık WebSocket'ler 4401 ile kesilir, elindeki access token bir sonraki istekte reddedilir (her istekte bellekteki banlı kümesi kontrolü; açılışta veritabanından yüklenir; DEMO: canlıda Redis set). Yönetici başka yöneticiyi/kendini banlayamaz.
- **Ajans:** yönetici kurar (sahibi + komisyon %0-50); sahibi yayıncıyı ID ile davet eder; yayıncı kabul/ret; sahibi aylık elmas hedefi koyar, çıkarır ya da daveti geri çeker; panelde üyelerin bu ayki kazancı, hedef ilerlemesi ve tahmini komisyon. Bir yayıncı aynı anda tek ajansta (birincil anahtar). Gerçek hesaplaşma/ödeme yok (DEMO).
- Ortaklaştırma: `moderation_service.shut_down_room` (oda sahibi ve yönetici aynı kapatma yolunu kullanır), `auth_service.revoke_all_sessions`, hub'lara "kişinin bütün bağlantılarını kes" yardımcıları.
- Örnek veri: yönetici hesabı, "Yıldız Ajans" (Mert; Merve ve Selin üye, muti'ye davet), 3 açık şikâyet.

**Doğrulama:** 80 test (yeni 8), kapsam %94, takım 3 kez art arda geçti; ruff, pip-audit, JS sözdizimi temiz. Tarayıcıda gerçek backend'le (ekran görüntüsü aracı takıldığı için sayfa içeriği okunarak): yönetim panelinin 5 sekmesi gerçek verilerle, muti'nin ajans davetini kabulü (yayıncı sayısı 2→3), Mert'in ajans paneli (kazanç, %15 komisyon, hedef ilerlemesi); konsolda hata yok.

**Bulunan sorun:** Tarayıcı `report.js`'in önbellekteki eski sürümünü kullandı ve yeni `admin.js` onu içe aktaramayınca uygulama boş açıldı. Build adımı olmadığı için yayında da olabilir; çözüm canlıya çıkışta sunucunun `Cache-Control: no-cache` vermesi ya da dosya adlarına sürüm eklemek (CLAUDE.md "Olmayanlar"a yazıldı).

**Açık kalanlar:** Ajans komisyonunun gerçek ödemesi; yönetici işlemlerinin ayrı bir "yönetici geçmişi" ekranı (şimdilik denetim kayıtlarında); uygulama ayarları (banner, hediye kataloğu, fiyatlar) panelden düzenlenemiyor.

## 2026-10-19 — Oda içi eğlence (3. grup): PK, iki kişilik oyunlar, birlikte izleme, karaoke

**Amaç:** CLAUDE.md "D. Hedef Özellikler" 3. grup. (Kullanıcı kararı: müşteri demosu acil değil; önce 3-4. gruplar, sonra genel eksik değerlendirmesi.)

**Ne yapıldı:**
- **Oda PK'si** (`activity_service`): oda sahibi/yönetici 1/3/5/10 dk başlatır; koltukların ilk yarısı kırmızı, ikinci yarısı mavi. Süre boyunca takım koltuğuna giden hediyeler puan olur (gift_service bağlar), sonunda kazanan ve MVP duyurulur; erken bitirilebilir. Arayüzde canlı skor çubuğu, geri sayım, takım renkli koltuklar.
- **İki kişilik oyunlar** (`realtime/duels.py`, WebSocket): Dört Bağla (sıra, sütun doluluğu, 4 yönde kazanma kontrolü) ve Taş-Kağıt-Makas (3 turdan 2; seçim iki taraf seçene kadar rakibe de gizli). Hamle süresi 45 sn, süre dolarsa ya da oyuncu odadan/masadan çıkarsa hükmen yenilgi; rakipsiz masa 2 dk sonra kapanır; odada en fazla 3 masa. İzleyiciler de tahtayı canlı görür.
- **Birlikte izleme:** yalnızca YouTube (bağlantıdan kimlik sunucuda ayıklanır, başka site gömülemez). Sunucu video trafiği taşımaz; "hangi video, hangi saniye" bilgisini paylaşır, tarayıcılar YouTube IFrame API ile senkron oynatır (2 sn'den küçük kaymada atlama yok, sunucu saat farkı düzeltilir). Oynat/durdur/sar/kapat yalnızca yönetici.
- **Karaoke sırası:** odadakiler sıraya girer/çıkar, yönetici sıradakine geçer; şarkıcı odada şeritte gösterilir; odadan çıkan sıradan düşer.
- `room_service.require_moderator` ortak hale getirildi (moderasyon da bunu kullanıyor). Oda arayüzü ayrı modülde (`room-activities.js`), room.js yalnızca bağlıyor.
- **Bulunan sorun:** oyun mesajlarındaki hız sınırı aşılınca mesaj sessizce atılıyordu; hızlı oynayan kullanıcının hamlesi uyarısız kayboluyordu (test takıldığı için fark edildi). Düellolara ayrı, daha geniş sınır; aşılırsa `rate_limited` hatası döner.

**Doğrulama:** 72 test (yeni 12), kapsam %94, takım 3 kez art arda geçti; ruff, pip-audit, JS sözdizimi temiz. Tarayıcıda gerçek backend'le ikinci kullanıcı (merve) WebSocket'ten yönetilerek: PK başlatma ve mavi takıma hediye (skor çubuğu, renkli koltuklar), YouTube videosunun odada oynaması, Dört Bağla'da iki oyuncunun hamlelerinin senkronu, etkinlik paneli; konsolda hata yok.

**Açık kalanlar:** Ludo, Domino, UNO gibi büyük oyunlar yok (her biri ayrı iş). Rulet/zar mesajlarında hız sınırı hâlâ sessiz atıyor. Karaoke'de şarkı sözü/altyapı yok (sıra yönetimi var; altyapı birlikte izleme ile açılabilir). Oyunlarda coin bahsi yok (bilinçli).

## 2026-10-19 — Bağlılık sistemleri (2. grup): günlük giriş, görevler, aile, CP, sıralamalar, etkinlikler

**Amaç:** CLAUDE.md "D. Hedef Özellikler" 2. grubu: kullanıcıyı her gün geri getiren sistemler.

**Ne yapıldı:**
- **Günlük giriş:** 7 günlük döngü (10 → 200 coin), gün atlanırsa baştan. (kullanıcı, gün) benzersiz: aynı gün iki ödül yazılamaz. Ana sayfada günde bir kez hatırlatma penceresi.
- **Görevler:** 4 günlük görev (odaya gir, 5 mesaj, 3 hediye, takip). Sayaçlar tek komutluk UPSERT ile artar (eşzamanlı işlemde sayım kaybolmaz); hediye sayacı hediyeyle aynı transaction'da. DEMO: sayaçlar veritabanında, canlıda Redis.
- **Aile:** kurma (2.000 coin), katılma (50 üye sınırı tek komutla korunur), ayrılma, kurucu/yönetici/üye rütbeleri, üye çıkarma, slogan/rozet, dağıtma, aile sohbeti (`/ws/me` üzerinden `family:message` ile anında). Aile rozeti profilde, sohbette ve sıralamada.
- **CP:** teklif (520 coin), kabul / red / geri çekme (iade), ayrılık. "Tek CP" kuralı kabulde iki kullanıcı satırına "boşsa yaz" ile atomik; CP olunca diğer bekleyen teklifler iadeyle kapanır. Profilde CP kartı ve teklif listesi; başkasının profilinde "CP teklif et".
- **Sıralamalar:** zenginler / çekiciler / odalar / aileler × bugün / bu hafta / bu ay (takvim dönemi); kişi sıralamalarında kendi sıran. Puanlar para defterinden.
- **Etkinlikler:** süreli kampanya; bitince ilk bakışta ödüller tek komutla "dağıtıldı" işaretlenip bir kez dağıtılır. DEMO: zamanlayıcı yok, canlıda cron.
- Örnek veri: 3 aile (muti hiçbirinde değil), Selin-Kaan aktif CP, Ada'dan muti'ye bekleyen teklif, biri süren biri biten etkinlik; örnek hediyeler birkaç saat önceye alındı (Pazartesi "bu hafta" sıralaması boş kalıyordu).
- **CI'daki JS kontrolünün kör noktası bulundu:** `node --check`, içinde `import` olan `.js` dosyasında sözdizimi hatası olsa bile başarılı dönüyordu (profildeki `'CP'siniz'` kesme işareti hatası bu yüzden kaçtı, sayfa açılmadı). `frontend/package.json` (`"type": "module"`) eklendi; artık yakalıyor, tüm dosyalar temiz.
- Sıralama sekmelerinde degrade arka plan Chrome'da çizimi kilitliyordu (ekran görüntüsü alınamıyordu); ortak `.segmented` stiline geçildi. Çerçeveli avatarın uzun satırlarda yumurta gibi esnemesi düzeltildi.
- Yakalanan hatalar: CP ayrılığında commit sonrası eski nesneye erişim (500; yeni log sistemi tam dökümle gösterdi), VIP denetim kaydının sessizce kaybolması (`audit(level=)` çakışması, önceki kayıtta). Ara sıra başarısız olan eski bir arama testi (rastgele misafir adında "2001" geçebiliyordu) düzeltildi.

**Doğrulama:** 60 test geçiyor (yeni 8), kapsam %94, takım 5 kez art arda geçti; ruff, pip-audit, JS sözdizimi temiz. Tarayıcıda gerçek backend'le: günlük giriş penceresi ve ödül, görevler, sıralama (kürsü + aile rozetleri), aileye katılma ve aile sohbeti, profilde CP teklifini kabul, etkinlik listesi ve detayı; konsolda hata yok.

**Açık kalanlar:** Kişinin "toplam aile katkısı" ayrılınca aileden düşer (şimdiki üyeler sayılıyor; bilinçli). Etkinlik ödülü zamanlayıcıyla değil ilk bakışta dağıtılıyor. Aile/CP mock'ları basitleştirilmiş (kur/teklif mock'ta yok). `backend/app.db.bak` yedeği bir noktada kayboldu; neyin sildiği bulunamadı (içerik yalnızca o sabah oluşturulan örnek veriydi).

## 2026-10-19 — Kayıt (log) sistemi, test kapsamı ölçümü ve eksik testler

**Amaç:** Kullanıcı sordu: "Yeterince testimiz var mı, log tutuyor muyuz?" Cevap: log neredeyse yoktu; testlerin gerçek kapsamı bilinmiyordu.

**Ne yapıldı:**
- `app/core/logs.py`: her HTTP isteğine numara (`X-Request-ID`, yanıt başlığında da), erişim kaydı (`muti.access`: yöntem, yol, sonuç, süre, kullanıcı), güvenlik/para kaydı (`muti.audit`: giriş başarılı/başarısız, refresh token tekrar kullanımı, kayıt, misafir, şifre değişikliği, hesap silme, coin/mağaza/VIP alımı, elmas çevirme, sandık, şikâyet, bütün moderasyon işlemleri). Beklenmedik hata tam dökümüyle kaydedilir; kullanıcıya yalnızca `internal_error` + destek numarası döner. WebSocket oda giriş/çıkışı kaydedilir. Geliştirmede okunabilir satır, canlıda `LOG_JSON=true` ile JSON; `LOG_FILE` ile dönen dosya. İstemciden gelen istek numarası yalnızca güvenli biçimdeyse kabul edilir (sahte kayıt satırı sokulamasın).
- Test kapsamı ölçümü: `pytest-cov` + `.coveragerc`. İlk ölçüm %77 gösterdi ama yanlıştı: SQLAlchemy async (greenlet) ayarı olmadan çalışan satırlar görülmüyordu. Doğru ölçüm %93. CI'a %90 alt sınırı eklendi.
- Kapsamın gösterdiği önemli boşluklara test (`test_gaps.py`): çıkış yapınca refresh token'ın geçersizleşmesi, bilinmeyen token, VIP'te çift istek, sandığın süre dolunca kapanması, şanslı hediyenin gerçek çekilişi. Kayıt testleri (`test_logging.py`): istek numarası, erişim kaydı, parolanın kayda girmediği, para/moderasyon kayıtları, iç ayrıntı sızdırmayan 500.
- Yazarken yakalanan hata: `audit(..., level=...)` hem log seviyesi hem alan adı olabiliyordu; VIP kaydı sessizce kaybolacaktı. Parametre `log_level` yapıldı.

**Doğrulama:** 52 test geçiyor, kapsam %94; takım 5 kez art arda geçti; ruff ve pip-audit temiz; gerçek sunucuda kayıt satırları görüldü (başarısız giriş ve erişim kaydı aynı istek numarasıyla).

**Açık kalanlar:** Kayıtlar bir log servisine gönderilmiyor (canlıda hosting paneli / Loki). Hata izleme servisi (Sentry gibi) yok. Frontend'de hata ekranı istek numarasını henüz göstermiyor.

## 2026-10-19 — Gelir sistemleri (mağaza, VIP, şanslı hediye, hazine sandığı, hediye paketi) ve CI

**Amaç:** CLAUDE.md "D. Hedef Özellikler" 1. grubu (para kazandıran sistemler). Ardından GitHub'a gönderim ve Eva_Agent projesindeki (dal `phase-0-skeleton`) CI'a benzer bir kalite kapısı.

**Ne yapıldı:**
- **Mağaza:** `models/store.py` (`StoreItem`, `UserItem`), `store_service`, `routers/store.py`. Çerçeve (8), giriş efekti (5), sohbet balonu (4); 7/30 gün; tekrar alınca süre kalan sürenin üstüne eklenir; her türden bir eşya takılı. Takılı eşyalar `UserOut.frame / entry_effect / chat_bubble` olarak her yerde (oda yayınları dahil) gelir. Profildeki sabit çerçeve listesi (`content.py avatar_frames`) kaldırıldı, yerine gerçek eşyalar.
- **VIP:** `vip_service` (Gümüş 3.000 / Altın 8.000 / Elmas 20.000 coin, 30 gün; DEMO: coinle, canlıda mağaza aboneliği). Üyelik eşyaları üyelikle biter. Günlük ödül tek komutluk atomik güncellemeyle günde bir kez. `User.vip_expires_at`, `vip_daily_claimed_on`; süresi dolan üyelik `active_vip_level()` ile 0 görünür. Örnek verideki VIP 1-8 değerleri 1-3'e indirildi; ana kullanıcı `muti` VIP değil (demoda VIP alınabilsin).
- **Şanslı hediye:** `Gift.is_lucky`; 3 hediye (Yonca, Kurabiye, Altın Zar). Çarpanı sunucu çeker (`LUCKY_TABLE`, beklenen geri dönüş %77,5; testle korunuyor). Alıcı payı %10. Kazanç aynı transaction'da, odaya `gift:sent` içinde duyurulur; x10 ve üstü büyük şerit.
- **Hazine sandığı:** `treasure_service` (DEMO: bellek içi). Odadaki hediyeler doldurur (hedef 10.000 coin), açılınca 60 sn; havuz %10; kişi başı bir kez, odada olmak şart. Olaylar `room:chest_updated`, `room:chest_claimed`; uçlar `GET/POST /rooms/{id}/chest(/claim)`.
- **Hediye paketleri:** `CoinPackage.title / item_id / item_days / is_one_time`. Başlangıç Paketi (tek seferlik, 7 gün Neon çerçeve), Kraliyet Paketi (30 gün Roket efekti).
- **Frontend:** `#/store`, `#/vip` ekranları; odada koltuk/sohbet çerçevesi, sohbet balonu, giriş efekti şeridi, şanslı etiket ve duyuru, sandık göstergesi; cüzdanda paketler ve Mağaza/VIP kısayolu; profilde "Eşyalar" sekmesi. Mock API aynı metodları sunar.
- **CI:** `.github/workflows/ci.yml` (ruff lint + pytest, pip-audit, JS sözdizimi, gitleaks) ve `.gitleaks.toml`. pip-audit, starlette 0.38.6'da 14 bilinen açık buldu → FastAPI 0.115.0 → 0.148.0 (starlette 1.9.0); testler değişmeden geçti. ruff'ın bulduğu 3 küçük sorun düzeltildi.
- **Testlerdeki ara sıra takılma çözüldü:** WebSocket açılınca kişi odaya hemen eklenmiyor; test o arada sinyal/bildirim gönderirse mesaj düşüyor ve test sonsuza kadar bekliyordu. Testler artık önce katılımı (`chat:history`) ya da `/ws/me` kaydını (`wait_until_registered`) bekliyor.
- `.gitignore`: `*.db.bak` eklendi. Eski veritabanı `backend/app.db.bak` olarak yedeklendi (şema değişti, yeni `app.db` örnek veriyle oluşur).

**Doğrulama:** 44 test geçiyor; tüm takım art arda 10 kez çalıştırıldı, 10'u da geçti. ruff, JS sözdizimi ve pip-audit yerelde temiz. Tarayıcıda (gerçek backend) denendi: mağaza, giriş efekti sekmesi, VIP satın alma (bakiye 12.450 → 9.450), odada balon/çerçeve/sandık açılıp coin kapma, cüzdan paketleri, profil eşyaları; konsolda hata yok. gitleaks yerelde çalıştırılamadı (yalnızca GitHub'da).

**Açık kalanlar:** Hedef özelliklerin 2-4. grupları. Kullanıcının `backend/venv`'i yeni FastAPI'ye güncellendi; başka makinede `pip install -r requirements.txt` gerekir. Tek seferlik paket aynı anda iki farklı istekle alınırsa iki kez verilebilir (demo için kabul edildi; canlıda benzersiz kısıt). Sandık ve VIP günlük ödülü PostgreSQL'de denenmedi.

## 2026-10-19 — Birleşik arama ve rakip araştırması

**Amaç:** Arama kutusu hem odaları hem kişileri arasın, sonuçlar süzülebilsin. TopTop benzeri uygulamalarda olup bizde olmayan özellikler araştırılsın.

**Ne yapıldı:** Keşfet ekranı tek kutu + Tümü / Odalar / Kişiler sekmeleri (`explore.js`); Tümü'de kişilerden 3, odalardan 5 sonuç ve "Tümünü gör". Odalar ID ile de aranabiliyor (`room_service.list_rooms`, mock da). Ana sayfa arama simgesi klavyeyi açıyor (`?focus=1`), "Popüler Yayıncılar → Tümünü Gör" Kişiler sekmesine gidiyor. Araştırma sonucu CLAUDE.md'ye "D. Hedef Özellikler" olarak yazıldı (VIP/soylu, mağaza, şanslı hediye, günlük ödül/görev, sıralamalar, aile, CP, oda PK'si, oyunlar, ajans, admin paneli).

**Doğrulama:** Yeni test `test_room_search_by_title_and_id`; tüm testler geçti (35). Arayüz tarayıcıda denenmedi.

**Açık kalanlar:** Hedef özelliklerden hangisiyle başlanacağı kullanıcıya soruldu (öneri: giriş efekti + çerçeve + mağaza → günlük ödül + sıralama → oda PK'si).

## 2026-10-19 — WebSocket öğrenme dersleri

**Amaç:** Kullanıcı ses sistemine geçmeden önce WebSocket mantığını projeden bağımsız, basit örneklerle öğrenmek istedi.

**Ne yapıldı:** `learning/websocket/` klasörü: `1_echo` (açık kalan hat), `2_broadcast` (odadaki herkese yayın, sunucunun kendiliğinden konuşması), `3_events` (`event`/`payload` biçimi, sunucu otoritesi). Her derste `server.py` + `client.py`, nasıl çalıştırılacağı `README.md`'de. Proje koduna dokunulmadı.

**Doğrulama:** Ders 3 sunucusu iki istemciyle denendi: sohbet herkese gitti, `/hile` ile gönderilen 6-6 ve sahte isim yok sayıldı, bozuk mesajda hata sadece gönderene gitti.

**Açık kalanlar:** Sıradaki dersler: (2) ses sinyalinin (`voice:signal`) WebSocket'te taşınması ve sohbet mesajının projedeki yolu, (3) ses sunucuları (STUN/TURN/LiveKit).

## 2026-10-19 — Gerçek ses (WebRTC) ve eksik temel özellikler

**Amaç:**

- Odada gerçek sesli sohbet. Kullanıcının isteği: ses altyapısı sağlayıcı değiştirilebilir kurulsun. Bugün kullanılan servis yarın açık kaynak bir servisle ya da başka bir sağlayıcıyla değiştirilebilmeli.
- TopTop'ta olup bizde olmayan temel özellikleri eklemek: arama, ayarlar, bildirim merkezi, engelleme ve şikâyet, yayıncı geliri, seviye sistemi.

### Ne yapıldı: Ses

**Mimari: sağlayıcı katmanı.** Oda, koltuk ve yetki kuralları hep bizde. Sesin nasıl taşındığı ise değiştirilebilir bir parça.

- **Backend `app/voice/`:**
  - `base.py`: sözleşme (`VoiceProvider`).
    - `join_info`: istemciye "nasıl bağlanacağını" verir.
    - Kancalar: `sync_publishers` (koltuklar değişince), `remove_participant` (odadan atma), `close_room`.
  - `mesh.py`: tarayıcılar sesi birbirine doğrudan gönderir; bizim sunucu yalnızca bağlantı mesajlarını taşır. Ek sunucu ve ücret yok. Odada ~30 kişiye kadar uygundur.
  - `livekit.py`: açık kaynak (Apache 2.0) medya sunucusu LiveKit için hazır sağlayıcı. Kendi sunucumuza kurulabilir ya da LiveKit Cloud kullanılabilir.
    - Konuşma izni sunucu tarafında açılıp kapanır. Koltuktan inen ya da mikrofonu engellenen kişinin sesini LiveKit keser.
    - **Canlı LiveKit sunucusuyla denenmedi.** Token biçimi testle doğrulandı.
  - `ice.py`: STUN/TURN listesi. TURN parolası coturn'ün "use-auth-secret" yöntemiyle bir saatlik üretiliyor, hiçbir yerde saklanmıyor.
  - Seçim `.env` ile: `VOICE_PROVIDER=mesh|livekit`. Yeni bir sağlayıcı = yeni bir sınıf + `voice/__init__.py`'ye bir satır.
  - Uç: `GET /rooms/{id}/voice` → `{ provider, can_publish, ice_servers | url + token }`.
  - Mesh sinyali: oda WebSocket'inde `voice:signal`. Sunucu biçimi doğrular ve yalnızca odadaki iki kişi arasında, en az biri koltuktaysa iletir; iki dinleyici kendi aralarında ses kanalı açamaz. Gönderen kimliğini sunucu yazar.
- **Frontend `js/voice/`:**
  - `index.js`: sunucunun söylediği sağlayıcının istemcisini yükler. Arayüz: `start / update(seats) / removePeer / close`.
  - `mesh.js`:
    - Kim kime bağlanır: dinleyici → konuşmacılara; konuşmacılar arasında küçük id'li olan bağlantıyı açar.
    - Her bağlantıda iki yönlü tek ses kanalı var. Koltuğa oturunca mikrofon kanala takılıyor, kalkınca çıkarılıyor; bağlantı yeniden kurulmuyor.
    - Aynı anda iki teklif gelirse "perfect negotiation" yöntemi kullanılıyor.
    - Herkes, koltukta olmayan ya da mikrofonu kapalı/engelli görünen birinin sesini kendi tarafında kısıyor. Değiştirilmiş bir istemci kuralı çiğnese bile sesi duyulmuyor.
  - `livekit.js`: LiveKit istemcisi (CDN'den yüklenir).
  - `speaking.js`: "kim konuşuyor" halkası. Sunucudan gelmiyor; tarayıcı duyduğu sesin şiddetinden hesaplıyor.
  - Tarayıcı sesi kullanıcı dokunmadan çalmazsa ilk dokunuşta başlatılıyor.
- `publish_seats` artık önce ses sağlayıcısına "kimler konuşabilir" bildiriyor, sonra koltukları yayınlıyor.

### Ne yapıldı: Temel özellikler

| Özellik | Backend | Frontend |
|---|---|---|
| **Kişi arama** | `GET /users/search?query=`: ad, @kullanıcı adı ya da ID. Engellenenler görünmez | Keşfet'te "Odalar / Kişiler" sekmesi; arama boşken önerilen kişiler |
| **Bildirim merkezi** | `notifications` tablosu. `GET /notifications`, `/notifications/unread-count`, `POST /notifications/read`. Kişi bağlıysa `/ws/me` üzerinden anında `notification:new`. Türler: takip, hediye alındı, seviye atlandı, odada rol verildi | `#/notifications` ekranı; ana sayfadaki zilde okunmamış noktası; yeni bildirimde kısa uyarı |
| **Engelleme** | `user_blocks` tablosu. `PUT/DELETE /users/{id}/block`, `GET /users/me/blocks`. İki yönlü etki: mesaj, hediye ve takip yok; takipler iki yönde kalkar; bildirim gitmez. Hata kodu `user_blocked` (kimin engellediği söylenmez) | Başkasının profil menüsünde Engelle / Engeli kaldır; Ayarlar'da engellenenler listesi |
| **Şikâyet** | `reports` tablosu, `POST /reports` (kullanıcı ya da oda + sebep). Aynı hedefe açık şikâyeti olan tekrar yazamaz | Profil ve oda menüsünde "Şikâyet et" (sebep seçimi + açıklama) |
| **Seviye** | `users.experience` kolonu, `level_service`. Hediyede harcanan her coin 1 XP. Lv.n için 100 × (n−1)² XP. Seviye hediyeyle aynı transaction'da artar ve yalnızca yükselir | Kendi profilinde seviye çubuğu (XP / sonraki seviye) |
| **Yayıncı geliri** | `GET /wallet/income`: bugün, 7 gün, toplam elmas, en çok destek olan 5 kişi. `POST /wallet/exchange`: elmas → coin, tek transaction, idempotency anahtarlı. Oran `DIAMOND_TO_COIN_RATE` (1) | Cüzdanda "Coin / Gelir" sekmeleri: elmas bakiyesi, istatistikler, çevirme formu, destekçiler, elmas geçmişi |
| **Ayarlar** | `POST /auth/change-password`: diğer cihazlar kapanır, bu cihaza yeni token. `DELETE /users/me`: parola onaylı; kişisel bilgiler silinir, takipler kalkar, açtığı odalar kapanır. Para defteri yasal kayıt olarak kalır | `#/settings`: şifre değiştir, engellenenler, çıkış, hesabı sil (onaylı). Profil menüsünden açılır |

### Doğrulama

- `python -m pytest`: **34 test geçti**. 8'i yeni:
  - ses giriş bilgisi ve sinyal iletim kuralları;
  - TURN parolası ve LiveKit token biçimi;
  - kişi arama;
  - engellemenin mesaj, hediye, takip ve aramaya etkisi;
  - şikâyet;
  - hediye → XP, seviye, bildirim, gelir ve elmas çevirme (idempotency dahil);
  - takip ve rol bildirimleri;
  - şifre değiştirme ve hesap silme.
- **Ses tarayıcıda denendi.** İki ayrı sekmede iki ayrı kullanıcı vardı; mikrofon yerine test sesi (440 Hz ton) kullanıldı. Sonuçlar:
  - Dinleyici, koltuktaki oda sahibine bağlandı (`connected`). Sesi aldı, oda sahibinin koltuğunda "konuşuyor" halkası yandı.
  - Oda sahibi mikrofonunu kapatınca halka söndü.
  - Misafir koltuğa oturunca aynı bağlantı yeniden kurulmadan iki yönlü oldu; oda sahibi misafiri duydu.
  - Oda sahibi misafirin mikrofonunu engelleyince oda sahibinin tarafında misafirin sesi kısıldı ve koltukta kırmızı kilit göründü.
- **Yeni ekranlar tarayıcıda görülmedi.** Bu ekranlar: bildirimler, ayarlar, kişi arama, cüzdan "Gelir" sekmesi, profil seviye çubuğu.
  - Sebep: tarayıcı eklentisinin bağlantısı koptu.
  - Yapılan kontroller:
    - Bütün JS dosyalarının sözdizimi kontrol edildi.
    - Her `import` edilen adın gerçekten dışa aktarıldığı ve ekranların çağırdığı her `api` metodunun `httpApi`'de bulunduğu bir betikle kontrol edildi.
    - Çalışan sunucuya bu ekranların çağırdığı uçlar istek atılarak denendi; hepsi 200 döndü.
- `backend/app.db` yeniden oluşturuldu (yeni kolon ve tablolar).

### Açık kalanlar

- Yeni ekranlar (bildirimler, ayarlar, kişi arama, gelir sekmesi, seviye çubuğu) tarayıcıda elle denenmeli.
- Gerçek mikrofonla ve telefondan ses denenmedi. Telefonda mikrofon yalnızca `https` adreste açılır; yerel ağdaki `http://192.168...` adresinde açılmaz. Bu yüzden ses için yayın (https) gerekiyor.
- TURN sunucusu yok: bazı mobil ağlarda ses bağlanmayabilir.
- LiveKit sağlayıcısı canlı sunucuyla denenmedi.
- Bildirimler yalnızca uygulama açıkken anlık; push (APNs/FCM) mobil aşamada `notification_service.notify` içinden tetiklenecek.
- Şikâyetleri inceleyecek yönetim paneli yok.
- Kullanım koşulları ve gizlilik politikası sayfaları yok.
- Hesap silmede kişinin gönderdiği özel mesajlar duruyor (karşı tarafın sohbet geçmişi). Mağaza yayını öncesi gözden geçirilmeli.

## 2026-10-19 — Oda moderasyonu tamamlandı

**Amaç:** Oda yöneticisinin TopTop'taki gibi odayı gerçekten yönetebilmesi. Önceden yalnızca koltuktaki biri atılabiliyordu; koltukta olmayan dinleyiciye ulaşılamıyordu, kimse susturulamıyordu.

### Ne yapıldı

**Roller**

- `room_admins` tablosu yerine **`room_members`** (`room_id`, `user_id`, `role`) geldi. `role`: `admin` ya da `vip`. Rolü olmayan herkes dinleyicidir.
- Rütbe sırası: oda sahibi > yönetici > VIP > dinleyici. Kural aynı: bir işlem yalnızca alt rütbedeki birine yapılır.
- Yönetici atamayı yalnızca oda sahibi yapar. VIP'i oda sahibi ve yöneticiler verir. VIP'in yönetim yetkisi yok; koltuklar davetle açıldığında bile kendisi oturabilir.
- Uç: `PUT /rooms/{id}/roles/{user_id}` `{ role: "admin" | "vip" | "listener" }`. Eski `PUT/DELETE /rooms/{id}/admins/{user_id}` kaldırıldı.
- `RoomOut` alanlarına `vip_ids` ve `free_seating` eklendi; `room:roles_updated` artık `{ admin_ids, vip_ids }` gönderiyor.

**Yeni moderasyon işlemleri (hepsi `moderation_service`, yetki sunucuda)**

| İşlem | Uç | Not |
|---|---|---|
| Dinleyici listesi | `GET /rooms/{id}/members` | Odaya bağlı herkes; rol, koltuk, susturma ve mikrofon durumu ile. Herkes görebilir |
| Mikrofonu kapatma | `PUT/DELETE /rooms/{id}/mic-blocks/{user_id}` | Kişi kendisi açamaz (`mic_blocked`). Koltuktan kalkıp yeniden otursa da sürer. `SeatOut.is_mic_blocked` |
| Sohbette susturma | `PUT /rooms/{id}/chat-mutes/{user_id}` `{ minutes: 5/30/60/1440 }`, `DELETE` ile kaldırma | Susturulan yazınca `chat_muted` hatası alır. Yayın: `room:chat_muted` |
| Mesaj silme | `DELETE /rooms/{id}/messages/{message_id}` | Kendi mesajını herkes, başkasınınkini üst rütbedeki yönetici siler. Yayın: `chat:message_deleted` |
| Koltuğa davet | `POST /rooms/{id}/seat-invites/{user_id}` | Yalnızca davet edilene `room:seat_invite` gider. 60 sn geçerli, tek kullanımlık. Dolu koltuğu denemek daveti harcamaz |
| Oda ayarları | `PATCH /rooms/{id}` | Ad, kategori, duyuru, kapak (hazır listeden), `free_seating`. Yayın: `room:updated` |
| Odayı kapatma | `DELETE /rooms/{id}` | Yalnızca oda sahibi. Satır silinmez (`is_active = false`); herkes 4404 koduyla çıkarılır. Yayın: `room:closed` |

- **Koltuk kuralı (`rooms.free_seating`):** kapalıysa koltuğa kendisi yalnızca oda sahibi, yönetici ve VIP oturur; diğerleri davetle (`seat_requires_invite`).

**Sohbet**

- Her mesajın artık sunucunun ürettiği bir `id`'si ve `created_at`'i var (silinebilsin diye).
- Odanın son 50 mesajı canlı depoda tutuluyor. Odaya giren kişiye yalnızca kendisine `chat:history` gönderiliyor; sohbetin ortasına boş ekranla düşmüyor.
- Odadan tamamen çıkan kişi için `room:user_left { user_id }` yayınlanıyor (sesli görüşmede bağlantıyı kapatmak için de gerekli).

**Canlı durum deposu (`realtime/state.py`)**

- Sözleşmeye eklenenler: `seat_index_of`, `set_mic_blocked` / `mic_blocked_ids`, `mute_chat` / `chat_mute_remaining`, `grant_seat_invite` / `consume_seat_invite`, `append_chat` / `recent_chat` / `remove_chat`, `listener_ids`, `is_in_room`, `drop_room`.
- Süreli kayıtlar (atma yasağı, sohbet susturması, koltuk daveti) tek bir yapıda tutuluyor. Redis'te her biri süreli anahtar olacak. Son mesajlar Redis'te `RPUSH` + `LTRIM` olacak.
- `RoomHub`'a `send_to_user` (odadaki tek kişiye) ve `disconnect_room` (herkesi çıkar) eklendi.

**Frontend (`screens/room.js`)**

- Üstteki avatar grubuna dokununca **Odadakiler** listesi açılıyor. Birine dokununca kişi paneli açılıyor.
- Kişi panelinde yalnızca yetkimiz olan işlemler görünüyor: koltuğa davet et, koltuktan indir, mikrofonunu kapat / engeli kaldır, sohbette sustur (süre seçimi) / susturmayı kaldır, VIP yap / al, yönetici yap / al (yalnızca oda sahibi), odadan at.
- Sohbetteki bir mesaja dokununca: kendi mesajını ya da yetki varsa başkasınınkini silme.
- Koltuğa davet gelince "Koltuğa otur" paneli çıkıyor; ilk boş koltuğa oturtuyor.
- Menüde (⋮) "Oda ayarları" (yöneticiler) ve "Odayı kapat" (onaylı, yalnızca oda sahibi).
- Koltukta ve sohbette rol etiketleri (Oda Sahibi / Yönetici / VIP). Mikrofonu engellenen koltukta kırmızı kilit simgesi.
- `api.js`: yeni metodlar hem `httpApi` hem `mockApi`'de (mock sadeleştirilmiş).

### Doğrulama

- `python -m pytest`: **26 test geçti** (3'ü yeni: mikrofon engeli + susturma + mesaj silme + son mesajlar; dinleyici listesi + davetle koltuk; oda ayarları + kapatma). Eski moderasyon testi yeni rol ucuna göre güncellendi.
- Tarayıcıda (oda sahibi `muti` + ayrı bir misafir bağlantısı) denendi:
  - Dinleyici listesi açıldı.
  - Kişi panelindeki işlemler göründü.
  - Sohbette 5 dk susturma: misafirin mesajı `chat_muted` ile reddedildi.
  - Mesaj silme çalıştı.
  - Oda ayarlarından ad ve duyuru değişti, ekrana anında yansıdı.

### Açık kalanlar

- **Veritabanı şeması değişti** (`rooms.free_seating` kolonu, `room_members` tablosu). Migration aracı (Alembic) olmadığı için eski `backend/app.db` silindi; açılışta örnek veriyle yeniden oluştu. Eski veritabanında açılmaya çalışılırsa hata verir; çözümü dosyayı silmek.
- Mikrofon engelini şimdilik istemci uyguluyor. Sesi sunucu tarafında kesmek SFU'lu ses sağlayıcısıyla mümkün olacak (WebRTC aşaması).
- Koltuğa davet paneli tarayıcıda elle denenmedi; davet akışını backend testi kapsıyor.
- Uygulama geneli yönetim (kullanıcı banlama, şikâyet inceleme) yok.

## 2026-10-18 — GitHub'a gönderim ve yarının planı

**Amaç:** Kodu GitHub'a koymak ve müşteri demosu için yol haritasını belirlemek.

### Ne yapıldı

- **GitHub:** kullanıcı private `Muti` reposunu açtı; `main` dalı `https://github.com/tahayasinakbay460-spec/Muti.git` adresine gönderildi.
- **Geçmiş temizlendi:** kullanıcı GitHub'da Claude simgesini görmek istemediği için, `Co-Authored-By: Claude` satırı taşıyan ilk 3 commit tek bir temiz başlangıç commit'inde birleştirildi ("Initial commit: FastAPI backend and mobile-first web demo"). Kod birebir aynı kaldı; günün 6 commit'i üstüne dizildi.
  - Eski geçmiş yerelde `backup-before-rewrite` dalında duruyor, GitHub'a gönderilmedi. Gerek kalmayınca `git branch -D backup-before-rewrite` ile silinebilir.
- **`auth.py`:** kullanıcının `routers/auth.py` içindeki kendi notu ayrı bir commit olarak eklendi. Bundan sonra kullanıcının koda bıraktığı notlar da normal şekilde commit'lenir.
- **Müşteri demosu kararları:** bu hafta canlı demo yapılacak. Ücretli hosting onaylandı; plan "Şu an neredeyiz" bölümünde.

### Doğrulama

- GitHub'daki `main`, yereldeki `main` ile aynı.
- Hiçbir commit mesajında Claude geçmiyor.
- `.env`, `app.db` ve test yardımcısı `_shot.html` repoya girmedi.

### Açık kalanlar

- Müşteri görüşmesinin günü bilinmiyor.
- Hosting sağlayıcısı henüz seçilmedi.

## 2026-10-18 — Rulet oyunu ve hediye animasyonları

**Amaç:** Odada zar dışında, herkesin aynı anda katıldığı gerçek bir çok oyunculu oyun olsun. Hediyeler değerine göre farklı büyüklükte animasyonla görünsün.

### Ne yapıldı

**Backend: Rulet (`realtime/games.py`, yeni)**

- **Akış:**
  - Odadaki biri turu başlatır (`game:roulette_start`); herkese `game:roulette_started` gider.
  - 10 saniye içinde herkes renk seçer (`game:roulette_bet` → `game:roulette_bet_placed`). Seçim süre içinde değiştirilebilir.
  - Süre bitince **sunucu** `secrets` ile 0-36 arası bir sayı çeker. Rengi bilenler kazanır: `game:roulette_result` `{ number, color, winners, player_count }`.
- **Kurallar:** odada aynı anda tek tur olur (`roulette_running`). Tur yokken seçim yapılamaz (`no_active_round`). Geçersiz renk reddedilir (`invalid_color`). Bağlantı başına 5 saniyede en fazla 5 işlem.
- **Coin bahsi yok**, oyun yalnızca eğlence. Paralı olursa `wallet_service` üzerinden yapılmalı (dosyada not var).
- **DEMO KISAYOLU:** tur durumu bellekte, süre `asyncio` zamanlayıcısıyla bitiyor. Çok sunucuda Redis + tek bitirici gerekir.
- `room_socket.py` yeni olayları `games.roulette`'a yönlendiriyor; olay adları `events.py`'de.
- 1 yeni test: tur başlatma, çift başlatma, geçersiz renk, seçim, sonucun ve kazananın sunucuda hesaplanması. Testte süre 0.3 sn'ye indiriliyor.

**Frontend**

- **Oyun paneli (`screens/room.js`):** "Rulet | Zar" sekmeleri.
  - Rulet sekmesinde: tur sürerken dönen çark, geri sayım, Kırmızı/Siyah/Yeşil düğmeleri, seçim yapanların avatarları (seçtikleri renkte halka). Sonuçta çarkın ortasında sayı ve renk görünüyor.
  - Rulet durumu panel kapalıyken de tutuluyor.
  - Sohbete "X rulet turu başlattı … [Katıl]" ve sonuç satırı düşüyor. Kazanana "🎉 Rulette kazandın!" bildirimi çıkıyor.
  - Eski "Yakında" oyun kutuları kaldırıldı.
- **Hediye animasyonları (toplam değer = fiyat × adet):**
  - 99'un altı: sağ alttan yukarı süzülen emojiler.
  - 99-998: ortada patlayan emoji ve isim şeridi (eski animasyon).
  - 999 ve üstü: tam ekran parıltı, konfeti, üstten kayan duyuru şeridi ve dev emoji. Büyük animasyonlar sıraya alınıyor, üst üste binmiyor. Büyük hediyede hediye paneli kapanıyor ki animasyon görünsün.
  - **Kombo:** aynı kişi aynı hediyeyi aynı kişiye 4 sn içinde tekrar gönderirse hediye akışında tek satırda sayaç artıyor (x3, altın renk).
- **`realtime.js`:** mock kanalı ruleti de taklit ediyor.
- **`screens/home.js`:** "Rulet" kartı artık "Yakında" demiyor; oyun odalarına götürüp nasıl oynanacağını söylüyor.

### Doğrulama

- Backend testleri 23/23 geçti.
- Tarayıcıda gerçek zamanlı denendi. Headless Chrome DevTools Protocol ile sürüldü; önceki ekran görüntüsü yöntemi saati hızlandırdığı için WebSocket akışlarında yanıltıcıydı.
  - Rulet turu başlatıldı, Kırmızı seçildi, sonuç "5 Kırmızı" geldi ve kazanma bildirimi çıktı.
  - Spor Araba (999) ile tam ekran animasyon görüldü.
  - 3 kez art arda gönderilen Gül ile süzülen emojiler ve x3 kombo görüldü.
- Denemede bulunup düzeltilen iki CSS hatası:
  - Konfeti kutusu ızgarada yer kaplayıp dev emojiyi itiyordu.
  - Emoji animasyonu yalnızca son karede `opacity` tanımladığı için baştan sona soluyordu.

### Açık kalanlar

- Odaya tur ortasında giren kişi o turu görmüyor; bir sonraki turdan itibaren görüyor (sunucu "şu an süren tur" bilgisini katılanlara göndermiyor).
- Bilardo, 101 Okey ve Candy hâlâ yok.
- Denemeler için demo veritabanında birkaç misafir hesabı, demo coin alımları ve hediye kayıtları oluştu (`app.db` silinirse sıfırlanır).

## 2026-10-18 — Özel mesajlarda anlık bildirim

**Amaç:** Karşı tarafın mesajı sohbet yeniden açılınca değil, anında görünsün. Uygulamanın başka bir ekranındayken de yeni mesaj haber verilsin.

### Ne yapıldı

**Backend**

- **Kişiye özel WebSocket `/ws/me?token=`** (`realtime/user_socket.py`): kullanıcı giriş yapmış olduğu sürece açık kalan hat.
  - İstemci yalnızca `ping` gönderir; sunucu bununla kişiyi çevrimiçi sayar. Başka olaylar `unknown_event` ile reddedilir.
  - Token geçersizse `4401` ile kapanır.
- **`realtime/hub.py`:** yeni `UserHub` (kullanıcı → bağlantıları). Bir kişi birden fazla sekme/cihazdan bağlıysa hepsine gider. Gönderme yardımcısı (`_send`) iki hub için ortak.
- **`message_service.send_message`:** mesaj kaydedildikten sonra karşı tarafa ve gönderenin diğer bağlantılarına `message:new` itiliyor: `{ conversation_id, sender, message }`. Her iki taraf `from_me` alanını kendi gözünden görür.
- **Yeni uçlar:**
  - `GET /conversations/unread-count`: toplam okunmamış (alt çubuk rozeti).
  - `POST /conversations/{id}/read`: sohbet açıkken gelen mesajı okundu sayar. Başkasının sohbetinde 404 döner.
- 2 yeni test: mesajın alıcıya itilmesi ve okunmamış sayacı; geçersiz token.

**Frontend**

- **`realtime.js`:** oda kanalı genel bir `WebSocketChannel(path)` sınıfına dönüştü (yeniden bağlanma mantığı ortak). `connectUser()` `/ws/me` kanalını açıyor ve 2 dakikada bir `ping` atıyor. Kanallara `off` eklendi.
- **`inbox.js` (yeni):** kişiye özel kanalın tek sahibi.
  - Giriş yapılıyken açık, giriş ekranında kapalı (`app.js`).
  - Alt çubukta "Mesajlar" sekmesine kırmızı okunmamış rozeti koyuyor.
  - Başka bir ekrandayken "💬 Merve: …" bildirimi gösteriyor.
  - Ekranlar `onInbox(event, handler)` ile abone olup temizlikte bırakıyor.
- **`screens/messages.js`:**
  - Liste ekranı yeni mesajda kendini tazeliyor.
  - Sohbet ekranında gelen mesaj anında ekleniyor ve okundu sayılıyor; o sohbet için bildirim çıkmıyor.
  - Aynı mesaj hem POST cevabı hem kanal üzerinden gelebildiği için `data-id` ile iki kez basılmıyor.

### Doğrulama

- Backend testleri 22/22 geçti.
- Headless Chrome ile, "muti" olarak açık sayfaya "merve" hesabından gerçek API ile mesaj gönderildi:
  - Ana sayfada "Mesajlar" sekmesine `1` rozeti geldi.
  - Cüzdan ekranında "💬 Merve: Neredesin? 😊" bildirimi çıktı.
  - Sohbet açıkken mesaj sayfa yenilenmeden eklendi; okunmamış sayacı 0 kaldı.

### Açık kalanlar

- Test sırasında Merve'den muti'ye giden 3 deneme mesajı demo veritabanında kaldı (`app.db` silinirse örnek veri sıfırlanır).
- "Yazıyor..." göstergesi ve okundu bilgisi (✓✓) yok.
- Uygulama kapalıyken bildirim (push notification) yok; mobil aşamanın işi.
- Rozet her ekran değişiminde sunucudan tazeleniyor (ekran başına bir küçük istek).

## 2026-10-18 — Oda rolleri ve moderasyon

**Amaç:** Odalarda oda sahibi dışında yönetici olabilsin; oda sahibi ve yöneticiler koltukları ve kişileri yönetebilsin. Bütün yetki kontrolleri sunucuda.

### Roller

- **Sıralama:** `host` (oda sahibi, `rooms.host_id`) > `admin` (oda sahibinin atadığı yönetici) > `listener` (diğer herkes; koltukta oturan da yetki bakımından listener).
- **Kural:** bir işlem ancak kendinden alt rütbedeki birine yapılabilir.
  - Yönetici, oda sahibine ya da başka bir yöneticiye dokunamaz (`target_outranks_you`).
  - Kimse kendine moderasyon işlemi yapamaz.

### Ne yapıldı

**Backend**

- **Yeni tablo `room_admins`** (`RoomAdmin`, `models/room.py`). `RoomOut.admin_ids` ile dönüyor; `present_rooms` içinde tek sorguyla hesaplanıyor.
- **Yeni servis `services/moderation_service.py`:** `get_role`, `set_admin`, `set_seat_lock`, `remove_from_seat`, `kick_from_room`.
- **Yeni uçlar (`routers/rooms.py`):**
  - `PUT` / `DELETE /rooms/{id}/admins/{user_id}`: yönetici yap / yöneticiliği al. Yalnızca oda sahibi.
  - `PUT` / `DELETE /rooms/{id}/seats/{index}/lock`: koltuğu kilitle / aç. Dolu koltuk kilitlenince oturan kişi indirilir (yetki yetiyorsa).
  - `DELETE /rooms/{id}/seats/{index}/user`: koltuktan indir; kişi dinleyici olarak odada kalır.
  - `POST /rooms/{id}/kicks/{user_id}`: odadan at.
- **Odadan atma akışı:**
  - Koltuk boşalır ve odaya `room:user_kicked` yayınlanır.
  - Atılan kişinin bütün WebSocket bağlantıları `4403` koduyla kapatılır.
  - Kişi 10 dakika boyunca odaya bağlanamaz; REST ile koltuğa da oturamaz (`room_banned`).
- **`realtime/state.py`:** sözleşmeye `clear_seat`, `set_seat_locked`, `ban_from_room`, `is_banned` eklendi. Yasaklar bellek içinde, süreli; Redis'te süreli anahtar olacak.
- **`realtime/hub.py`:** bağlantılar artık sahibiyle birlikte tutuluyor (`dict[WebSocket, user_id]`). `disconnect_user` bir kişinin odadaki bağlantılarını kapatıyor.
- **`realtime/events.py`:** `room:roles_updated`, `room:user_kicked` eklendi. WebSocket kapanış kodları (`4401`, `4403`, `4404`) buraya taşındı.
- **`room_socket.py`:** bağlanırken yasak kontrolü yapılıyor. Sunucu bağlantıyı kapattığında oluşan `RuntimeError` yakalanıyor.
- **İsim değişikliği:** `room_service._get_room_row` → `get_room_row` (artık iki servis kullanıyor).
- 2 yeni test: rol/koltuk kuralları; atılan kişinin bağlantısının kapanması ve yasak.

**Frontend**

- **`screens/room.js`:**
  - Koltuk altında "Oda Sahibi" (turuncu) ve "Yönetici" (mor) etiketi.
  - Moderatör boş bir koltuğa dokununca "Koltuğa otur / Koltuğu kilitle", kilitli koltuğa dokununca "Kilidi aç" paneli açılıyor.
  - Başkasının koltuğuna dokununca kullanıcı panelinde moderasyon bölümü var: Koltuktan indir, Yönetici yap / Yöneticilikten al (yalnızca oda sahibi), Odadan at. Yalnızca yetki yeten kişilerde görünüyor.
  - `room:roles_updated` ve `room:user_kicked` dinleniyor. Atılan kullanıcı ana sayfaya dönüyor ve "Bu odadan çıkarıldın" bildirimini görüyor.
- **`realtime.js`:** `4403` ile kapanan bağlantı yeniden bağlanmayı denemiyor, `room_banned` hatası veriyor.
- **`api.js`:** `setRoomAdmin`, `setSeatLock`, `removeFromSeat`, `kickFromRoom`. Mock sürümü sadeleştirilmiş yetki kontrolüyle.

### Doğrulama

- Backend testleri 20/20 geçti.
- Headless Chrome ile "Naz" (Gece Muhabbeti'nin sahibi) olarak denendi:
  - Kullanıcı panelinde moderasyon düğmeleri göründü.
  - "Yönetici yap" sonrası koltukta "Yönetici" etiketi çıktı.
  - Boş koltuk kilitlendi.
  - Denemeden sonra yöneticilik ve kilit API ile geri alındı.
- Odadan atma tarayıcıda değil, testte uçtan uca denendi (WebSocket kapanışı + yasak).

### Açık kalanlar

- Odaya özel `vip` rolü yok.
- Koltukta olmayan dinleyicileri listeleyen ekran yok; bu yüzden onlar arayüzden atılamıyor (uç hazır).
- "Mikrofonunu kapat" (zorla susturma) yok; kişi kendi mikrofonunu yine açabileceği için şimdilik eklenmedi.
- Yasak listesi bellek içinde: sunucu yeniden başlarsa yasaklar sıfırlanır.

## 2026-10-18 — Profili Düzenle ve Oda Takip Et

**Amaç:** Arayüzde olup arkasında backend olmayan iki özelliği çalışır hale getirmek: profil sayfasındaki "Profili Düzenle" ve oda başlığındaki "Takip Et".

### Ne yapıldı

**Backend**

- **`PATCH /api/v1/users/me`** (`ProfileUpdateRequest`): görünen ad, hakkımda, yaş, şehir, avatar ve kapak.
  - PATCH olduğu için yalnızca gönderilen alanlar değişir. Servis `model_fields_set` ile "alan gönderilmedi" ile "null gönderildi" durumlarını ayırır.
  - Kurallar: ad boş olamaz (1-40), yaş 13-99, hakkımda en çok 300, şehir en çok 60 karakter. Boşluklar kırpılır.
  - Avatar ve kapak yalnızca `demo/content.py` içindeki hazır listeden seçilebilir; dışarıdan rastgele bir adres yazılamaz (`invalid_avatar`, `invalid_cover`).
- **`GET /api/v1/users/me/media-options`:** seçilebilecek hazır görseller.
- **Yeni tablo `room_follows`** (`RoomFollow`, `models/room.py`): `(user_id, room_id)` birincil anahtar.
  - `create_all` yeni tabloyu mevcut `app.db` içinde de kendiliğinden oluşturur; eski tablolarda kolon değişmedi.
- **`POST /api/v1/rooms/{id}/follow`:** takip et / bırak. Kullanıcı takibiyle aynı kalıpta: önce silmeyi dener; aynı anda gelen çift tıklama `IntegrityError` ile yakalanır.
- **`GET /api/v1/rooms/followed`:** takip edilen açık odalar, en son takip edilen en üstte.
- **`RoomOut.is_following`:** bakan kişiye göre dolar. `present_rooms` içinde tek sorguyla hesaplanır; herkese giden yayınlarda `false` kalır.
- 2 yeni test eklendi: profil güncelleme kuralları ve oda takibi.

**Frontend**

- **`screens/edit-profile.js`** (yeni): alttan açılan panel. Yatay kaydırılan avatar ve kapak seçici (seçili olan ortaya kaydırılır), ad, hakkımda, yaş, şehir. Yalnızca değişen alanlar gönderilir; kaydedince profil ekranı yeniden çizilir.
- **`screens/room.js`:** "Takip Et" düğmesi artık API'ye bağlı. Açılışta `room.is_following` ile doğru durumda geliyor.
- **`screens/following.js`** (yeni, `#/following`): ana sayfadaki "Takip" sekmesi buraya gidiyor. Takip edilen oda yoksa açıklama ve "Odaları keşfet" düğmesi gösteriliyor.
- **`api.js`:** `updateProfile`, `getMediaOptions`, `toggleRoomFollow`, `listFollowedRooms`. Hem `httpApi` hem `mockApi` içinde var.
- **`app.css`:** `textarea`, iki kolonlu form satırı ve görsel seçici stilleri.

### Doğrulama

- Backend testleri 18/18 geçti.
- Headless Chrome ile gerçek backend'e karşı elle denendi:
  - Profili Düzenle paneli açıldı.
  - Avatar seçilip kaydedildi; profil yeni avatarla yeniden çizildi.
  - Odada "Takip Et" düğmesi "Takipte" oldu.
  - `#/following` takip edilen odayı listeledi.
- Denemede değişen demo verisi API ile eski haline döndürüldü.

### Açık kalanlar

- `USE_MOCK = true` modu tarayıcıda denenmedi; yalnızca sözdizimi kontrol edildi.
- Oda takip sayısı (kaç kişi takip ediyor) tutulmuyor ve gösterilmiyor.
- Takip edilen oda canlıya geçince bildirim yok.

## 2026-10-18 — Ana sayfa referans görsele göre yeniden tasarlandı

**Amaç:** Ana sayfa, kullanıcının paylaştığı TopTop benzeri ekran görüntüsüne benzesin. İlk denemede yalnızca bölümler eklendi ve düzen görsele benzemedi; ikinci denemede ekran görüntüsü alınarak görselle karşılaştırıldı.

### Ne yapıldı

- **`screens/home.js`** baştan yazıldı. Yukarıdan aşağıya:
  - Üst çubuk: logo, arama, bildirim, coin.
  - Üst sekmeler: Keşfet, Odalar, Oyunlar, Etkinlik, Takip.
  - Banner: yanda sonraki slaytın ucu görünüyor; başlığın son satırı pembe vurgulu.
  - 5 hızlı kategori.
  - "Sana Özel Öne Çıkan Odalar": yatay şerit, ekrana 3 kart sığıyor.
  - Oyunlar: 4 kare kart.
  - Popüler Yayıncılar: önce canlı odası olan ev sahipleri, sonra önerilen kişiler. Kullanıcının kendisi hariç; yalnızca ilk kişide taç ve CANLI etiketi var.
  - Haftanın Yıldızları ve Şu An Aktif.
- **Alt çubuk (`app.js`):** Keşfet sekmesi kalktı (aramadan ve "Odalar" sekmesinden açılıyor); yerine Cüzdan geldi. Cüzdan ekranının geri düğmesi kaldırıldı.
- **`css/app.css`:** ana sayfa bloğu yenilendi. Çok renkli logo harfi, altın "+" eklendi. Kullanılmayan `room-card`, `room-grid` ve `person` stilleri ile `roomCard` bileşeni silindi.
- **Banner metinleri:** `demo/content.py` ve `mock-data.js` içinde güncellendi ("Sesin, Sohbetin, Oyunların Muti'de!").
- **Marka adı:** `APP_NAME` `MUTI` yerine `Muti` oldu.
- Etkinlik, Takip, 81 İl Odası, VIP Odalar ve oyun kartları henüz "Yakında" bildirimi gösteriyor.

### Doğrulama

- Headless Chrome ile 390 px telefon genişliğinde ekran görüntüsü alındı ve referans görselle karşılaştırıldı.
- Backend testleri 16/16 geçti.

### Açık kalanlar

- Görseldeki insan fotoğrafları yok. Kartlar oda kapağını, avatarlar 128 px `randomuser` görsellerini kullanıyor; kendi görsellerimiz gelince düzelecek.
- Oyun kartları emoji ile çizildi, gerçek oyun görseli yok.

## 2026-10-14 — Oda listesi akışı kod okuma turu

**Amaç:** Kod değişikliği yok; kullanıcı `GET /rooms` akışını frontend'den veritabanı ve bellek deposuna kadar anlamak istedi.

### Konuşulanlar

- **Frontend:** `home.js` ve `explore.js` `api.listRooms` çağırıyor; `api.js` URL'yi kurup `Bearer` başlığını ekliyor. `limit`/`offset` gönderilmiyor.
- **Router (`rooms.py`):** `CurrentUserId` ve `DbSession` bağımlılıkları; `category`, `query`, `limit` (1-50), `offset` (≥0) URL'den okunuyor.
- **Servis (`list_rooms`):** aktif odalar, kategori süzmesi (`for_you` = hepsi), `ILIKE` ile arama (`%` ve `_` kaçırılıyor), `id DESC`, `limit`/`offset`.
- **`present_rooms`:** odaları `ensure_room` ile bellekte hazırlıyor; `get_seats`, `listener_counts`, `room_ranks` ile canlı bilgiyi alıyor; sahip ve koltuktaki kullanıcı id'lerini toplayıp tek sorguda `load_users_out` çağırıyor; oda başına `RoomOut` kuruyor.
- **`state.py`:** `ensure_room` yoksa boş koltuk listesi oluşturur. `get_seats` kopya döndürür. `listener_counts` kişi sayısını (`len`) verir. `room_ranks` tüm odaları kişi sayısına göre sıralayıp konum verir (demo kısayolu).
- **`viewer_id`:** isteği atan kişi. Oda listesinin kendisini değiştirmez; yalnızca kullanıcıya özel alanlar için (`user_service.present_users`, `is_me`, takip durumu) kullanılır.
- **`dict` içinde `dict`:** `_listeners` = `{oda: {kullanıcı: bağlantı_sayısı}}`; kişi sayısı iç sözlüğün anahtar sayısıdır.
- **`Annotated` / `Depends` / `Query`:** `Annotated` tipin yanına not iliştirir, FastAPI notu okur; `Depends` değeri bir fonksiyondan alır; `Query`, `Path`, `Header`, `Body` değerin istekte hangi bölgeden geleceğini söyler.

### Doğrulama

Kod değişmedi, test çalıştırılmadı. Tamamen kavramsal/öğretici bir oturum.

### Açık kalanlar

- `user_service.load_users_out` ve `present_users` içi okunmadı.
- `schemas/room.py` (`RoomOut`, `SeatOut`) okunmadı.
- `list_rooms`'un SQL kısmı özetle geçildi, satır satır değil.
- Frontend `limit`/`offset` göndermiyor; sayfalama arayüzü yok, ilk 30 oda görünüyor.

---

## 2026-10-13 — Kimlik doğrulama (JWT + refresh token) kod okuma turu

**Amaç:** Kod değişikliği yok; kullanıcı `backend/app/core/security.py`, `app/core/deps.py` ve `app/services/auth_service.py` dosyalarındaki JWT/refresh token mekanizmasını, masaüstündeki ayrı bir proje olan `EVA` (`EVA/backend/app/core/auth.py`, `python-jose`, tek token, 7 gün) ile karşılaştırarak öğrenmek istedi.

### Konuşulanlar

- **Eva vs TopTop:** Eva tek JWT (7 gün, iptal edilemez) kullanıyor; TopTop access (JWT, 15 dk, stateless) + refresh (rastgele string, 30 gün, DB'de hash'li, rotation + reuse detection) ayrımını kullanıyor. Eva `python-jose`, TopTop `PyJWT`.
- **JWT mekaniği:** `encode`/`decode`'un ne yaptığı (header.payload.signature, base64url + HMAC-SHA256), `exp`/`iat`/`type` alanlarının anlamı, imza doğrulamasının nasıl çalıştığı, payload'ın şifreli değil sadece kodlanmış olduğu (secret_key olmadan okunabilir) — canlı Python örnekleriyle ve PyJWT'nin kendi kaynağına (`api_jwt.py`, `api_jws.py`) bakılarak gösterildi.
- **bcrypt vs JWT:** ikisinin tamamen ayrı kütüphaneler olduğu, `hash_password`'ün JWT ile ilgisi olmadığı; `_DUMMY_PASSWORD_HASH`'in neden var olduğu (timing attack'e karşı sabit süreli reddetme).
- **`auth_service.py` akışı:** `_issue_tokens`'ı kimin çağırdığı (register/login/login_as_guest/refresh), `db.commit()` vs `db.flush()` farkı, `User.id`'nin flush anında DB tarafından üretilmesi, `register()`'daki ön kontrol ile `_create_user`'daki `flush`+`IntegrityError` kontrolünün neden ikisinin de gerekli olduğu (race condition), `db.refresh(user)`'ın "refresh token" ile ilgisiz bir ORM metodu olduğu.
- **Çoklu cihaz / `refresh()`:** `refresh_tokens` tablosunda `user_id`'nin unique olmadığı (bir kullanıcı → çok satır), `token_hash`'in unique olduğu; `refresh()`'in satır satır ne yaptığı (rotation, `WHERE revoked_at IS NULL` ile yarış durumu engeli, reuse tespitinde `_revoke_all`); refresh token süresinin "sliding window" olduğu (her kullanımda +30 gün yenilendiği için aktif kullanıcıda pratikte hiç bitmediği).
- Dependency injection: `Depends(get_db)`'nin yalnızca router'ın kendi imzasında bir kez çağrıldığı, alt fonksiyonlardaki `db: AsyncSession` tipinin sadece "bana zaten açılmış bir session ver" anlamına geldiği.

### Doğrulama

Kod değişmedi, test çalıştırılmadı. Tamamen kavramsal/öğretici bir oturum.

### Açık kalanlar

Yok — bir önceki kayıttaki "henüz elle denenmeyenler" ve "eksik özellikler" listeleri hâlâ geçerli (bkz. "Şu an neredeyiz").

---

## 2026-10-10 — Telefondan (aynı Wi-Fi) erişim

**Amaç:** Demoyu telefonun tarayıcısından açabilmek. Backend yalnızca `127.0.0.1` adresini dinlediği için telefondan ulaşılamıyordu.

### Ne yapıldı

- **`core/config.py`:** `HOST` ve `PORT` ayarı eklendi (varsayılan `127.0.0.1:8000`). `cors_lan_origin_regex` ile yerel ağ adreslerinden (192.168.x.x, 10.x.x.x, 172.16-31.x.x, port 5500) açılan frontend'e izin veriliyor.
- **`main.py`:** sunucu `settings.host` adresinde açılıyor. Yerel ağ CORS izni yalnızca geliştirmede geçerli, canlıda kapalı.
- **`backend/.env`:** `HOST=0.0.0.0` eklendi (bu bilgisayarda telefondan erişim açık). `.env.example` varsayılanı `127.0.0.1`.

### Nasıl kullanılır

Telefonda `http://<bilgisayarın IP'si>:5500` açılır. Frontend, backend adresini sayfanın açıldığı adresten türetir; ayrıca ayar gerekmez.

### Doğrulama

Testler 16/16 geçti. **Telefondan elle denenmedi.**

---

## 2026-10-09 — Kullanılmayan dosyalar silindi, frontend backend'e bağlandı

**Amaç:** Depoyu sadeleştirmek ve web demoyu sahte veri yerine gerçek API + WebSocket ile çalıştırmak.

### Silinenler

| Silinen | Neydi | Geri getirilebilir mi |
|---|---|---|
| `frontend/legacy/` | Eski Tailwind prototipi | Evet, git geçmişinde |
| `frontend/admin.html` | Kaldırılmış eski uçlara bağlı admin sayfası | Evet, git geçmişinde |
| `backend/toptop.db` | Eski prototipin veritabanı (12 test kullanıcısı, 0 işlem) | Hayır, git'te yoktu |
| `backend/env` | Tek satırlık boş ayar dosyası | Hayır, git'te yoktu |
| `backend/.pytest_cache/` | Test önbelleği | Kendiliğinden yeniden oluşur |

`mock-data.js` ve `mockApi` **silinmedi**: `USE_MOCK = true` ile backend olmadan demo göstermek hâlâ mümkün.

### Ne yapıldı

**Ayarlar — `js/config.js`**

- `USE_MOCK = false`.
- Backend adresi sayfanın açıldığı ada göre seçiliyor (`127.0.0.1` ya da `localhost`); ikisi de CORS listesinde.
- Görseli olmayan kullanıcı için `DEFAULT_AVATAR_URL` / `DEFAULT_COVER_URL`.

**Giriş ve token — `js/api.js`**

- 401 gelince `/auth/refresh` ile token yenilenir ve istek bir kez tekrarlanır.
- Aynı anda gelen 401'ler tek yenileme isteğini bekler (refresh token tek kullanımlık olduğu için).
- Yenilenemezse token'lar silinir ve `#/auth` açılır.
- Çıkış, sunucudaki oturumu da kapatır.
- Backend kapalıysa "Sunucuya ulaşılamıyor" hatası gösterilir.

**Para harcayan istekler — `js/api.js`**

- `sendGift` ve `purchaseCoins` `Idempotency-Key` gönderiyor. Bağlantı kopup istek iki kez gitse bile bakiye bir kez düşer.

**Oda kanalı — `js/realtime.js`**

- Bağlantı açılmadan gönderilenler kuyruğa alınır.
- Bağlantı kopunca yeniden bağlanır (en fazla 5 deneme). `4401` kapanış kodunda önce token yenilenir.
- İstemci artık yalnızca `chat:message { text }` ve `game:dice_rolled {}` gönderiyor.

**Oda ekranı — `js/screens/room.js`**

- Zar sonucu istemcide üretilmiyor; `game:dice_rolled` event'inden gösteriliyor.
- Koltuklar `room:seats_updated` ile güncelleniyor.
- Hediye animasyonu sunucunun `gift:sent` yayınından geliyor.
- Sunucunun `error` event'i bildirim olarak gösteriliyor.
- Odaya girişteki sahte sohbet satırları mock kanala taşındı.

**Diğer ekranlar**

- `messages.js`: sahte otomatik yanıt yalnızca mock'ta.
- `profile.js`, `home.js`, `ui.js`: yaşı/şehri/görseli olmayan kullanıcı (yeni kayıt, misafir) "null" yazmadan gösteriliyor.
- `auth.js`: demo hesabı ipucu (`muti` / `demo1234`), misafir girişinde hata yakalama.

### Doğrulama

`api.js` ve `realtime.js`, Node üzerinden çalışan backend'e karşı geçici bir veritabanıyla denendi. 24 kontrolün hepsi geçti:

- giriş, 401'de otomatik yenileme, oturum sonu
- oda listesi, oda açma
- WebSocket: sohbet, zar, koltuk, hediye yayını
- satın alma, mesajlar, takip
- misafir girişi, kayıt

**Ekranlar tarayıcıda elle denenmedi.**

### Açık kalanlar

- Özel mesajlarda anlık bildirim yok: karşı tarafın mesajı sohbet yeniden açılınca görünür.
- "Konuşuyor" halkası gerçek modda hiç yanmaz (`room:speaking` WebRTC ile gelecek).
- Odadaki "Takip Et" (oda takibi) ve profildeki "Profili Düzenle" hâlâ yalnızca arayüz; backend ucu yok.
- Kalan `assets/` görselleri hâlâ yer tutucu.

---

## 2026-10-09 — Backend sıfırdan yazıldı (`/api/v1` + oda WebSocket'i)

**Amaç:** Frontend'in `js/api.js` içindeki `httpApi` sözleşmesini ve `js/realtime.js` içindeki oda kanalını karşılayan; modüler, okunabilir, mobil istemciye uygun bir backend.

### Eski prototip neden kaldırıldı

- Parolalar düz yazı saklanıyordu.
- `SECRET_KEY` kodun içindeydi.
- Adlar Türkçeydi.
- Bakiye "oku-sonra-yaz" ile değişiyordu (çifte harcamaya açık).

Kaldırılan dosyalar: `app/database.py`, `app/routers/{users,jeton,admin}.py`, `app/models/{users,transactions}.py`, `core/auth.py`, `schemas/users.py`, `seed_users.py`, `reset_db.py`, `inspect_db.py`. Yeni veritabanı `backend/app.db`.

### Ne yapıldı

**Yapı**

- Katmanlı: `routers → services → models`, yanında `schemas`, `core`, `realtime`, `demo`. Dosya haritası `CLAUDE.md` içinde.
- Her hata `{ "code": "...", "detail": "Türkçe mesaj" }` biçiminde döner (frontend'in beklediği biçim).

**Kimlik**

- Kayıt, giriş, misafir girişi, token yenileme, çıkış.
- Access token: JWT, 15 dakika, veritabanına gitmeden doğrulanır.
- Refresh token: rastgele, 30 gün, veritabanında hash'i saklanır, her kullanımda yenilenir. İptal edilmiş bir token tekrar gelirse kullanıcının tüm oturumları kapanır.
- Parolalar bcrypt ile hash'lenir.

**Kullanıcılar**

- Profil, takip et/bırak (sayaçlar veritabanında atomik artar), önerilen kullanıcılar.

**Odalar**

- Listeleme (kategori + arama), oluşturma, koltuğa oturma/kalkma, mikrofon.
- Kalıcı bilgi veritabanında; koltuk/dinleyici/çevrimiçi bilgisi `realtime/state.py` deposunda.

**Ekonomi**

- Hediye kataloğu, hediye gönderme, coin paketleri, satın alma, işlem geçmişi, en çok hediye gönderenler.
- Bakiye yalnızca `wallet_service.change_balance` ile değişir: tek `UPDATE ... WHERE coin_balance >= x` komutu.
- Her hareket `transactions` defterine yazılır.
- `Idempotency-Key` başlığı ile tekrar eden istek ikinci kez işlenmez.
- Hediyede alıcıya tutarın %50'si elmas olarak geçer (`GIFT_RECEIVER_SHARE_PERCENT`).

**Özel mesajlar**

- Sohbet listesi, sohbet açma, mesaj gönderme, okunmamış sayacı.

**WebSocket — `/ws/rooms/{id}?token=`**

- Event'ler: `chat:message`, `game:dice_rolled`, `gift:sent`, `room:user_joined`, `room:listener_count`, `room:seats_updated`, `error`.
- Sunucu otoritedir: mesajın sahibini token'dan bilir, zarı sunucu atar, hediye yalnızca gerçekten ödenmişse yayınlanır.
- Sohbet ve zar için bağlantı başına hız sınırı var.

**Örnek veri**

- `mock-data.js` ile aynı kullanıcılar/odalar/hediyeler ilk açılışta yüklenir.
- Tüm örnek hesapların parolası `demo1234` (ana kullanıcı: `muti`).

**Diğer**

- `requirements.txt` yenilendi: `python-jose` çıktı; `PyJWT`, `aiosqlite`, `pydantic-settings`, `pytest`, `httpx` girdi.
- `backend/.env` yerelde rastgele `SECRET_KEY` ile oluşturuldu, `.env.example` eklendi.
- `start.bat` backend'i artık `venv` içindeki Python ile başlatıyor.
- `CLAUDE.md` güncellendi.

### Doğrulama

`backend/tests/` altında 16 uçtan uca test; hepsi geçiyor. Aynı anda 12 hediye isteğiyle çifte harcama denemesi dahil.

### Açık kalanlar

- ~~Frontend henüz backend'e bağlı değil.~~ Bir sonraki kayıtta yapıldı.
- ~~`frontend/admin.html` çalışmıyor.~~ Bir sonraki kayıtta silindi. Yeni admin uçları hâlâ yazılmadı.
- Yok: WebRTC (gerçek ses, `room:speaking`), HTTP hız sınırı (giriş denemeleri için gerekli), oda rolleri (`admin`/`vip`) ve koltuk kilitleme ucu, özel mesajlarda anlık bildirim, görsel yükleme.
- Bağlantısı kopan kullanıcının koltuğu hemen boşalıyor (kısa kopmalar için bekleme süresi yok); hiç WebSocket açmadan REST ile oturan kullanıcı koltukta kalır.

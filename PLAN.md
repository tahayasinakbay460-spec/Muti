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

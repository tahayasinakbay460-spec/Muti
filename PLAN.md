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

## 2. aşama — Ludo (2-4 kişi)
- Motor `games/ludo.py`: zar (sunucu atar), 6 gelince çık, yeme, güvenli kareler, eve varış, 4 kişide sıra; bot.
- Eşleşme 2 ya da 4 kişilik; eksik koltuklar bot.
- SVG tahta + taş kayma animasyonu (Web Animations API, ek kütüphane yok), zar animasyonu.

## 3. aşama — Oda içi masalar aynı motora + Tavla / 101 Okey

## Açık sorular (sonra)
- Kazanana ödül: XP / görev ("3 oyun kazan")?
- Oyun görselleri: şimdilik sade çizim, sonra kullanıcının yaptıracağı görseller.

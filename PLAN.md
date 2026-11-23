# Plan: VIP 2.0 (seviyeyle açılan ayrıcalıklar), oda teması, aileyi kaldırma, animasyonlar

> **Durum (2026-11-23):** Kullanıcı kararı: VIP önce satın alınır, sonra seviye yükselir (karma model: üyelik + VIP puanı). 2, 2c, 2d ve 3 yapıldı (`GECMIS.md` 2026-11-23 (7)). Kalan: 4. Animasyonlar.
> Önceki plan (etkinlik 2.0, mağaza, kırmızı zarf, çark, şifreli oda) yapıldı: `GECMIS.md` 2026-11-23 (6).

## 1. Araştırma: rakiplerde VIP nasıl işliyor?

| Uygulama | Ne buldum | Kaynak güvenilirliği |
|---|---|---|
| **Xena** | Mağaza sayfası VIP'i tek paket olarak anlatıyor: kişisel rozet, 3D avatar çerçevesi, özel (premium) odalara giriş, birden çok koltuk, özel hediyeler, özel hesap ID'si. | Resmi (App Store / Google Play) |
| Xena | VIP kademeli ve tekrarlayan: alt seviyeler rozet, küçük giriş animasyonu, renkli isim; üst seviyeler eşik coinle (ör. VIP 4 ≈ 500.000, VIP 8 ≈ 5.000.000 coin), üst kademede yayıncı görünürlüğü artışı. | Resmi değil (reklam amaçlı rehber siteler) |
| **SoulChill** | SVIP puanı coin yüklemeyle birikir, seviye **her ay yeniden hesaplanır**; her seviye madalya, çerçeve, giriş efekti ekler. | Uygulamanın kendi blogu |
| **Laho** | VIP: Gümüş / Altın / Elmas. Ayrıca herkesin **Zenginlik seviyesi** (hediye gönderdikçe, ücretli mesaj/aramayla artar) ve **Çekicilik seviyesi** (sana harcandıkça artar) var. | Uygulamanın kendi sitesi |
| **Bigo Live** | VIP harcamaya göre kendiliğinden yükselir; üst kademe SVIP'te atılmama / susturulmama / banlanmama korumaları. | Resmi değil |
| **OurClub** | Zenginlik seviyesiyle renkli isim; **hareketli oda arka planı temaları**. | Mağaza sayfası |
| **Dana** | Premium VIP: **GIF avatar, GIF oda kapağı, GIF oda arka planı**. | Mağaza sayfası |
| **Hawk** | **Kendi oda arka planını yükleme** özelliği. | Mağaza sayfası |
| **SUGO** | Oda arka planı, kaplamalar ve giriş animasyonları host seviyesine, VIP kademesine ya da toplam hediyeye bağlı. | Uygulamanın kendi blogu |

**Ortak kalıp:**
1. İki ayrı eksen var: **(a) para yükledikçe/harcadıkça artan seviye** (kalıcı, düşmez: zenginlik) ve **(b) VIP / SVIP** (dönemlik; ay sonunda yeniden hesaplanır, düşebilir).
2. Ayrıcalıklar merdiven gibi açılır: önce görünüş (rozet, renkli isim, çerçeve), sonra oda gücü (tema, kendi arka planı, hareketli arka plan), en üstte statü ve koruma (özel ID, atılmama, gizli ziyaret).
3. "VIP aldım, sonra ne olacak?" sorusunun cevabı: **bir sonraki seviyede ne açılacağı her zaman görünür** (ilerleme çubuğu + kilitli ayrıcalıklar listesi). İnsanı harcatmaya iten şey bu.

**Bizde bugün:** VIP 3 kademe (Gümüş/Altın/Elmas), coinle 30 gün satın alınıyor, eşya + günlük coin veriyor. Seviyeyle açılan oda yetkisi yok, "sonraki seviye" hedefi yok, tema herkese satılıyor.

## 2. Öneri: Muti VIP 2.0

### a) VIP nasıl yükselir? — iki seçenek (karar senin)
- **Seçenek A, SoulChill tipi (önerim):** her coin yüklemesi VIP puanı verir (1 coin = 1 puan). Seviye **son 30 günün** puanına göre belirlenir; her ay başı yeniden hesaplanır. Eşiği tutturamayan bir seviye düşer (bir anda sıfırlanmaz). Kullanıcı "VIP satın almaz", **yükleyerek** VIP olur.
- **Seçenek B:** bugünkü gibi aylık VIP paketi satın alınır (abonelik), kademe paketin fiyatına göre.

Her iki seçenekte de ayrıca **Zenginlik seviyesi** (Lv 1-50, harcanan coinle, hiç düşmez) olur; profilde ve sohbette görünür.

### b) Seviye merdiveni (örnek, sayılar ayarlanabilir)
| VIP | 30 günde yükleme | Açılanlar |
|---|---|---|
| 1 | 1.000 | VIP rozeti, renkli isim, her gün 30 coin |
| 2 | 5.000 | Giriş efekti, sohbet balonu, **hazır oda temaları (3)** |
| 3 | 20.000 | **Bütün hazır temalar + hareketli temalar**, odaya girişte duyuru |
| 4 | 50.000 | **Kendi oda arka planını yükleme** (fotoğraf; şikâyet + panel denetimi), 3D çerçeve |
| 5 | 120.000 | Yöneticiler tarafından atılmama (oda sahibi yine atabilir), gizli profil ziyareti |
| 6 | 300.000 | **Hareketli (GIF) oda arka planı ve avatar**, tam ekran giriş efekti |
| 7 | 800.000 | **Özel ID**, VIP'e özel hediyeler, susturulmama koruması, öncelikli destek |

### c) Oda teması (düzeltilmiş hali)
- "Tema" artık bulanık fotoğrafın üstüne renk değil, **odanın tam arka planı**: hazır sahneler (ör. galaksi, gece şehri, sahil, neon kulüp), bazıları hareketli.
- Kim ne kullanır: hazır temalar VIP 2+, hareketli olanlar VIP 3+, kendi fotoğrafını yükleme VIP 4+, GIF VIP 6+.
- Tema odaya aittir (oda ayarlarından seçilir); yetkiyi oda sahibinin VIP seviyesi belirler. Mağazadaki "oda teması" satışı kalkar.

### d) "Sonra ne olacak?" ekranı
VIP sayfasında: şu anki seviye, bir sonraki seviyeye ilerleme çubuğu ("VIP 4 için 12.000 coin daha"), her seviyenin açtıkları, kilitli olanlar kilit simgesiyle. Ay sonunda seviye koruma uyarısı.

## 3. Aileyi kaldırma
Ajans sistemi zaten var; aile kafa karıştırıyor. Kaldırılacaklar: aile ekranları ve uçları, aile sohbeti, sıralamadaki "Aileler" sekmesi, etkinlikteki "aile" türü, isim yanındaki aile rozeti, örnek veri. Tablolar migration'la silinir.
**Dikkat:** canlıdaki aile verisi (varsa) kalıcı olarak gider.

## 4. Animasyonlar (ayrı çalışma)
Hediye ve giriş animasyonları bugün CSS ile. Rakipler tam ekran, sesli, yüksek kaliteli animasyon kullanıyor (çoğu SVGA ya da Lottie dosyası). Ayrı bir planla: hangi biçim (Lottie önerim: web ve mobilde aynı dosya çalışır), animasyon dosyalarını kim üretecek / nereden alınacak, büyük hediyeler için tam ekran oynatıcı, sıraya alma (aynı anda çok hediye).

## Karar bekleyenler
1. VIP nasıl yükselsin: **A (yükledikçe, aylık hesap)** mı, **B (aylık paket satın alma)** mı?
2. Merdivendeki sayılar ve açılanlar uygun mu? (Değiştirmek istediğin seviye/ayrıcalık)
3. Aile kaldırılsın mı (canlıdaki aile verisi silinir)?
4. Sıra: önce aile kaldırma + VIP 2.0 + tema; animasyonlar sonra mı?

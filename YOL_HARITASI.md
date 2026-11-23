# Yol Haritası

Muti'nin canlıya ve gelire giden yolu. Sıra kullanıcının kararı (2026-11-10). Her madde bitince
burada ✅ ile işaretlenir, ayrıntısı `GECMIS.md`'ye yazılır.

| # | Aşama | Durum |
|---|-------|-------|
| 1 | Bu tur: geri tuşu, Ben düzeni, fotoğraf yükleme | ✅ 2026-11-10 |
| 2 | Coin bayileri (anlaşmalı ajanslardan coin satışı) | ✅ 2026-11-10 |
| 3 | Yayıncılık: kim yayıncı olur | ✅ 2026-11-10 |
| 4 | Ajans sistemi | ✅ 2026-11-10 (temel) |
| 5 | Kameralı canlı yayın | ✅ 2026-11-10 (Agora ile denenmedi) |
| 6 | Oda eksikleri | |
| 7 | Yayıncı geliri ve coin ayarları | ✅ 2026-11-10 |
| 8 | Oyunlar ve şans oyunları | ⚠️ önce hukuki görüş |
| 9 | Ödeme sağlayıcısı ve mağazada yayın | |

---

## 1. Bu tur ✅
- **Geri tuşu:** artık bir önceki sayfaya döner. Uygulama bağlantıyla açıldıysa (geri gidecek sayfa yoksa) tuşun kendi sayfasına gider.
- **Ben sekmesi:**
  - En üstte "Yayın odam" ve "Ajans" kutuları, altında "Yayıncı ol" kutusu var. Keşfet'ten kaldırıldılar.
  - Ajansı olmayan kişi Ajans kutusuna basınca tanıtım açılır ve "Müşteri hizmetlerine yaz" tuşu çıkar. Tuş, destek hesabıyla sohbet açar; ilk mesaj hazır yazılı gelir.
- **Fotoğraf yükleme:** profil fotoğrafı ve kapak, Anılar, sohbet, oda kapağı.
  - Fotoğraf telefonda küçültülür ve içindeki konum bilgisi silinir.
  - Sunucu dosyanın gerçekten fotoğraf olup olmadığını kontrol eder.
  - Sohbet fotoğrafını yalnızca sohbetteki iki kişi görebilir.

## 2. Coin bayileri ✅
Anlaşmalı bayiler bizden toptan coin alır, kullanıcıya satar (TopTop'taki "top-up" bayileri gibi).
- **Fiyat:** bayi 1000 coin'i liste fiyatından %15 indirimli alır (liste: 1000 coin = 30 TL, `.env`). Kullanıcıya kendi fiyatıyla satar; aradaki fark bayinin kazancı.
- **Stok:** panelde bayi seçilir, bize ödediği tutar ve dekont numarası yazılır, stok yüklenir. Kayıtsız stok verilmez.
- **Satış:** bayi uygulamada Cüzdan > Bayi paneli'nden kullanıcı ID + miktar girer; kişinin adı ve fotoğrafı görünür, onaylayınca coin anında geçer.
- **Kötüye kullanım:** bayi başına günlük satış sınırı, panelden anında askıya alma, misafir hesaba satış yok, her hareket para defterinde. Cüzdanda resmi bayi listesi ve "yalnızca bunlara ödeme yap" uyarısı (sahte bayi dolandırıcılığına karşı).
- **Ödeme:** bayi bize havale ile öder (şimdilik elle; fatura sistemi madde 9 ile).
- **Açık:** satış iadesi, bayi sözleşmesi.

## 3. Yayıncılık ✅
**Karar:** başvuru + onay.
- Kullanıcı Ben > "Yayıncı ol" ile başvurur: doğum tarihi, kısa tanıtım, "18 yaşından büyüğüm, kuralları kabul ediyorum" onayı.
- 18 yaşından küçükler başvuramaz; yaşı sunucu hesaplar. Misafir hesaplar başvuramaz.
- Panelde moderatör başvuruyu onaylar ya da gerekçesiyle reddeder. Kişiye bildirim gider.
- Reddedilen kişi 7 gün sonra yeniden başvurabilir.
- Onaylanan kişinin profilinde "🎙️ Yayıncı" rozeti çıkar ve ajanslara katılabilir.
- Panelden yayıncılık geri alınabilir; o zaman kişi ajansından da çıkar.
- Sesli oda açmak ve hediye almak herkese açık kalır.
- İleride yalnızca yayıncılara açılacaklar: kameralı canlı yayın, elmasları paraya çevirme.

**Açık kalanlar:**
- Kimlik doğrulama: yaş şu an beyana dayanıyor. Kameralı yayından ve para çekiminden önce şart.
- Yayıncı sözleşmesi metni.

## 4. Ajans sistemi ✅ (temel)
**Kim ne yapar?**

| Kim | Ne yapar |
|-----|----------|
| **Biz (yönetim paneli)** | Ajansı kurarız (iş ortaklığı; müşteri hizmetleriyle görüşülür), komisyon oranını belirleriz (%0-50), her ayın sonunda "Ajans Komisyonu" sayfasından ödemeyi yaparız, yayıncı başvurularını onaylarız. |
| **Ajans sahibi** | Onaylı yayıncıları ID ile davet eder ya da başvurularını kabul eder, yayıncılarına aylık elmas hedefi koyar, yayıncılarının bu ayki kazancını ve tahmini komisyonunu görür, geçmiş ödemeleri görür. |
| **Yayıncı** | Bir ajansa katılır (davet ya da başvuru), hedefini ve seviyesini (maaş tablosu) görür, istediğinde ajanstan ayrılır. Aynı anda tek ajansa bağlı olabilir. |

**Para nasıl akar?**
- Komisyonu **biz öderiz**; yayıncının kazancından kesilmez.
- Ay bitince ajans sahibine, yayıncılarının o ay hediyelerden kazandığı elmasın yüzde komisyonu kadar elmas eklenir. Her ajansın her ayı yalnızca bir kez ödenebilir.
- Yalnızca yayıncının ajansa **katıldıktan sonraki** kazancı sayılır. Ay kapanmadan önce çok kazanmış birini ajansa alıp onun eski kazancından komisyon almak mümkün değil.

**Artıları:**
- Yayıncıyı biz tek tek bulmak zorunda kalmayız; ajanslar bulur, yönetir, aktif tutar.
- Komisyon ajansı yayıncısını büyütmeye teşvik eder.
- Yayıncının kazancı düşmediği için ajansa katılmaya direnç göstermez.

**Eksileri ve riskleri:**
- Komisyon bizim gelirimizden çıkar. Oran, coin fiyatı ve yayıncı payıyla birlikte hesaplanmalı (madde 7).
- Ajansların kendi aralarında yayıncı "çalması".
- Sahte hediye döngüsü: ajans kendi hesaplarından kendi yayıncısına hediye gönderip komisyon şişirir. Bunu kâr getirmez kılmak lazım: komisyon + yayıncı payı, hediyenin coin değerinden az olmalı. Şu an hediyede yayıncı %50 alıyor, komisyon en fazla %50 → toplam %75 ile sınırlı; yine de izlenmeli.

**Açık kalanlar:**
- Seviye (maaş tablosu) bonusları şu an yalnızca gösteriliyor, ödenmiyor.
- Gerçek para ödemesi (fatura, banka) madde 7 ve 9 ile birlikte gelecek.
- Ajans sözleşmesi metni.

## 5. Kameralı canlı yayın ✅ (Agora ile gerçek cihazda denenmedi)
- Bigo / TikTok canlısı gibi: yayıncının yüzü bütün ekranı kaplar, koltuk yok. Üstte yayıncı + takip et + izleyici sayısı, altta saydam sohbet ve hediye.
- Açmak: Odalar > Canlı > "Canlı yayın aç". Yalnızca onaylı yayıncılar; değilse başvuru paneli açılır. Önce kendini önizler, başlık yazar, "Yayını başlat" der.
- Yayına çıkınca takipçilerine bildirim gider (30 dakikada bir).
- Ses ve görüntü tek kanalda (Agora "live-<id>"): senkron kalır, izleyicinin dakikası bir kez sayılır.
- Maliyet: Agora'nın ayda 10.000 ücretsiz dakikası ses + görüntü ortak havuz; her katılımcının her dakikası sayılır. Örnek: 1 yayıncı + 20 izleyici × 30 dk = 630 dakika → ücretsiz paket ayda yaklaşık 15 böyle yayına yeter. Sonrası HD görüntü ~3,99 $ / 1000 dk (Agora fiyat sayfası).
- Moderasyon: panel yayını anında kapatır, izleyici şikâyet edebilir.
- **Açık:** otomatik görüntü denetimi, kimlik doğrulaması, konuk yayıncı / yayın PK'si, güzelleştirme filtresi.

## 6. Oda eksikleri
Liste ayrıca çıkarılacak.

## 7. Yayıncı geliri ve coin ayarları ✅
| 100 coinlik hediye | Yayıncı | Ajans | Uygulama |
|---|---|---|---|
| Bağımsız yayıncı | 50 | — | 50 |
| Ajans yayıncısı (ajans %10) | 60 | 10 | 30 |
| Ajans yayıncısı (en yüksek, %15) | 60 | 15 | 25 |
| Şanslı hediye | 10 | — | 90 (gönderene ortalama %77,5 geri döner) |
- Ajans komisyonu yayıncının payından kesilmez. Uygulamaya en az %20 kalmazsa sunucu açılmaz: ajans kendi yayıncısına hediye göndererek kâr edemez.
- Ücretli aramada da aynı kural (bağımsız %50, ajansta %60 + komisyon).
- Oranlar `.env`'de; panelde "Gelir Oranları" sayfası TL karşılıklarıyla gösterir.
- **Açık:** elmasın gerçek paraya çevrilmesi (madde 9 ve kimlik doğrulamayla).

## 8. Oyunlar ve şans oyunları ⚠️
Plan şu: kazanılan coin çekilemeyecek, yalnızca hediye olarak gönderilebilecek.

**Risk:**
- Coin gerçek parayla alınıyor. Hediye yayıncıya geçip oradan paraya dönebiliyor.
- Bu zincir yüzünden, Türkiye'de şans oyunu (kumar) sayılma riski var.
- App Store ve Google Play de "gerçek para kumarı" sayıp lisans isteyebilir ya da uygulamayı reddedebilir.

**Yapılmadan önce:** hukuki görüş alınacak.

**Daha güvenli seçenekler:**
- Şans oyununda kazanılan coin hediyeye dönüşemesin; yalnızca oyunda ya da mağaza kozmetiğinde kullanılsın.
- Ya da oyun ücretsiz olsun, ödülü kozmetik olsun.

## 9. Ödeme ve yayın
- App Store / Google Play uygulama içi satın alma, makbuz doğrulama.
- Web için ödeme sağlayıcısı (iyzico, PayTR vb.).
- Mobil uygulama ve mağaza yayını.

---

## Soğuk başlangıç: uygulama ilk açıldığında boşsa?

**Sorun:** ilk gelen kişi odaları boş görür, kimseyle konuşamaz, siler. Bu tür uygulamaları ayakta tutan şey, odalarda konuşan ve yayın yapan yayıncılar (çoğunlukla kadın yayıncılar). Yeni gelen erkek kullanıcılar onlar için gelir ve hediye gönderir.

**Öneriler (istişare için):**
1. **Açılıştan önce yayıncı bul.**
   - Ajanslarla anlaşılır, sabit saatlerde yayın yapacak 20-50 yayıncı hazırlanır.
   - İlk aylarda kazançları az olacağı için garanti ücret ya da ek bonus verilir.
   - Ajans sistemi (madde 4) tam bunun için.
2. **Yeni geleni dolu odaya götür.** İlk açılışta "Şu an canlı" ekranı gelir; en kalabalık oda öne çıkar. Odalar > Canlı sekmesi hazır.
3. **İlk hediye kolay olsun.** Hoş geldin coin'iyle ilk hediyeyi göndermesi istenir; hediye sohbeti başlatır, yayıncı teşekkür eder, bağ kurulur.
4. **Saatli program.** "Her akşam 21:00 müzik odası, Cuma PK gecesi": kullanıcı ne zaman geleceğini bilir. Etkinlikler sayfası var.
5. **Sahte hesap / bot kullanma.**
   - Kullanıcı fark edince güven tamamen gider.
   - Mağazalar da "yanıltıcı uygulama" diye kaldırabilir.
   - Örnek veri yalnızca demoda var.
6. **Davet ödülü.** Arkadaşını getirene coin. Yayıncıya ise yeni takipçi başına bonus.
7. **Bildirim (push).** Takip ettiği yayıncı yayına başlayınca haber gelsin. Bu, mobil uygulamayla birlikte gelecek.

- **Müzik telifi (2026-11-23):** kullanıcının yüklediği şarkılar için şikâyet → panelden kaldırma; gerekirse lisanslı müzik kütüphanesi.

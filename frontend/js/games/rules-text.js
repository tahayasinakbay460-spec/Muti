// Giriş ekranındaki "Kural" panelinin metinleri. Kaynak: backend app/games/*.py başlarındaki kurallar;
// orada kural değişirse burası da güncellenir (kuralı uygulayan her zaman sunucudur).
export const GAME_RULES = {
  ludo: [
    'Evdeki taş yalnızca 6 ile çıkar. 6 atan bir kez daha atar; üst üste üçüncü 6 yanar.',
    'Rakibin taşının üstüne tam gelirsen onu evine yollar, bir kez daha atarsın.',
    'Zarı sen atar, taşını sen oynatırsın. 20 saniyede oynamazsan sıra geçer.',
    'Yıldızlı kareler ve renkli çıkış kareleri güvenlidir: orada taş yenmez.',
    'Bitişe tam sayıyla girilir. Dört taşını ilk bitiren kazanır.',
  ],
  backgammon: [
    'İki oyuncu birer zar atar, büyük atan başlar ve zarları yeniden atar.',
    'Çift gelirse dört hamle oynanır. Oynayabildiğin kadar çok zarı oynamak zorundasın.',
    'Tek duran rakip pulu kırabilirsin. Kırık pul tahtaya girmeden başka pul oynanmaz.',
    'Bütün pulların evine gelince toplamaya başlarsın. 15 pulu ilk toplayan kazanır.',
    'Rakip hiç pul toplayamadıysa mars olur: iki sayı.',
  ],
  okey101: [
    'Göstergenin bir büyüğü okeydir, her taşın yerine geçer. Sahte okey, okey taşının yerine geçer.',
    'Yere açmak için serilerin ve takımların toplamı en az 101 olmalı ya da en az 5 çiftin olmalı.',
    'Açtıktan sonra yerdeki serilere ve takımlara taş işleyebilirsin.',
    'Okey atmak ya da yerdeki bir pere işlenebilecek taşı atmak 101 ceza yazar.',
    'Elini ilk bitiren -101 alır, hiç açamayan 202 yazar. Düşük puan iyidir.',
  ],
  batak: [
    'Herkese 13 kart dağıtılır. İhale en az 5, en çok 13 el için verilir; alan kozu seçer.',
    'Yerdeki rengi tutmak ve atabiliyorsan büyük atmak zorunludur.',
    'O renk elinde yoksa koz atarsın. Koz kırılmadan kozla el açılamaz.',
    'İhalesini tutturan aldığı el kadar puan alır, tutturamayan ihale kadar eksi yazar.',
    'Hiç el alamayan da ihale kadar eksi yazar.',
  ],
  wordconnect: [
    'Harflerin üstünden parmağını kaydırarak kelime kurarsın.',
    'Bulmacadaki bütün kelimeleri bulunca bulmaca çözülür; süre sınırı yok.',
    'Her kelime harf sayısı kadar puandır. Bulmacada olmayan gerçek kelimeler bonustur: +1 puan.',
    'Sıralama, çözdüğün bulmaca sayısına göredir.',
  ],
  billiards: [
    'Açılıştan sonra kurala uygun soktuğun ilk top grubunu belirler: düz ya da çizgili.',
    'Kendi grubundan top sokan bir daha vurur.',
    'Beyazı sokmak, önce başka gruptan topa vurmak ya da 30 saniyelik süreyi doldurmak fauldür; rakip beyazı istediği yere koyar.',
    'Grubunu bitirip 8 numarayı sokan kazanır. 8 erken girerse kaybedersin.',
  ],
  soccer: [
    'Sıra sende iken kendi pullarından birine dokun ve parmağını geriye çek: pulun önünde ok çıkar. Ne kadar çok çekersen o kadar sert gider; bırakınca pul okun yönünde fırlar.',
    'Pul topa ya da diğer pullara çarpar; topu rakibin kalesine sokan gol atar.',
    'Herkes sırayla tek vuruş yapar. Gol olunca herkes yerine döner, golü yiyen başlar.',
    'Santra vuruşunda (maç başı ve her golden sonra) kaleler kapalıdır; ilk vuruştan direkt gol olmaz.',
    'Dizilişini girişte "Dizilişim"den seçersin: 7 hazır düzen var, istersen pulları sürükleyip kendin dizersin. Maç içinde Ayarlar\'dan değiştirirsen sonraki santrada geçerli olur.',
    '3 gol atan kazanır. 40 vuruş bitince çok gol atan kazanır; eşitse berabere.',
    'Her vuruş için 20 saniyen var; üst üste 3 kez süre dolarsa maçı kaybedersin.',
  ],
  connect4: [
    'Sırayla bir sütuna dokunursun, pulun o sütunun en altındaki boş yere düşer.',
    'Yatay, dikey ya da çapraz dört pulunu yan yana getiren kazanır.',
    'Senin pulların turkuaz, rakibinkiler altın rengi. İlk hamleyi kimin yapacağını kura belirler.',
    'Her hamle için 30 saniyen var; süre dolarsa maçı kaybedersin.',
    'Tahta dolarsa oyun berabere biter.',
  ],
};

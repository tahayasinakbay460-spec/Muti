// Hazır etkinlikler. Paneldeki "Hazır etkinlikler" bölümü bunları forma doldurur ya da paketi tek seferde açar.
// Ücretsiz etkinliklerde (oyun, günlük giriş) yalnızca basamak ödülü var: kişi başı ödül sınırlı kalsın.
// Yılbaşı etkinlikleri 2 Ocak gece yarısı biter. Ocak'ın ilk iki gününde de aynı yılın sonuna atlamaz.
function newYearEnd(now) {
  const end = new Date(now.getFullYear(), 0, 3);
  return now < end ? end : new Date(now.getFullYear() + 1, 0, 3);
}
const inDays = (days) => (now) => new Date(now.getTime() + days * 86400000);

const step = (goal, coins) => ({ goal, coins });
const ranks = (...coins) => [[1, 1], [2, 2], [3, 3], [4, 10]].slice(0, coins.length).map(([rank_from, rank_to], i) => ({ rank_from, rank_to, coins: coins[i] }));

export const PACKS = [
  { id: 'newyear', name: 'Yılbaşı paketi', note: '2 Ocak gecesi biter', end: newYearEnd, events: [
    { title: 'Yılın Son Hediyesi', emoji: '🎄', theme: 'newyear', metric: 'gifts_sent', champion: true,
      description: 'Yeni yıla hediyelerle gir! En çok hediye gönderenler yılın şampiyonu olur, yoldaki her durakta ödül var.',
      steps: [step(500, 25), step(2000, 100), step(10000, 500), step(50000, 2500)], prizes: ranks(20000, 10000, 5000, 1000) },
    { title: 'Yılbaşı Yıldızı', emoji: '⭐', theme: 'night', metric: 'gifts_received', champion: true,
      description: 'Yılbaşı gecesinin yıldızı kim olacak? En çok hediye alan yayıncılar kazanır.', steps: [], prizes: ranks(15000, 8000, 4000, 1000) },
    { title: 'Yeni Yıl Partisi', emoji: '🎊', theme: 'love', metric: 'room_gifts',
      description: 'Odanı süsle, arkadaşlarını topla. Yeni yıla en coşkulu giren odalar ödül alır.', steps: [], prizes: ranks(15000, 7500, 4000) },
    { title: 'Yılbaşı Oyun Gecesi', emoji: '🎮', theme: 'game', metric: 'games_won',
      description: 'Coin harcamadan katıl: herhangi bir oyunda kazan, ödülleri topla.', steps: [step(1, 20), step(5, 50), step(15, 100), step(30, 200)], prizes: [] },
  ] },
  { id: 'launch', name: 'Açılış paketi', note: '30 gün sürer, yeni gelenler için', end: inDays(30), events: [
    { title: 'Hoş Geldin Yolu', emoji: '👋', theme: 'launch', metric: 'checkin_days',
      description: 'Muti\'ye her gün uğra, günlük ödülünü al, yolun sonundaki büyük ödüle ulaş.', steps: [step(1, 20), step(3, 60), step(7, 150), step(14, 300)], prizes: [] },
    { title: 'İlk Zaferler', emoji: '🏆', theme: 'game', metric: 'games_won',
      description: 'İlk maçını kazan, ödülünü al. Botla da oynasan sayılır.', steps: [step(1, 30), step(3, 50), step(10, 120), step(25, 250)], prizes: [] },
    { title: 'Gül Yağmuru', emoji: '🌹', theme: 'love', metric: 'gift_count', gift: 'Gül',
      description: 'Beğendiklerine gül gönder. Her durakta coin geri kazan, en çok gönderenler şampiyon olsun.',
      steps: [step(5, 10), step(25, 50), step(100, 200)], prizes: ranks(5000, 2500, 1000) },
    { title: 'Parlayan Yayıncılar', emoji: '🎤', theme: 'night', metric: 'gifts_received', champion: true,
      description: 'Açılış ayının en sevilen yayıncıları ödüllendirilir.', steps: [], prizes: ranks(10000, 5000, 2500, 500) },
    { title: 'Odalar Yarışıyor', emoji: '🏠', theme: 'ocean', metric: 'room_gifts',
      description: 'Odanı aç, topluluğunu kur. En çok hediye toplanan odaların sahipleri kazanır.', steps: [], prizes: ranks(10000, 5000, 2500) },
  ] },
];

// Şablonu sunucunun beklediği etkinliğe çevirir (EventWrite)
export function fromTemplate(pack, template, { gifts, items, now = new Date() }) {
  const { champion, gift, ...event } = template;
  const frame = champion ? items.find((i) => i.style === 'frame-event-champion') : null;
  const prize = (p) => ({ item_id: null, item_days: 7, ...p });
  return {
    ...event,
    gift_id: gift ? (gifts.find((g) => g.name === gift) || gifts[0]).id : null,
    starts_at: now.toISOString(), ends_at: pack.end(now).toISOString(),
    steps: event.steps.map(prize),
    prizes: event.prizes.map((p, i) => (i === 0 && frame ? prize({ ...p, item_id: frame.id, item_days: 30 }) : prize(p))),
    goal: null, goal_prize: null,
  };
}

// Sıra ödüllerinin toplamı (kesin üst sınır; basamaklar ulaşan herkese verildiği için kişi başı ayrıca)
export const rankTotal = (event) => event.prizes.reduce((sum, p) => sum + p.coins * (p.rank_to - p.rank_from + 1), 0);
export const stepTotal = (event) => event.steps.reduce((sum, s) => sum + s.coins, 0);

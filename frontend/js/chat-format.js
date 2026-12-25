// Sohbet ekranının saat ve tarih biçimleri (saf fonksiyonlar; tarayıcısız test edilir: tests/chat-format.test.js).
// Saat cihazın kendi saat dilimine göre gösterilir; sunucu zamanı UTC gönderir (created_at).

// Bu kadar dakikadan uzun boşlukta mesajların arasına yeniden tarih çizgisi girer
const SEPARATOR_GAP_MS = 60 * 60 * 1000;

const WEEKDAYS = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
const MONTHS = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];

const pad = (n) => String(n).padStart(2, '0');
const sameDay = (a, b) => a.toDateString() === b.toDateString();

// "17:05"
export const clock = (date) => `${pad(date.getHours())}:${pad(date.getMinutes())}`;

// Saniye → "1:07" (sesli mesaj ve arama süresi)
export const duration = (seconds) => `${Math.floor(seconds / 60)}:${pad(seconds % 60)}`;

// Gün adı (Instagram gibi): "Bugün", "Dün", son bir haftada "Pzt", bu yıl "7 Kas", daha eski "7 Kas 2025"
function dayLabel(date, now) {
  const daysAgo = (n) => { const d = new Date(now); d.setDate(now.getDate() - n); return d; };
  if (sameDay(date, now)) return 'Bugün';
  if (sameDay(date, daysAgo(1))) return 'Dün';
  for (let n = 2; n < 7; n += 1) if (sameDay(date, daysAgo(n))) return WEEKDAYS[date.getDay()];
  const day = `${date.getDate()} ${MONTHS[date.getMonth()]}`;
  return date.getFullYear() === now.getFullYear() ? day : `${day} ${date.getFullYear()}`;
}

// Mesajların arasındaki tarih çizgisi: "Bugün 17:22", "Pzt 09:10", "7 Kas 17:22"
export const separatorLabel = (date, now = new Date()) => `${dayLabel(date, now)} ${clock(date)}`;

// Sohbet listesinin sağındaki zaman: bugünse saat, değilse gün
export const listLabel = (date, now = new Date()) => (sameDay(date, now) ? clock(date) : dayLabel(date, now));

// İki mesaj arasına tarih çizgisi girmeli mi? İlk mesajın üstünde her zaman; sonra gün değişince
// ya da iki mesaj arasında uzun boşluk varsa (Instagram gibi; tek tek saatler sohbeti sola çekince görünür).
export function needsSeparator(previous, next) {
  if (!previous) return true;
  return !sameDay(previous, next) || next - previous > SEPARATOR_GAP_MS;
}

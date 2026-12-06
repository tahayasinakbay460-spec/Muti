// Ludo tahtasının geometrisi (kural yok; kuralları sunucu uygular: backend app/games/ludo.py).
// Tahta 15 × 15 karelik ızgaradır. Köşelerde 6 × 6 evler, ortada 3 kare genişliğinde artı şeklinde yol,
// tam ortada 3 × 3 bitiş üçgenleri. Satır (r) yukarıdan aşağı, sütun (c) soldan sağa sayılır.
//
// Renkler saat yönünde (sunucuyla aynı): 0 yeşil (sol alt), 1 sarı (sol üst), 2 mavi (sağ üst), 3 kırmızı (sağ alt).
// Taşın yeri sunucudaki gibi "kendi renginden kaç adım": -1 evde, 0-50 ortak yol, 51-55 ev yolu, 56 bitti.

export const TRACK = 52;
export const LAST_TRACK = 50;
export const FINISH = 56;
export const COLOR_HEX = [0x22b45a, 0xf5b400, 0x1e9bf0, 0xef3b4a];
export const COLOR_CSS = ['#22b45a', '#f5b400', '#1e9bf0', '#ef3b4a'];
export const COLOR_NAMES = ['Yeşil', 'Sarı', 'Mavi', 'Kırmızı'];

// Ortak yol: yeşilin çıkış karesinden (alt kol, sol sütun) başlayıp saat yönünde 52 kare
function buildPath() {
  const p = [];
  for (let r = 13; r >= 9; r--) p.push([r, 6]);          // alt kol yukarı
  for (let c = 5; c >= 0; c--) p.push([8, c]);           // sol kol alt sıra sola
  p.push([7, 0]);
  for (let c = 0; c <= 5; c++) p.push([6, c]);           // sol kol üst sıra sağa
  for (let r = 5; r >= 0; r--) p.push([r, 6]);           // üst kol sol sütun yukarı
  p.push([0, 7]);
  for (let r = 0; r <= 5; r++) p.push([r, 8]);           // üst kol sağ sütun aşağı
  for (let c = 9; c <= 14; c++) p.push([6, c]);          // sağ kol üst sıra sağa
  p.push([7, 14]);
  for (let c = 14; c >= 9; c--) p.push([8, c]);          // sağ kol alt sıra sola
  for (let r = 9; r <= 14; r++) p.push([r, 8]);          // alt kol sağ sütun aşağı
  p.push([14, 7]);
  p.push([14, 6]);
  return p.slice(0, TRACK);
}

export const PATH = buildPath();

// Ev yolları (her rengin 5 karesi, girişten ortaya doğru)
export const LANES = [
  [13, 12, 11, 10, 9].map((r) => [r, 7]),                 // yeşil: alt kol orta sütun
  [1, 2, 3, 4, 5].map((c) => [7, c]),                     // sarı: sol kol orta sıra
  [1, 2, 3, 4, 5].map((r) => [r, 7]),                     // mavi: üst kol orta sütun
  [13, 12, 11, 10, 9].map((c) => [7, c]),                 // kırmızı: sağ kol orta sıra
];

// Evlerin sol üst köşesi (6 × 6) ve içindeki dört taş yuvası
export const BASES = [[9, 0], [0, 0], [0, 9], [9, 9]];
export const SLOT_OFFSETS = [[1.95, 1.95], [1.95, 4.05], [4.05, 1.95], [4.05, 4.05]];

// Bitişte (ortadaki üçgen) taşların durduğu yer: her rengin üçgeninin içi
const FINISH_SPOT = [[8.4, 7.5], [7.5, 6.6], [6.6, 7.5], [7.5, 8.4]];

export const startSquare = (color) => (color * 13) % TRACK;
export const SAFE_SQUARES = new Set([0, 1, 2, 3].flatMap((c) => [c * 13, c * 13 + 8].map((i) => i % TRACK)));

// Taşın kare merkezi, ızgara biriminde [satır, sütun] (+0.5 = karenin ortası)
export function cellOf(color, step, piece = 0) {
  if (step < 0) {
    const [r0, c0] = BASES[color];
    const [dr, dc] = SLOT_OFFSETS[piece];
    return [r0 + dr, c0 + dc];
  }
  if (step >= FINISH) return FINISH_SPOT[color];
  if (step > LAST_TRACK) {
    const [r, c] = LANES[color][step - LAST_TRACK - 1];
    return [r + 0.5, c + 0.5];
  }
  const [r, c] = PATH[(color * 13 + step) % TRACK];
  return [r + 0.5, c + 0.5];
}

// Taşın bir zarla izleyeceği ara duraklar (kare kare zıplayarak gitsin diye). Evden çıkış tek adımdır.
export function hops(color, from, to, piece = 0) {
  if (from < 0) return [cellOf(color, 0, piece)];
  const out = [];
  for (let s = from + 1; s <= to; s++) out.push(cellOf(color, s, piece));
  return out;
}

// Benim rengim sol altta görünsün diye tahta kaç çeyrek tur döndürülür (saat yönünün tersine)
export const quarterTurns = (myColor) => (4 - myColor) % 4;

// Bir rengin köşesi ekranda nerede? 0 sol alt, 1 sol üst, 2 sağ üst, 3 sağ alt (benim rengime göre)
export const cornerOf = (color, myColor) => (color - myColor + 4) % 4;

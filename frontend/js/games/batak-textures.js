// Batak dokuları: yeşil çuha masa, kart yüzleri (52), kart arkası, gölge.
// Kart yüzleri gerçek iskambil çizimlerinden gelir: assets/cards/deck.webp (Byron Knoll "Vector Playing Cards",
// kamu malı; kaynak ve lisans assets/cards/CREDITS.md). Tek bir resimde 52 kart yan yana durur ("atlas"):
// satır = renk (maça, kupa, karo, sinek), sütun = değer (2..A). Neden tek resim: telefon 52 ayrı dosya yerine
// bir kez indirir. Atlas açılamazsa (ağ hatası) kartlar eskisi gibi kodla çizilir; oyun durmaz.
import { RES } from './backgammon-textures.js';

export { RES };

const DECK_URL = new URL('../../assets/cards/deck.webp', import.meta.url).href;
const DECK_COLS = 13;
let deck = null;            // yüklenen atlas resmi (HTMLImageElement) ya da null
let deckLoading = null;

// Atlası bir kez yükler. Masa kurulmadan önce beklenir ki ilk kartlar da gerçek çizimle gelsin.
export function loadDeck() {
  deckLoading ||= new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => { deck = img; resolve(true); };
    img.onerror = () => resolve(false);
    img.src = DECK_URL;
  });
  return deckLoading;
}

export const SUIT_SYMBOL = ['♠', '♥', '♦', '♣'];
export const SUIT_NAME = ['Maça', 'Kupa', 'Karo', 'Sinek'];
export const RANK_TEXT = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
export const suitOf = (card) => Math.floor(card / 13);
export const rankOf = (card) => (card % 13) + 2;
export const isRed = (suit) => suit === 1 || suit === 2;
const INK = ['#16141f', '#d4202f', '#d4202f', '#16141f'];

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w * RES));
  c.height = Math.max(1, Math.ceil(h * RES));
  const g = c.getContext('2d');
  g.scale(RES, RES);
  return { c, g };
}

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

// ── Masa: koyu yeşil çuha, ortası aydınlık, ince tüy dokusu, ortada soluk yazı ─────
export function paintFelt(W, H, center) {
  const { c, g } = canvas(W, H);
  const grad = g.createRadialGradient(center.x, center.y, 20, center.x, center.y, Math.max(W, H) * 0.75);
  grad.addColorStop(0, '#3aa055');
  grad.addColorStop(0.55, '#237a3c');
  grad.addColorStop(1, '#0f4421');
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  // Çuha tüyü: binlerce küçük açık/koyu nokta
  const rand = seeded(42);
  for (let i = 0; i < W * H * 0.06; i++) {
    g.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.05)';
    g.fillRect(rand() * W, rand() * H, 1, 1);
  }
  // Ortada masa çizgisi (oval) ve soluk oyun adı
  g.strokeStyle = 'rgba(255,255,255,0.06)';
  g.lineWidth = 1.5;
  g.beginPath();
  g.ellipse(center.x, center.y, Math.min(W * 0.42, 190), Math.min(H * 0.2, 150), 0, 0, Math.PI * 2);
  g.stroke();
  g.font = `900 ${Math.round(Math.min(W, H) * 0.11)}px Arial Black, Arial, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = 'rgba(0,0,0,0.12)';
  g.fillText('BATAK', center.x, center.y);
  return c;
}

// Kart gövdesi: beyaz, yuvarlak köşe, ince gri çerçeve
function cardBody(g, w, h) {
  const r = w * 0.09;
  const body = g.createLinearGradient(0, 0, w, h);
  body.addColorStop(0, '#ffffff');
  body.addColorStop(1, '#eceef3');
  g.fillStyle = body;
  roundRect(g, 0.5, 0.5, w - 1, h - 1, r);
  g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.25)';
  g.lineWidth = 1;
  g.stroke();
}

// Takım işareti (yazı tipindeki ♠♥♦♣ karakterleriyle; her cihazda var)
function pip(g, suit, x, y, size, flip = false) {
  g.save();
  g.translate(x, y);
  if (flip) g.rotate(Math.PI);
  g.font = `${size}px "Segoe UI Symbol", "Apple Symbols", "DejaVu Sans", Arial, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = INK[suit];
  g.fillText(SUIT_SYMBOL[suit], 0, 0);
  g.restore();
}

// Gerçek iskambildeki gibi sayı kartlarında işaret dizilimi (kartın iç alanına göre 0..1)
const LAYOUTS = {
  2: [[0.5, 0.12], [0.5, 0.88]],
  3: [[0.5, 0.12], [0.5, 0.5], [0.5, 0.88]],
  4: [[0.25, 0.12], [0.75, 0.12], [0.25, 0.88], [0.75, 0.88]],
  5: [[0.25, 0.12], [0.75, 0.12], [0.5, 0.5], [0.25, 0.88], [0.75, 0.88]],
  6: [[0.25, 0.12], [0.75, 0.12], [0.25, 0.5], [0.75, 0.5], [0.25, 0.88], [0.75, 0.88]],
  7: [[0.25, 0.12], [0.75, 0.12], [0.5, 0.31], [0.25, 0.5], [0.75, 0.5], [0.25, 0.88], [0.75, 0.88]],
  8: [[0.25, 0.12], [0.75, 0.12], [0.5, 0.31], [0.25, 0.5], [0.75, 0.5], [0.5, 0.69], [0.25, 0.88], [0.75, 0.88]],
  9: [[0.25, 0.12], [0.75, 0.12], [0.25, 0.37], [0.75, 0.37], [0.5, 0.5], [0.25, 0.63], [0.75, 0.63], [0.25, 0.88], [0.75, 0.88]],
  10: [[0.25, 0.12], [0.75, 0.12], [0.5, 0.25], [0.25, 0.37], [0.75, 0.37], [0.25, 0.63], [0.75, 0.63], [0.5, 0.75], [0.25, 0.88], [0.75, 0.88]],
};

export function paintCardFace(w, h, card) {
  if (deck) return paintAtlasFace(w, h, card);
  const { c, g } = canvas(w, h);
  const suit = suitOf(card);
  const rank = rankOf(card);
  const label = RANK_TEXT[rank] || String(rank);
  cardBody(g, w, h);
  // Köşe yazıları: sol üstte değer + işaret, sağ altta ters
  const corner = (flip) => {
    g.save();
    if (flip) { g.translate(w, h); g.rotate(Math.PI); }
    g.fillStyle = INK[suit];
    g.font = `800 ${Math.round(w * 0.26)}px Arial, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'top';
    g.fillText(label, w * 0.17, h * 0.04);
    pip(g, suit, w * 0.17, h * 0.27, Math.round(w * 0.2));
    g.restore();
  };
  corner(false);
  corner(true);
  const ix = w * 0.3;
  const iy = h * 0.12;
  const iw = w * 0.4;
  const ih = h * 0.76;
  if (rank <= 10) {
    for (const [px, py] of LAYOUTS[rank]) pip(g, suit, ix + px * iw, iy + py * ih, Math.round(w * 0.22), py > 0.55);
  } else if (rank === 14) {
    pip(g, suit, w / 2, h / 2, Math.round(w * 0.62));
  } else {
    // Resimli kartlar: renkli çerçeve, büyük harf ve işaret (kendi sade tasarımımız)
    const fx = w * 0.27;
    const fy = h * 0.14;
    const fw = w * 0.46;
    const fh = h * 0.72;
    const frame = g.createLinearGradient(fx, fy, fx + fw, fy + fh);
    frame.addColorStop(0, isRed(suit) ? '#ffe3e6' : '#e5e9ff');
    frame.addColorStop(1, isRed(suit) ? '#ffc2c8' : '#c9d2ff');
    g.fillStyle = frame;
    roundRect(g, fx, fy, fw, fh, w * 0.05);
    g.fill();
    g.strokeStyle = INK[suit];
    g.lineWidth = Math.max(1, w * 0.02);
    g.stroke();
    // Taç / kalkan süsü: sayıya göre değişen küçük şekil
    g.fillStyle = '#e8b730';
    g.beginPath();
    const crownY = fy + fh * 0.2;
    const cw = fw * 0.5;
    g.moveTo(w / 2 - cw / 2, crownY + fh * 0.08);
    for (let k = 0; k <= 4; k++) g.lineTo(w / 2 - cw / 2 + (cw / 4) * k, crownY + (k % 2 ? fh * 0.08 : -fh * 0.02));
    g.lineTo(w / 2 + cw / 2, crownY + fh * 0.08);
    g.closePath();
    if (rank >= 12) g.fill();
    g.fillStyle = INK[suit];
    g.font = `900 ${Math.round(w * 0.36)}px Georgia, "Times New Roman", serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(label, w / 2, fy + fh * 0.55);
    pip(g, suit, w / 2, fy + fh * 0.84, Math.round(w * 0.16));
  }
  return c;
}

// Atlastan kart yüzü: köşeler yuvarlatılır (atlastaki kartlar köşeli), kenara ince çizgi
function paintAtlasFace(w, h, card) {
  const { c, g } = canvas(w, h);
  const cw = deck.naturalWidth / DECK_COLS;
  const ch = deck.naturalHeight / 4;
  const col = card % 13;
  const row = Math.floor(card / 13);
  const r = w * 0.07;
  g.save();
  roundRect(g, 0.5, 0.5, w - 1, h - 1, r);
  g.clip();
  g.fillStyle = '#fff';
  g.fillRect(0, 0, w, h);
  g.imageSmoothingQuality = 'high';
  // Atlastaki kartın dış 1 pikselini (köşeli gri çerçeve) dışarıda bırak
  g.drawImage(deck, col * cw + 1, row * ch + 1, cw - 2, ch - 2, 0, 0, w, h);
  g.restore();
  g.strokeStyle = 'rgba(0,0,0,0.28)';
  g.lineWidth = 1;
  roundRect(g, 0.5, 0.5, w - 1, h - 1, r);
  g.stroke();
  return c;
}

// Kart arkası: beyaz kenar, içinde koyu mor zemin + ince altın çerçeve + sık elmas deseni,
// ortada yuvarlak amblem (Muti'nin M'si). Gerçek iskambil arkalarındaki gibi simetrik ve sakin.
export function paintCardBack(w, h) {
  const { c, g } = canvas(w, h);
  const r = w * 0.07;
  g.fillStyle = '#fbfaf7';
  roundRect(g, 0.5, 0.5, w - 1, h - 1, r);
  g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.3)';
  g.lineWidth = 1;
  g.stroke();
  const m = w * 0.075;
  const iw = w - m * 2;
  const ih = h - m * 2;
  const bg = g.createLinearGradient(0, m, 0, h - m);
  bg.addColorStop(0, '#5a2bc4');
  bg.addColorStop(1, '#2a0f73');
  g.fillStyle = bg;
  roundRect(g, m, m, iw, ih, r * 0.6);
  g.fill();
  g.save();
  roundRect(g, m, m, iw, ih, r * 0.6);
  g.clip();
  // Elmas kafes: iki yönde ince çizgiler
  g.strokeStyle = 'rgba(255,255,255,0.13)';
  g.lineWidth = Math.max(0.6, w * 0.008);
  const step = w * 0.085;
  for (let k = -h; k < w + h; k += step) {
    g.beginPath(); g.moveTo(k, 0); g.lineTo(k + h * 0.6, h); g.stroke();
    g.beginPath(); g.moveTo(k + h * 0.6, 0); g.lineTo(k, h); g.stroke();
  }
  g.restore();
  // İç altın çerçeve
  g.strokeStyle = 'rgba(240,200,110,0.85)';
  g.lineWidth = Math.max(1, w * 0.018);
  roundRect(g, m + w * 0.045, m + w * 0.045, iw - w * 0.09, ih - w * 0.09, r * 0.4);
  g.stroke();
  // Ortadaki amblem
  const er = w * 0.2;
  const em = g.createRadialGradient(w / 2 - er * 0.3, h / 2 - er * 0.3, er * 0.1, w / 2, h / 2, er);
  em.addColorStop(0, '#ffe7a8');
  em.addColorStop(1, '#c89530');
  g.fillStyle = em;
  g.beginPath();
  g.arc(w / 2, h / 2, er, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#3b1596';
  g.font = `900 ${Math.round(er * 1.15)}px Georgia, "Times New Roman", serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('M', w / 2, h / 2 + er * 0.06);
  return c;
}

export function paintCardShadow(w, h) {
  const pad = w * 0.15;
  const { c, g } = canvas(w + pad * 2, h + pad * 2);
  g.shadowColor = 'rgba(0,0,0,0.55)';
  g.shadowBlur = w * 0.12;
  g.fillStyle = 'rgba(0,0,0,0.35)';
  roundRect(g, pad, pad, w, h, w * 0.09);
  g.fill();
  return c;
}

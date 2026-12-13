// Batak dokuları: gece mavisi çerçeveli turkuaz masa (bilardo ve Ludo ile aynı aile), kart yüzleri (52), kart arkası, gölge.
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

// ── Masa: cilalı gece mavisi çerçeve, içinde ışıklı şerit, turkuaz çuha, ortada MUTI yazısı ─────
// T: { x, y, w, h, r, rail } çuhanın alanı; çerçeve bunun dışına taşar. Zemin (oda) CSS'te: .bt-table
export function paintTable(W, H, T) {
  const { c, g } = canvas(W, H);
  const cx = T.x + T.w / 2;
  const cy = T.y + T.h / 2;
  const ring = (pad) => roundRect(g, T.x - pad, T.y - pad, T.w + pad * 2, T.h + pad * 2, T.r + pad);
  g.save();
  g.shadowColor = 'rgba(0, 0, 0, 0.65)';
  g.shadowBlur = 26 * RES;
  g.shadowOffsetY = 10 * RES;
  ring(T.rail);
  g.fillStyle = '#0a2639';
  g.fill();
  g.restore();
  const lacquer = g.createLinearGradient(T.x, T.y, T.x + T.w, T.y + T.h);
  [[0, '#1d5573'], [0.2, '#0d2f47'], [0.48, '#164864'], [0.62, '#0a2639'], [0.85, '#10374f'], [1, '#1a4d69']].forEach(([at, color]) => lacquer.addColorStop(at, color));
  ring(T.rail);
  g.fillStyle = lacquer;
  g.fill();
  g.strokeStyle = 'rgba(190, 245, 250, 0.28)';
  g.lineWidth = 1.2;
  ring(T.rail - 0.6);
  g.stroke();
  // Çuha
  const cloth = g.createRadialGradient(cx, cy, T.w * 0.05, cx, cy, Math.max(T.w, T.h) * 0.62);
  [[0, '#27b4bd'], [0.45, '#148f9d'], [0.8, '#0c697b'], [1, '#084f61']].forEach(([at, color]) => cloth.addColorStop(at, color));
  g.save();
  ring(0);
  g.fillStyle = cloth;
  g.fill();
  g.clip();
  const rand = seeded(42);
  for (let i = 0; i < (T.w * T.h) / 12; i++) {
    g.fillStyle = i % 2 ? 'rgba(255,255,255,0.04)' : 'rgba(0,30,40,0.06)';
    g.fillRect(T.x + rand() * T.w, T.y + rand() * T.h, 0.9, 0.9);
  }
  // Çerçevenin çuhaya düşen gölgesi
  g.strokeStyle = 'rgba(0, 24, 34, 0.5)';
  g.shadowColor = 'rgba(0, 20, 30, 0.9)';
  g.shadowBlur = 14 * RES;
  g.lineWidth = 3;
  ring(1);
  g.stroke();
  g.restore();
  // Işıklı şerit
  g.save();
  g.shadowColor = '#4fe9ee';
  g.shadowBlur = 9 * RES;
  g.strokeStyle = '#7df3f2';
  g.lineWidth = 1.6;
  ring(2.5);
  g.stroke();
  g.restore();
  // İç dikiş ve yazı
  g.strokeStyle = 'rgba(210, 255, 255, 0.13)';
  g.lineWidth = 1.2;
  ring(-16);
  g.stroke();
  g.font = `${Math.round(T.w * 0.2)}px "Lilita One", sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = 'rgba(0, 50, 66, 0.17)';
  g.fillText('MUTI', cx, cy);
  g.strokeStyle = 'rgba(210, 255, 255, 0.12)';
  g.lineWidth = 1;
  g.strokeText('MUTI', cx, cy);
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

// Kart arkası: beyaz kenar, içinde petrol-turkuaz zemin + ince buz mavisi çerçeve + sık elmas deseni,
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
  bg.addColorStop(0, '#1aa3b1');
  bg.addColorStop(1, '#07364a');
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
  g.strokeStyle = 'rgba(185,250,252,0.75)';
  g.lineWidth = Math.max(1, w * 0.018);
  roundRect(g, m + w * 0.045, m + w * 0.045, iw - w * 0.09, ih - w * 0.09, r * 0.4);
  g.stroke();
  // Ortadaki amblem
  const er = w * 0.2;
  const em = g.createRadialGradient(w / 2 - er * 0.3, h / 2 - er * 0.3, er * 0.1, w / 2, h / 2, er);
  em.addColorStop(0, '#d9ffff');
  em.addColorStop(1, '#5ccfd8');
  g.fillStyle = em;
  g.beginPath();
  g.arc(w / 2, h / 2, er, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#063246';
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

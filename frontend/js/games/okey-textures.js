// 101 Okey dokuları: taş yüzü, taş arkası, masa çuhası, ahşap ıstaka, gölge. Hepsi bir kez <canvas>
// üzerine çizilir ve ekran kartına (WebGL) resim olarak verilir; resim dosyası indirilmez.
// Işık hep sol üstten gelir: parlak kenar üstte/solda, kalın gölgeli kenar altta (taşın kalınlığı).
import { RES } from './backgammon-textures.js';

export { RES };

export const TILE_COLORS = ['#cf2027', '#e2a000', '#1689d6', '#18181b'];   // kırmızı, sarı, mavi, siyah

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

function grain(g, w, h, amount, rand) {
  const px = g.getImageData(0, 0, Math.ceil(w * RES), Math.ceil(h * RES));
  const d = px.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rand() - 0.5) * amount;
    d[i] += n; d[i + 1] += n; d[i + 2] += n;
  }
  g.putImageData(px, 0, 0);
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

// Taşın gövdesi (yüz ve arka ortak): kalın alt kenar + yüz plakası
function tileBody(g, w, h, faceTop, faceBottom) {
  const r = w * 0.13;
  const depth = h * 0.07;
  // Kalınlık (alt kenar)
  roundRect(g, 0, depth, w, h - depth, r);
  g.fillStyle = '#b9a27a';
  g.fill();
  // Yüz
  const face = g.createLinearGradient(0, 0, 0, h - depth);
  face.addColorStop(0, faceTop);
  face.addColorStop(1, faceBottom);
  roundRect(g, 0, 0, w, h - depth, r);
  g.fillStyle = face;
  g.fill();
  // Üst/sol parlak kenar
  g.save();
  roundRect(g, 0.8, 0.8, w - 1.6, h - depth - 1.6, r * 0.9);
  g.strokeStyle = 'rgba(255,255,255,0.85)';
  g.lineWidth = 1.2;
  g.stroke();
  g.restore();
  return h - depth;
}

// Taş yüzü. kind: 'num' | 'fake'. Sayı rengi gerçek okey taşlarındaki gibi koyu, hafif kabartma gölgeli
export function paintTileFace(w, h, { color = 0, number = 1, fake = false } = {}) {
  const { c, g } = canvas(w, h);
  const faceH = tileBody(g, w, h, '#ffffff', '#eeece6');
  // Hafif fildişi dokusu
  const rand = seeded(number * 31 + color * 7 + (fake ? 99 : 0));
  g.save();
  roundRect(g, 0, 0, w, faceH, w * 0.13);
  g.clip();
  for (let i = 0; i < 40; i++) {
    g.fillStyle = `rgba(160,130,80,${rand() * 0.05})`;
    g.beginPath();
    g.arc(rand() * w, rand() * faceH, rand() * w * 0.08, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
  if (fake) {
    // Sahte okey: yonca amblemi
    const cx = w / 2;
    const cy = faceH * 0.46;
    const s = w * 0.17;
    g.fillStyle = '#138a52';
    for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
      g.beginPath();
      g.arc(cx + dx * s * 0.85, cy + dy * s * 0.85, s * 0.72, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#0d6b3f';
    g.beginPath();
    g.arc(cx, cy, s * 0.45, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#138a52';
    g.lineWidth = w * 0.06;
    g.beginPath();
    g.moveTo(cx, cy + s * 1.2);
    g.quadraticCurveTo(cx + s * 0.4, cy + s * 2, cx + s * 0.9, cy + s * 2.2);
    g.stroke();
    return c;
  }
  const ink = TILE_COLORS[color];
  const size = w * (number >= 10 ? 0.6 : 0.72);
  g.font = `900 ${size}px "Arial Black", Arial, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const ny = faceH * 0.36;
  g.fillStyle = 'rgba(255,255,255,0.9)';
  g.fillText(String(number), w / 2 + 0.6, ny + 0.9);
  g.fillStyle = ink;
  g.fillText(String(number), w / 2, ny);
  // Altta gri kabartma yuvarlak
  const dot = w * 0.16;
  const dy = faceH * 0.76;
  const grad = g.createRadialGradient(w / 2 + dot * 0.3, dy + dot * 0.3, dot * 0.1, w / 2, dy, dot);
  grad.addColorStop(0, '#f4f3ef');
  grad.addColorStop(1, '#c9c6bd');
  g.fillStyle = grad;
  g.beginPath();
  g.arc(w / 2, dy, dot, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.12)';
  g.lineWidth = 1;
  g.stroke();
  return c;
}

// Taş arkası: krem, hafif baklava deseni ve ortada lacivert amblem
export function paintTileBack(w, h) {
  const { c, g } = canvas(w, h);
  const r = w * 0.13;
  const depth = h * 0.07;
  const faceH = h - depth;
  // Kalınlık (alt kenar), koyu mor
  roundRect(g, 0, depth, w, h - depth, r);
  g.fillStyle = '#2a0c6b';
  g.fill();
  // Yüz: Muti moru degrade
  const face = g.createLinearGradient(0, 0, w, faceH);
  face.addColorStop(0, '#9d6bff');
  face.addColorStop(0.55, '#6d33e0');
  face.addColorStop(1, '#4a1aa8');
  roundRect(g, 0, 0, w, faceH, r);
  g.fillStyle = face;
  g.fill();
  // İnce desen + iç çerçeve
  g.save();
  roundRect(g, w * 0.1, faceH * 0.07, w * 0.8, faceH * 0.86, w * 0.08);
  g.strokeStyle = 'rgba(255,255,255,0.45)';
  g.lineWidth = Math.max(1, w * 0.03);
  g.stroke();
  g.clip();
  g.strokeStyle = 'rgba(255,255,255,0.08)';
  g.lineWidth = 1;
  const step = w * 0.2;
  for (let x = -h; x < w + h; x += step) {
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x + h, h); g.stroke();
    g.beginPath(); g.moveTo(x, h); g.lineTo(x + h, 0); g.stroke();
  }
  g.restore();
  // Ortada "M" amblemi
  const cx = w / 2;
  const cy = faceH / 2;
  g.beginPath();
  g.arc(cx, cy, w * 0.25, 0, Math.PI * 2);
  g.fillStyle = 'rgba(255,255,255,0.16)';
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.6)';
  g.lineWidth = Math.max(1, w * 0.025);
  g.stroke();
  g.fillStyle = '#ffffff';
  g.font = `900 ${Math.round(w * 0.3)}px Arial, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('M', cx, cy + w * 0.01);
  // Üst parlak kenar
  roundRect(g, 0.8, 0.8, w - 1.6, faceH - 1.6, r * 0.9);
  g.strokeStyle = 'rgba(255,255,255,0.5)';
  g.lineWidth = 1.2;
  g.stroke();
  return c;
}

// İşlek taş işareti: yerdeki bir pere işlenebilen taşın altındaki yuvarlağı kırmızı hedefe çevirir
// (101 Plus'taki gibi). Bu taşı atmak +101 cezadır; işaret oyuncuyu uyarır.
export function paintIslek(s) {
  const { c, g } = canvas(s, s);
  const r = s / 2;
  g.beginPath(); g.arc(r, r, r * 0.96, 0, Math.PI * 2); g.fillStyle = '#e11d48'; g.fill();
  g.beginPath(); g.arc(r, r, r * 0.66, 0, Math.PI * 2); g.fillStyle = '#ffffff'; g.fill();
  g.beginPath(); g.arc(r, r, r * 0.38, 0, Math.PI * 2); g.fillStyle = '#e11d48'; g.fill();
  return c;
}

// Yumuşak gölge (taşın altına)
export function paintShadow(w, h) {
  const pad = w * 0.35;
  const { c, g } = canvas(w + pad * 2, h + pad * 2);
  g.filter = `blur(${w * 0.12}px)`;
  roundRect(g, pad, pad + h * 0.06, w, h, w * 0.14);
  g.fillStyle = 'rgba(0,0,0,0.55)';
  g.fill();
  return c;
}

// Okey taşındaki altın yıldız
export function paintStar(s) {
  const { c, g } = canvas(s, s);
  g.translate(s / 2, s / 2);
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? s * 0.22 : s * 0.48;
    const a = (Math.PI / 5) * i - Math.PI / 2;
    g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  g.closePath();
  const grad = g.createLinearGradient(0, -s / 2, 0, s / 2);
  grad.addColorStop(0, '#ffe680');
  grad.addColorStop(1, '#e0a100');
  g.fillStyle = grad;
  g.fill();
  g.strokeStyle = '#8a5b00';
  g.lineWidth = s * 0.05;
  g.stroke();
  return c;
}

// Masa (gerçek 101 salonlarındaki düzen, Muti'nin mor teması): desenli koyu mor zemin; ortada ızgaralı
// SERİ panosu (perler alt alta), yanında bilgi sütunu (gösterge, deste), dar ÇİFT panosu (üç şerit);
// kenarlarda atılan taş yuvaları ve geçiş yönünü gösteren oklar.
const THEME = {
  bg: ['#4a2496', '#2c1166', '#170737'],
  pattern: 'rgba(205,170,255,',
  board: ['#22104f', '#170a3a'],
  grid: 'rgba(190,160,255,0.11)',
  edge: 'rgba(205,175,255,0.6)',
};

function panel(g, b, radius = 8) {
  g.save();
  g.shadowColor = 'rgba(0,0,0,0.5)';
  g.shadowBlur = 12;
  g.shadowOffsetY = 3;
  roundRect(g, b.x, b.y, b.w, b.h, radius);
  const fill = g.createLinearGradient(0, b.y, 0, b.y + b.h);
  fill.addColorStop(0, THEME.board[0]);
  fill.addColorStop(1, THEME.board[1]);
  g.fillStyle = fill;
  g.fill();
  g.restore();
}

function panelEdge(g, b, radius = 8) {
  roundRect(g, b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1, radius);
  g.strokeStyle = THEME.edge;
  g.lineWidth = 1.5;
  g.stroke();
}

function grid(g, b, cell) {
  g.save();
  roundRect(g, b.x, b.y, b.w, b.h, 8);
  g.clip();
  g.strokeStyle = THEME.grid;
  g.lineWidth = 1;
  for (let x = b.x + cell; x < b.x + b.w; x += cell) { g.beginPath(); g.moveTo(Math.round(x) + 0.5, b.y); g.lineTo(Math.round(x) + 0.5, b.y + b.h); g.stroke(); }
  for (let y = b.y + cell; y < b.y + b.h; y += cell) { g.beginPath(); g.moveTo(b.x, Math.round(y) + 0.5); g.lineTo(b.x + b.w, Math.round(y) + 0.5); g.stroke(); }
  g.restore();
}

function watermark(g, cx, cy, size) {
  g.save();
  g.font = `900 ${size}px "Arial Black", Arial, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = 'rgba(200,170,255,0.07)';
  g.fillText('101', cx, cy - size * 0.12);
  g.font = `900 ${size * 0.26}px "Arial Black", Arial, sans-serif`;
  g.fillText('MUTİ', cx, cy + size * 0.5);
  g.restore();
}

function chevron(g, x, y, size, dir) {
  roundRect(g, x - size * 0.55, y - size * 0.7, size * 1.1, size * 1.4, size * 0.2);
  g.fillStyle = 'rgba(20,6,50,0.75)';
  g.fill();
  g.strokeStyle = 'rgba(205,175,255,0.35)';
  g.lineWidth = 1;
  g.stroke();
  g.beginPath();
  g.moveTo(x - size * 0.18 * dir, y - size * 0.35);
  g.lineTo(x + size * 0.18 * dir, y);
  g.lineTo(x - size * 0.18 * dir, y + size * 0.35);
  g.strokeStyle = '#efe6ff';
  g.lineWidth = Math.max(1.5, size * 0.14);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.stroke();
}

export function paintTable(W, H, L) {
  const { c, g } = canvas(W, H);
  const rand = seeded(7);
  const bg = g.createRadialGradient(W / 2, H * 0.42, Math.min(W, H) * 0.1, W / 2, H * 0.42, Math.max(W, H) * 0.78);
  bg.addColorStop(0, THEME.bg[0]);
  bg.addColorStop(0.6, THEME.bg[1]);
  bg.addColorStop(1, THEME.bg[2]);
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  // Desen: tekrarlayan süs (şam kumaşı havası), çok soluk
  const step = Math.max(46, Math.min(W, H) * 0.16);
  g.lineWidth = 1.1;
  for (let y = -step; y < H + step; y += step) {
    for (let x = -step; x < W + step; x += step) {
      const cx = x + ((Math.round(y / step) % 2) ? step / 2 : 0);
      const r = step * 0.3;
      g.strokeStyle = `${THEME.pattern}0.09)`;
      g.fillStyle = `${THEME.pattern}0.05)`;
      for (let k = 0; k < 4; k++) {
        const a = (Math.PI / 2) * k;
        g.beginPath();
        g.moveTo(cx, y);
        g.quadraticCurveTo(cx + Math.cos(a - 0.6) * r * 1.3, y + Math.sin(a - 0.6) * r * 1.3, cx + Math.cos(a) * r * 1.6, y + Math.sin(a) * r * 1.6);
        g.quadraticCurveTo(cx + Math.cos(a + 0.6) * r * 1.3, y + Math.sin(a + 0.6) * r * 1.3, cx, y);
        g.fill();
        g.stroke();
      }
    }
  }
  // Üst şerit
  const top = g.createLinearGradient(0, 0, 0, L.tb);
  top.addColorStop(0, 'rgba(10,2,30,0.6)');
  top.addColorStop(1, 'rgba(10,2,30,0.15)');
  g.fillStyle = top;
  g.fillRect(0, 0, W, L.tb);
  // SERİ panosu
  const cell = Math.max(12, L.tw * 0.5);
  panel(g, L.seri);
  // İki yarı; ızgaranın hücresi yerdeki taşın boyu (taşlar çizgilerin içine oturur)
  const G = L.seriGrid;
  g.save();
  roundRect(g, L.seri.x, L.seri.y, L.seri.w, L.seri.h, 8);
  g.clip();
  g.strokeStyle = THEME.grid;
  g.lineWidth = 1;
  for (let half = 0; half < 2; half++) {
    const hx = G.x0 + half * G.half;
    for (let k = 0; k <= 16; k++) {
      const x = Math.round(hx + k * G.cell) + 0.5;
      g.beginPath(); g.moveTo(x, L.seri.y); g.lineTo(x, L.seri.y + L.seri.h); g.stroke();
    }
    watermark(g, hx + G.half / 2, L.seri.y + L.seri.h / 2, Math.min(L.seri.h * 0.34, G.half * 0.34));
  }
  for (let y = G.y0; y <= L.seri.y + L.seri.h; y += G.rowH) {
    g.beginPath(); g.moveTo(L.seri.x, Math.round(y) + 0.5); g.lineTo(L.seri.x + L.seri.w, Math.round(y) + 0.5); g.stroke();
  }
  // Ortadaki ayırıcı
  const mid = Math.round(G.x0 + G.half) + 0.5;
  g.strokeStyle = 'rgba(205,175,255,0.45)';
  g.lineWidth = 2;
  g.beginPath(); g.moveTo(mid, L.seri.y + 4); g.lineTo(mid, L.seri.y + L.seri.h - 4); g.stroke();
  g.restore();
  panelEdge(g, L.seri);
  // ÇİFT panosu: üç şerit
  panel(g, L.cift);
  grid(g, L.cift, cell);
  g.strokeStyle = 'rgba(205,175,255,0.35)';
  g.lineWidth = 2;
  for (let k = 1; k < 3; k++) {
    const x = Math.round(L.cift.x + (L.cift.w * k) / 3) + 0.5;
    g.beginPath(); g.moveTo(x, L.cift.y + 4); g.lineTo(x, L.cift.y + L.cift.h - 4); g.stroke();
  }
  panelEdge(g, L.cift);
  // Bilgi sütununda gösterge ve deste yuvaları
  for (const p of [L.indicator, L.deck]) {
    roundRect(g, p.x - L.tw * 0.52, p.y - L.th * 0.5, L.tw * 1.04, L.th, 7);
    g.fillStyle = 'rgba(10,2,30,0.4)';
    g.fill();
  }
  // Atılan taş yuvaları + geçiş okları (sağa doğru: taş sağdakine geçer)
  const pw = L.tw * 0.92;
  const ph = L.th * 0.92;
  Object.entries(L.piles).forEach(([rel, p]) => {
    roundRect(g, p.x - pw / 2 - 4, p.y - ph / 2 - 4, pw + 8, ph + 8, 8);
    g.fillStyle = 'rgba(10,2,30,0.45)';
    g.fill();
    g.strokeStyle = 'rgba(205,175,255,0.3)';
    g.setLineDash([4, 3]);
    g.lineWidth = 1;
    g.stroke();
    g.setLineDash([]);
    const left = p.x < W / 2;
    const size = Math.max(12, L.tw * 0.38);
    chevron(g, p.x + (left ? 1 : -1) * (pw / 2 + size * 0.95), p.y, size, left ? 1 : -1);
    void rel;
  });
  // Istakanın arkası: masaya düşen gölge
  const sh = g.createLinearGradient(0, L.rack.y - 16, 0, H);
  sh.addColorStop(0, 'rgba(0,0,0,0)');
  sh.addColorStop(0.3, 'rgba(0,0,0,0.35)');
  sh.addColorStop(1, 'rgba(0,0,0,0.55)');
  g.fillStyle = sh;
  g.fillRect(0, L.rack.y - 16, W, H - L.rack.y + 16);
  grain(g, W, H, 6, rand);
  return c;
}

// Istaka: iki raflı cilalı ahşap; raf dudakları taşların durduğu yer
export function paintRack(w, h, shelves) {
  const { c, g } = canvas(w, h);
  const rand = seeded(21);
  const r = h * 0.08;
  const body = g.createLinearGradient(0, 0, 0, h);
  body.addColorStop(0, '#d9a05e');
  body.addColorStop(0.45, '#b7783c');
  body.addColorStop(1, '#8a5222');
  roundRect(g, 0, 0, w, h, r);
  g.fillStyle = body;
  g.fill();
  g.save();
  roundRect(g, 0, 0, w, h, r);
  g.clip();
  for (let i = 0; i < 90; i++) {
    g.strokeStyle = `rgba(${rand() > 0.5 ? '255,210,150' : '40,15,3'},${0.05 + rand() * 0.08})`;
    g.lineWidth = 0.5 + rand() * 1.2;
    const y = rand() * h;
    g.beginPath();
    g.moveTo(0, y);
    g.bezierCurveTo(w * 0.33, y + (rand() - 0.5) * 8, w * 0.66, y + (rand() - 0.5) * 8, w, y + (rand() - 0.5) * 6);
    g.stroke();
  }
  // Raflar: taşın oturduğu çıkıntı (üstü parlak, altı gölgeli)
  for (const y of shelves) {
    const lip = h * 0.06;
    const grad = g.createLinearGradient(0, y, 0, y + lip);
    grad.addColorStop(0, '#f0c48a');
    grad.addColorStop(1, '#6e3d14');
    g.fillStyle = grad;
    g.fillRect(0, y, w, lip);
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.fillRect(0, y + lip, w, lip * 0.6);
  }
  g.restore();
  roundRect(g, 1, 1, w - 2, h - 2, r);
  g.strokeStyle = 'rgba(255,220,170,0.35)';
  g.lineWidth = 1.5;
  g.stroke();
  grain(g, w, h, 12, rand);
  return c;
}

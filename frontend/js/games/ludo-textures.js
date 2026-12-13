// Ludo dokuları: zemin, tahta, taşlar, zar. Tahta ve taşlar bir kez <canvas> üzerine kodla çizilir ve ekran
// kartına (WebGL) resim olarak verilir. Zarın yuvarlanma kareleri kendi 3D sahnemizden üretilmiştir
// (assets/games3d/dice.webp; üretim: tools/game-art).
//
// KABARTMA: her parçanın altında koyu bir "kalınlık" şeridi vardır ve hep EKRANIN altına bakar. Tahta oyuncunun
// rengine göre döndüğü için resim sonradan döndürülmez (kalınlık yana bakardı); `turns` kadar dönmüş hali çizilir.
import { RES } from './backgammon-textures.js';
import { BASES, LANES, PATH, SAFE_SQUARES, SLOT_OFFSETS, COLOR_CSS, startSquare } from './ludo-rules.js';

export { RES };
export const BOARD_PAD = 0.5;        // tahtanın çevresindeki koyu çerçeve (kare biriminde)
export const PAWN_RATIO = 1.16;      // taş resminin boyu / eni (alttaki kalınlık için)
export const DIE_FRAMES = 20;        // zar atlası: satır = gelen sayı (1-6), sütun = yuvarlanmanın karesi
const DIE_CELL = 144;

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w * RES));
  c.height = Math.max(1, Math.ceil(h * RES));
  const g = c.getContext('2d');
  g.scale(RES, RES);
  return { c, g };
}

function box(g, x, y, w, h, r, fill) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fillStyle = fill;
  g.fill();
}

// Rengi açar (+) ya da koyulaştırır (-): -1..1
function shade(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const mix = (v) => Math.round(amount >= 0 ? v + (255 - v) * amount : v * (1 + amount));
  return `rgb(${mix((n >> 16) & 255)},${mix((n >> 8) & 255)},${mix(n & 255)})`;
}

function vertical(g, y, h, top, bottom) {
  const grad = g.createLinearGradient(0, y, 0, y + h);
  grad.addColorStop(0, top);
  grad.addColorStop(1, bottom);
  return grad;
}

function starPath(g, x, y, r, inner = 0.5) {
  g.beginPath();
  for (let k = 0; k < 10; k++) {
    const a = -Math.PI / 2 + (k * Math.PI) / 5;
    const rr = k % 2 ? r * inner : r;
    g.lineTo(x + rr * Math.cos(a), y + rr * Math.sin(a));
  }
  g.closePath();
}

// Taç: Muti'nin Ludo taşı simgesi
function crown(g, x, y, s, fill) {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.fillStyle = fill;
  g.strokeStyle = fill;
  g.lineWidth = 0.1;
  g.lineJoin = 'round';
  g.beginPath();
  for (const [px, py] of [[-0.36, 0.2], [-0.46, -0.2], [-0.2, 0], [0, -0.36], [0.2, 0], [0.46, -0.2], [0.36, 0.2]]) g.lineTo(px, py);
  g.closePath();
  g.fill();
  g.stroke();
  for (const [cx, cy] of [[-0.48, -0.26], [0, -0.43], [0.48, -0.26]]) {
    g.beginPath();
    g.arc(cx, cy, 0.09, 0, Math.PI * 2);
    g.fill();
  }
  g.beginPath();
  g.roundRect(-0.41, 0.31, 0.82, 0.13, 0.05);
  g.fill();
  g.restore();
}

// ── Zemin: koyu turkuaz-lacivert, çok soluk oyun şekilleri ──────────────────
export function paintBackground(W, H) {
  const { c, g } = canvas(W, H);
  const bg = g.createRadialGradient(W / 2, H * 0.4, 10, W / 2, H * 0.45, Math.max(W, H) * 0.72);
  bg.addColorStop(0, '#17708a');
  bg.addColorStop(0.45, '#0d3f58');
  bg.addColorStop(1, '#061726');
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  const soft = 'rgba(140, 235, 250, 0.045)';
  const step = 86;
  for (let row = 0; row * step < H + step; row++) {
    for (let col = -1; col * step < W + step; col++) {
      g.save();
      g.translate(col * step + (row % 2 ? step / 2 : 0) + 20, row * step + 30);
      g.rotate(((row * 7 + col * 5) % 8) * 0.2);
      g.fillStyle = soft;
      const kind = (row * 2 + col + 40) % 4;
      if (kind === 0) {
        box(g, -17, -17, 34, 34, 8, soft);
      } else if (kind === 1) {
        starPath(g, 0, 0, 21);
        g.fill();
      } else if (kind === 2) {
        box(g, -6, -19, 12, 38, 4, soft);
        box(g, -19, -6, 13, 12, 3, soft);
        box(g, 6, -6, 13, 12, 3, soft);
      } else {
        g.beginPath();
        g.arc(0, 0, 18, 0, Math.PI * 2);
        g.fill();
      }
      g.restore();
    }
  }
  return c;
}

// ── Tahta: 15 × 15 kare (kenarı S) + çevresinde BOARD_PAD karelik çerçeve ───
export function paintBoard(S, turns = 0) {
  const u = S / 15;
  const pad = BOARD_PAD * u;
  const { c, g } = canvas(S + pad * 2, S + pad * 2);
  g.translate(pad, pad);

  // Izgara noktasını ([satır, sütun], kesirli olabilir) saat yönünde `turns` çeyrek döndürür
  const turn = (r, col) => {
    let p = [r, col];
    for (let i = 0; i < turns; i++) p = [p[1], 15 - p[0]];
    return p;
  };
  // Karenin sol üst köşesi (piksel)
  const cell = (r, col) => {
    const [rr, cc] = turn(r + 0.5, col + 0.5);
    return [(cc - 0.5) * u, (rr - 0.5) * u];
  };
  const angleOf = (dr, dc) => Math.atan2(dr, dc) + (turns * Math.PI) / 2;

  // Çerçeve: koyu lacivert tepsi
  box(g, -pad, -pad, S + pad * 2, S + pad * 2, u * 0.95, '#04121f');
  box(g, -pad, -pad, S + pad * 2, S + pad * 2 - u * 0.14, u * 0.95, vertical(g, -pad, S, '#0f3a55', '#0a2a41'));
  g.strokeStyle = 'rgba(120, 225, 245, 0.28)';
  g.lineWidth = Math.max(1, u * 0.05);
  g.beginPath();
  g.roundRect(-pad + u * 0.05, -pad + u * 0.05, S + pad * 2 - u * 0.1, S + pad * 2 - u * 0.24, u * 0.9);
  g.stroke();

  // Yolun dört kolu: zemin + altındaki kalınlık
  for (const [r, col, h, w] of [[0, 6, 6, 3], [9, 6, 6, 3], [6, 0, 3, 6], [6, 9, 3, 6]]) {
    const [r1, c1] = turn(r, col);
    const [r2, c2] = turn(r + h, col + w);
    const x = Math.min(c1, c2) * u;
    const y = Math.min(r1, r2) * u;
    const ww = Math.abs(c2 - c1) * u;
    const hh = Math.abs(r2 - r1) * u;
    box(g, x, y + u * 0.13, ww, hh, u * 0.28, '#5f8296');
    box(g, x, y, ww, hh, u * 0.28, '#b9cdd8');
  }

  // Kareler. Kolların dış köşelerindeki kareler dışa bakan köşesinden yuvarlatılır
  const line = u * 0.028;
  const square = (r, col, top, bottom) => {
    const [x, y] = cell(r, col);
    const sc = Math.round(x / u);
    const sr = Math.round(y / u);
    const round = (rr, cc) => (sr === rr && sc === cc ? u * 0.27 : u * 0.07);
    const radius = [
      Math.max(round(0, 6), round(6, 0), round(9, 99)),       // sol üst
      Math.max(round(0, 8), round(6, 14)),                    // sağ üst
      Math.max(round(14, 8), round(8, 14)),                   // sağ alt
      Math.max(round(14, 6), round(8, 0)),                    // sol alt
    ];
    g.beginPath();
    g.roundRect(x + line, y + line, u - line * 2, u - line * 2, radius);
    g.fillStyle = vertical(g, y, u, top, bottom);
    g.fill();
    return [x + u / 2, y + u / 2];
  };

  const arrow = (x, y, angle, size, fill) => {
    g.save();
    g.translate(x, y);
    g.rotate(angle);
    g.fillStyle = fill;
    g.strokeStyle = fill;
    g.lineJoin = 'round';
    g.lineWidth = size * 0.1;
    g.beginPath();
    for (const [px, py] of [[0.46, 0], [0.02, -0.4], [0.02, -0.15], [-0.42, -0.15], [-0.42, 0.15], [0.02, 0.15], [0.02, 0.4]]) g.lineTo(px * size, py * size);
    g.closePath();
    g.fill();
    g.stroke();
    g.restore();
  };

  const starts = new Map([0, 1, 2, 3].map((color) => [startSquare(color), color]));
  PATH.forEach(([r, col], index) => {
    const color = starts.get(index);
    const [nr, nc] = PATH[(index + 1) % PATH.length];
    if (color !== undefined) {
      const [x, y] = square(r, col, shade(COLOR_CSS[color], 0.16), COLOR_CSS[color]);
      arrow(x, y, angleOf(nr - r, nc - col), u * 0.62, 'rgba(255,255,255,0.92)');
    } else if (SAFE_SQUARES.has(index)) {
      const [x, y] = square(r, col, '#a9c3cf', '#8fadbc');
      starPath(g, x, y + u * 0.04, u * 0.34);
      g.fillStyle = 'rgba(30, 70, 92, 0.35)';
      g.fill();
      starPath(g, x, y, u * 0.34);
      g.fillStyle = '#f3fbff';
      g.fill();
    } else {
      square(r, col, '#ffffff', '#eef6fa');
    }
  });
  LANES.forEach((cells, color) => cells.forEach(([r, col]) => square(r, col, shade(COLOR_CSS[color], 0.1), shade(COLOR_CSS[color], -0.04))));
  // Ev yoluna dönüş okları (kolun ucundaki orta kare)
  [[14, 7, -1, 0], [7, 0, 0, 1], [0, 7, 1, 0], [7, 14, 0, -1]].forEach(([r, col, dr, dc], color) => {
    const [x, y] = cell(r, col);
    arrow(x + u / 2, y + u / 2, angleOf(dr, dc), u * 0.62, COLOR_CSS[color]);
  });

  // Evler: kalınlık → üst yüz → açık iç kutu → dört çukur
  BASES.forEach(([r0, c0], color) => {
    const base = COLOR_CSS[color];
    const [r, col] = turn(r0 + 3, c0 + 3);
    const x = (col - 3) * u + u * 0.14;
    const y = (r - 3) * u + u * 0.1;
    const w = u * 5.72;
    const face = w - u * 0.12;
    box(g, x, y + u * 0.2, w, face, u * 0.72, shade(base, -0.42));
    box(g, x, y, w, face, u * 0.72, vertical(g, y, face, shade(base, 0.1), shade(base, -0.12)));
    g.strokeStyle = vertical(g, y, face, 'rgba(255,255,255,0.6)', 'rgba(255,255,255,0.04)');
    g.lineWidth = u * 0.07;
    g.beginPath();
    g.roundRect(x + u * 0.04, y + u * 0.04, w - u * 0.08, face - u * 0.08, u * 0.68);
    g.stroke();
    const m = u * 0.66;
    box(g, x + m, y + m - u * 0.05, w - m * 2, face - m * 2 + u * 0.05, u * 0.5, shade(base, -0.2));
    box(g, x + m, y + m, w - m * 2, face - m * 2, u * 0.5, vertical(g, y + m, face - m * 2, shade(base, 0.3), shade(base, 0.2)));
    SLOT_OFFSETS.forEach(([dr, dc]) => {
      const [sr, sc] = turn(r0 + dr, c0 + dc);
      const cx = sc * u;
      const cy = sr * u;
      g.beginPath();
      g.arc(cx, cy + u * 0.05, u * 0.66, 0, Math.PI * 2);
      g.fillStyle = 'rgba(255,255,255,0.4)';
      g.fill();
      g.beginPath();
      g.arc(cx, cy, u * 0.66, 0, Math.PI * 2);
      g.fillStyle = vertical(g, cy - u * 0.66, u * 1.32, shade(base, -0.42), shade(base, -0.24));
      g.fill();
    });
  });

  // Evden çıkış kapısı: evin kenarından çıkış karesine uzanan şerit (yürüyüş yönünde çift ok)
  [[13, 5.3, 0, 1], [5.3, 1, 1, 0], [1, 8.7, 0, -1], [8.7, 13, -1, 0]].forEach(([r, col, dr, dc], color) => {
    const [x, y] = cell(r, col);
    const flat = (dc !== 0) !== (turns % 2 === 1);      // ekranda yatay mı duruyor
    const w = flat ? u * 0.62 : u * 0.94;
    const h = flat ? u * 0.94 : u * 0.62;
    const cx = x + u / 2;
    const cy = y + u / 2;
    box(g, cx - w / 2, cy - h / 2, w, h, u * 0.08, shade(COLOR_CSS[color], 0.2));
    g.save();
    g.translate(cx, cy);
    g.rotate(angleOf(dr, dc));
    g.strokeStyle = shade(COLOR_CSS[color], -0.22);
    g.lineWidth = u * 0.1;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    for (const dx of [-0.14, 0.1]) {
      g.beginPath();
      g.moveTo((dx - 0.07) * u, -0.27 * u);
      g.lineTo((dx + 0.07) * u, 0);
      g.lineTo((dx - 0.07) * u, 0.27 * u);
      g.stroke();
    }
    g.restore();
  });

  // Orta: dört renkli üçgen
  const mid = 7.5 * u;
  const point = (r, col) => {
    const [rr, cc] = turn(r, col);
    return [cc * u, rr * u];
  };
  [[[9, 6], [9, 9]], [[6, 6], [9, 6]], [[6, 6], [6, 9]], [[6, 9], [9, 9]]].forEach(([a, b], color) => {
    const grad = g.createRadialGradient(mid, mid, 0, mid, mid, u * 1.8);
    grad.addColorStop(0, shade(COLOR_CSS[color], -0.14));
    grad.addColorStop(1, shade(COLOR_CSS[color], 0.14));
    g.beginPath();
    g.moveTo(...point(...a));
    g.lineTo(...point(...b));
    g.lineTo(mid, mid);
    g.closePath();
    g.fillStyle = grad;
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.5)';
    g.lineWidth = u * 0.04;
    g.stroke();
  });
  return c;
}

// ── Taş: kalın yuvarlak pul, renkli halka, beyaz yüz ve taç ─────────────────
export function paintPawn(size, color) {
  const { c, g } = canvas(size, size * PAWN_RATIO);
  const base = COLOR_CSS[color];
  const cx = size / 2;
  const r = size * 0.45;
  const cy = r + size * 0.03;
  const thick = size * 0.13;
  const disc = (y, rr, fill) => {
    g.beginPath();
    g.arc(cx, y, rr, 0, Math.PI * 2);
    g.fillStyle = fill;
    g.fill();
  };
  disc(cy + thick, r, shade(base, -0.48));
  g.fillRect(cx - r, cy, r * 2, thick);
  disc(cy, r, vertical(g, cy - r, r * 2, shade(base, 0.22), shade(base, -0.06)));
  g.strokeStyle = 'rgba(255,255,255,0.7)';
  g.lineWidth = size * 0.028;
  g.beginPath();
  g.arc(cx, cy, r - size * 0.02, Math.PI * 1.08, Math.PI * 1.92);
  g.stroke();
  disc(cy + size * 0.015, r * 0.76, shade(base, -0.3));
  disc(cy + size * 0.03, r * 0.73, vertical(g, cy - r * 0.7, r * 1.5, '#ffffff', '#e6f1f6'));
  crown(g, cx, cy + size * 0.045, r * 1.02, shade(base, -0.08));
  return c;
}

// Ortası dolu/boş yumuşak daireler: gölge, halka ve parçacık aynı yöntemle çizilir
function softDisc(size, stops, inner = 0) {
  const { c, g } = canvas(size, size);
  const r = size / 2;
  const grad = g.createRadialGradient(r, r, r * inner, r, r, r);
  stops.forEach(([at, color]) => grad.addColorStop(at, color));
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return c;
}

// Taşın yerdeki gölgesi (taş zıplayınca yerde kalır; yükseklik duygusunu bu verir)
export const paintShadow = (size) => softDisc(size, [[0, 'rgba(2,18,30,0.55)'], [1, 'rgba(2,18,30,0)']], 0.35);
// Oynanabilir taşın çevresindeki parlak halka
export const paintRing = (size) => softDisc(size, [[0, 'rgba(255,250,200,0)'], [0.5, 'rgba(255,250,200,0.95)'], [1, 'rgba(255,240,150,0)']], 0.55);
// Parçacık (yeme, eve girme, kareye basma); rengi motor verir
export const paintSpark = (size) => softDisc(size, [[0, '#fff'], [0.45, 'rgba(255,255,255,0.9)'], [1, 'rgba(255,255,255,0)']]);

// Zar kutusu: sırası gelenin yanındaki koyu yuva; ucu oyuncunun fotoğrafını gösterir (-1 sola, 1 sağa)
export function paintTray(size, side) {
  const tip = size * 0.12;
  const { c, g } = canvas(size + tip * 2, size);
  g.fillStyle = vertical(g, 0, size, '#0c3048', '#071f32');
  g.strokeStyle = 'rgba(120, 225, 245, 0.4)';
  g.lineWidth = 1.5;
  g.beginPath();
  g.roundRect(tip, 1, size, size - 2, size * 0.2);
  g.fill();
  g.stroke();
  const x = side < 0 ? tip + 1 : tip + size - 1;
  g.beginPath();
  g.moveTo(x, size * 0.38);
  g.lineTo(x + side * tip, size / 2);
  g.lineTo(x, size * 0.62);
  g.closePath();
  g.fill();
  return c;
}

// ── Zar ─────────────────────────────────────────────────────────────────────
let diceImage = null;
export function loadDice() {
  diceImage ||= new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => { diceImage = null; resolve(null); };     // inemedi: düz zar çizilir, oyun sürer
    img.src = new URL('../../assets/games3d/dice.webp', import.meta.url).href;
  });
  return diceImage;
}

// Atlastaki bir kare, tam ekrandaki boyuna küçültülmüş (ekran kartı küçültürse kenarlar tırtıklı olur)
export function paintDieFrame(img, size, value, frame) {
  const { c, g } = canvas(size, size);
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, frame * DIE_CELL, (value - 1) * DIE_CELL, DIE_CELL, DIE_CELL, 0, 0, size, size);
  return c;
}

const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
export function paintFlatDie(size, value) {
  const { c, g } = canvas(size, size);
  const m = size * 0.12;
  box(g, m, m, size - m * 2, size - m * 2, size * 0.15, vertical(g, 0, size, '#ffffff', '#dbe7ee'));
  g.fillStyle = '#0b2233';
  PIPS[value].forEach((i) => {
    g.beginPath();
    g.arc(size * (0.3 + (i % 3) * 0.2), size * (0.3 + Math.floor(i / 3) * 0.2), size * 0.065, 0, Math.PI * 2);
    g.fill();
  });
  return c;
}

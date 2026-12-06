// Ludo dokuları: zemin, tahta, piyonlar, zar. Hepsi bir kez <canvas> üzerine kodla çizilir ve ekran kartına
// (WebGL) resim olarak verilir; resim dosyası indirilmez. Işık hep sol üstten (parlaklık sol üstte, gölge sağ altta).
import { RES } from './backgammon-textures.js';
import { BASES, LANES, PATH, SAFE_SQUARES, SLOT_OFFSETS, COLOR_CSS, startSquare } from './ludo-rules.js';

export { RES };

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w * RES));
  c.height = Math.max(1, Math.ceil(h * RES));
  const g = c.getContext('2d');
  g.scale(RES, RES);
  return { c, g };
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

// Rengi açar (+) ya da koyulaştırır (-): -1..1
function shade(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const mix = (v) => Math.round(amount >= 0 ? v + (255 - v) * amount : v * (1 + amount));
  const r = mix((n >> 16) & 255);
  const gg = mix((n >> 8) & 255);
  const b = mix(n & 255);
  return `rgb(${r},${gg},${b})`;
}

// ── Zemin: koyu mor, ince altıgen desen ─────────────────────────────────────
export function paintBackground(W, H) {
  const { c, g } = canvas(W, H);
  const bg = g.createRadialGradient(W / 2, H * 0.42, 10, W / 2, H * 0.45, Math.max(W, H) * 0.8);
  bg.addColorStop(0, '#5b3fd6');
  bg.addColorStop(0.55, '#3d23a8');
  bg.addColorStop(1, '#22126b');
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  // Altıgen petek deseni (çok soluk)
  const r = 18;
  const hw = Math.sqrt(3) * r;
  g.strokeStyle = 'rgba(255,255,255,0.045)';
  g.lineWidth = 1.2;
  for (let row = -1; row * r * 1.5 < H + r; row++) {
    for (let col = -1; col * hw < W + hw; col++) {
      const cx = col * hw + (row % 2 ? hw / 2 : 0);
      const cy = row * r * 1.5;
      g.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = Math.PI / 6 + (k * Math.PI) / 3;
        const px = cx + r * Math.cos(a);
        const py = cy + r * Math.sin(a);
        if (k) g.lineTo(px, py); else g.moveTo(px, py);
      }
      g.closePath();
      g.stroke();
    }
  }
  return c;
}

// ── Tahta (S × S, 15 × 15 kare) ─────────────────────────────────────────────
function cellCircle(g, x, y, r, top, bottom) {
  g.save();
  g.shadowColor = 'rgba(10, 0, 40, 0.45)';
  g.shadowOffsetY = r * 0.14;
  g.shadowBlur = r * 0.25;
  const grad = g.createLinearGradient(x, y - r, x, y + r);
  grad.addColorStop(0, top);
  grad.addColorStop(1, bottom);
  g.fillStyle = grad;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
  g.restore();
  // Üstte ince parlama
  g.strokeStyle = 'rgba(255,255,255,0.55)';
  g.lineWidth = Math.max(1, r * 0.08);
  g.beginPath();
  g.arc(x, y, r * 0.86, Math.PI * 1.1, Math.PI * 1.9);
  g.stroke();
}

function star(g, x, y, r, fill) {
  g.beginPath();
  for (let k = 0; k < 10; k++) {
    const a = -Math.PI / 2 + (k * Math.PI) / 5;
    const rr = k % 2 ? r * 0.45 : r;
    const px = x + rr * Math.cos(a);
    const py = y + rr * Math.sin(a);
    if (k) g.lineTo(px, py); else g.moveTo(px, py);
  }
  g.closePath();
  g.fillStyle = fill;
  g.fill();
}

// Çıkış karesindeki ok (yolun gidiş yönüne bakar)
function arrow(g, x, y, size, angle, fill) {
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  g.fillStyle = fill;
  g.beginPath();
  g.moveTo(size * 0.55, 0);
  g.lineTo(-size * 0.1, -size * 0.45);
  g.lineTo(-size * 0.1, -size * 0.18);
  g.lineTo(-size * 0.5, -size * 0.18);
  g.lineTo(-size * 0.5, size * 0.18);
  g.lineTo(-size * 0.1, size * 0.18);
  g.lineTo(-size * 0.1, size * 0.45);
  g.closePath();
  g.fill();
  g.restore();
}

function chevrons(g, x, y, size, angle, fill) {
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  g.strokeStyle = fill;
  g.lineWidth = size * 0.16;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (const dx of [-0.22, 0.12]) {
    g.beginPath();
    g.moveTo((dx - 0.12) * size, -0.28 * size);
    g.lineTo((dx + 0.12) * size, 0);
    g.lineTo((dx - 0.12) * size, 0.28 * size);
    g.stroke();
  }
  g.restore();
}

export function paintBoard(S) {
  const { c, g } = canvas(S, S);
  const u = S / 15;
  const at = (r, col) => [col * u + u / 2, r * u + u / 2];

  // Evler (köşelerdeki 6 × 6 renkli kutular)
  BASES.forEach(([r0, c0], color) => {
    const base = COLOR_CSS[color];
    const x = c0 * u + u * 0.12;
    const y = r0 * u + u * 0.12;
    const w = u * 6 - u * 0.24;
    g.save();
    g.shadowColor = 'rgba(10,0,40,0.5)';
    g.shadowOffsetY = u * 0.12;
    g.shadowBlur = u * 0.3;
    const outer = g.createLinearGradient(x, y, x, y + w);
    outer.addColorStop(0, shade(base, 0.22));
    outer.addColorStop(1, shade(base, -0.18));
    g.fillStyle = outer;
    roundRect(g, x, y, w, w, u * 0.7);
    g.fill();
    g.restore();
    g.strokeStyle = 'rgba(255,255,255,0.35)';
    g.lineWidth = u * 0.06;
    roundRect(g, x + u * 0.05, y + u * 0.05, w - u * 0.1, w - u * 0.1, u * 0.66);
    g.stroke();
    // İç kutu (açık renk)
    const ix = x + u * 0.65;
    const iw = w - u * 1.3;
    const inner = g.createLinearGradient(ix, ix, ix, ix + iw);
    inner.addColorStop(0, shade(base, 0.08));
    inner.addColorStop(1, shade(base, -0.05));
    g.fillStyle = inner;
    roundRect(g, ix, y + u * 0.65, iw, iw, u * 0.45);
    g.fill();
    // Dört yuva (içe gömülü delik)
    SLOT_OFFSETS.forEach(([dr, dc]) => {
      const cx = (c0 + dc) * u;
      const cy = (r0 + dr) * u;
      const hole = g.createRadialGradient(cx - u * 0.12, cy - u * 0.16, u * 0.1, cx, cy, u * 0.72);
      hole.addColorStop(0, shade(base, -0.42));
      hole.addColorStop(1, shade(base, -0.18));
      g.fillStyle = hole;
      g.beginPath();
      g.arc(cx, cy, u * 0.68, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.35)';
      g.lineWidth = u * 0.05;
      g.beginPath();
      g.arc(cx, cy, u * 0.68, Math.PI * 0.15, Math.PI * 0.85);
      g.stroke();
    });
  });

  // Ev yolları: renkli, kenarları yuvarlak şerit
  LANES.forEach((cells, color) => {
    const base = COLOR_CSS[color];
    const rs = cells.map(([r]) => r);
    const cs = cells.map(([, col]) => col);
    const x = Math.min(...cs) * u + u * 0.08;
    const y = Math.min(...rs) * u + u * 0.08;
    const w = (Math.max(...cs) - Math.min(...cs) + 1) * u - u * 0.16;
    const h = (Math.max(...rs) - Math.min(...rs) + 1) * u - u * 0.16;
    g.save();
    g.shadowColor = 'rgba(10,0,40,0.4)';
    g.shadowOffsetY = u * 0.1;
    g.shadowBlur = u * 0.2;
    const grad = g.createLinearGradient(x, y, x + (w > h ? 0 : w), y + (w > h ? h : 0));
    grad.addColorStop(0, shade(base, 0.25));
    grad.addColorStop(1, shade(base, -0.12));
    g.fillStyle = grad;
    roundRect(g, x, y, w, h, u * 0.3);
    g.fill();
    g.restore();
    // Karelere ayıran ince çizgiler
    g.strokeStyle = 'rgba(255,255,255,0.35)';
    g.lineWidth = u * 0.04;
    cells.slice(1).forEach(([r, col], i) => {
      const [pr, pc] = cells[i];
      const mx = ((col + pc) / 2 + 0.5) * u;
      const my = ((r + pr) / 2 + 0.5) * u;
      g.beginPath();
      if (r === pr) { g.moveTo(mx, y + u * 0.15); g.lineTo(mx, y + h - u * 0.15); } else { g.moveTo(x + u * 0.15, my); g.lineTo(x + w - u * 0.15, my); }
      g.stroke();
    });
  });

  // Ortak yol kareleri (beyaz yuvarlaklar), çıkış kareleri renkli + ok, güvenli kareler yıldızlı
  const starts = new Map([0, 1, 2, 3].map((color) => [startSquare(color), color]));
  PATH.forEach(([r, col], index) => {
    const [x, y] = at(r, col);
    const color = starts.get(index);
    if (color !== undefined) {
      cellCircle(g, x, y, u * 0.44, shade(COLOR_CSS[color], 0.3), shade(COLOR_CSS[color], -0.15));
      const [nr, nc] = PATH[(index + 1) % PATH.length];
      arrow(g, x, y, u * 0.5, Math.atan2(nr - r, nc - col), 'rgba(255,255,255,0.95)');
    } else if (SAFE_SQUARES.has(index)) {
      cellCircle(g, x, y, u * 0.44, '#e9edf7', '#b9c1d6');
      star(g, x, y + u * 0.02, u * 0.27, '#9aa4bd');
      star(g, x, y, u * 0.24, '#f6f8ff');
    } else {
      cellCircle(g, x, y, u * 0.44, '#ffffff', '#cdd4e6');
    }
  });

  // Ev yollarının girişindeki çift ok (ortak yolun dışında, yolun başında)
  [[7, 0, 0], [0, 7, Math.PI / 2], [7, 14, Math.PI], [14, 7, -Math.PI / 2]].forEach(([r, col, angle], i) => {
    const color = [1, 2, 3, 0][i];
    const [x, y] = at(r, col);
    cellCircle(g, x, y, u * 0.44, shade(COLOR_CSS[color], 0.45), shade(COLOR_CSS[color], 0.05));
    chevrons(g, x, y, u * 0.62, angle, 'rgba(255,255,255,0.95)');
  });

  // Orta: dört renkli üçgen (her renk kendi ev yolunun ucunda)
  const cx = 7.5 * u;
  const cy = 7.5 * u;
  const h = 1.5 * u;
  const tri = [
    [0, [[cx - h, cy + h], [cx + h, cy + h]]],            // yeşil (alt)
    [1, [[cx - h, cy - h], [cx - h, cy + h]]],            // sarı (sol)
    [2, [[cx - h, cy - h], [cx + h, cy - h]]],            // mavi (üst)
    [3, [[cx + h, cy - h], [cx + h, cy + h]]],            // kırmızı (sağ)
  ];
  g.save();
  g.shadowColor = 'rgba(10,0,40,0.45)';
  g.shadowBlur = u * 0.3;
  g.shadowOffsetY = u * 0.1;
  g.fillStyle = '#ffffff';
  roundRect(g, cx - h - u * 0.05, cy - h - u * 0.05, h * 2 + u * 0.1, h * 2 + u * 0.1, u * 0.25);
  g.fill();
  g.restore();
  for (const [color, [[ax, ay], [bx, by]]] of tri) {
    const grad = g.createLinearGradient(ax, ay, cx, cy);
    grad.addColorStop(0, shade(COLOR_CSS[color], 0.15));
    grad.addColorStop(1, shade(COLOR_CSS[color], -0.2));
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(ax, ay);
    g.lineTo(bx, by);
    g.lineTo(cx, cy);
    g.closePath();
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.7)';
    g.lineWidth = u * 0.05;
    g.stroke();
  }
  return c;
}

// ── Piyon: yuvarlak taban + çan gövde + baş; parlak plastik ─────────────────
export function paintPawn(size, color) {
  const w = size;
  const h = size * 1.25;
  const { c, g } = canvas(w, h);
  const base = COLOR_CSS[color];
  const cx = w / 2;
  // Gölge
  g.fillStyle = 'rgba(10,0,30,0.38)';
  g.beginPath();
  g.ellipse(cx + w * 0.04, h * 0.88, w * 0.38, h * 0.08, 0, 0, Math.PI * 2);
  g.fill();
  // Taban
  const foot = g.createLinearGradient(0, h * 0.74, 0, h * 0.9);
  foot.addColorStop(0, shade(base, 0.1));
  foot.addColorStop(1, shade(base, -0.45));
  g.fillStyle = foot;
  g.beginPath();
  g.ellipse(cx, h * 0.8, w * 0.36, h * 0.085, 0, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.9)';
  g.lineWidth = w * 0.045;
  g.stroke();
  // Gövde (çan)
  const body = g.createLinearGradient(cx - w * 0.3, 0, cx + w * 0.3, 0);
  body.addColorStop(0, shade(base, 0.35));
  body.addColorStop(0.45, base);
  body.addColorStop(1, shade(base, -0.4));
  g.fillStyle = body;
  g.beginPath();
  g.moveTo(cx - w * 0.31, h * 0.79);
  g.bezierCurveTo(cx - w * 0.3, h * 0.6, cx - w * 0.12, h * 0.52, cx - w * 0.11, h * 0.4);
  g.lineTo(cx + w * 0.11, h * 0.4);
  g.bezierCurveTo(cx + w * 0.12, h * 0.52, cx + w * 0.3, h * 0.6, cx + w * 0.31, h * 0.79);
  g.closePath();
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.95)';
  g.lineWidth = w * 0.045;
  g.stroke();
  // Boyun halkası
  g.fillStyle = shade(base, -0.15);
  g.beginPath();
  g.ellipse(cx, h * 0.41, w * 0.17, h * 0.035, 0, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  // Baş
  const head = g.createRadialGradient(cx - w * 0.08, h * 0.22, w * 0.03, cx, h * 0.27, w * 0.22);
  head.addColorStop(0, shade(base, 0.6));
  head.addColorStop(0.5, base);
  head.addColorStop(1, shade(base, -0.4));
  g.fillStyle = head;
  g.beginPath();
  g.arc(cx, h * 0.27, w * 0.2, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  // Parlama
  g.fillStyle = 'rgba(255,255,255,0.75)';
  g.beginPath();
  g.ellipse(cx - w * 0.07, h * 0.2, w * 0.06, h * 0.035, -0.6, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.35)';
  g.beginPath();
  g.ellipse(cx - w * 0.15, h * 0.62, w * 0.04, h * 0.1, 0.25, 0, Math.PI * 2);
  g.fill();
  return c;
}

// Oynanabilir taşın altındaki parlak halka
export function paintRing(size) {
  const { c, g } = canvas(size, size);
  const r = size / 2;
  const grad = g.createRadialGradient(r, r, r * 0.45, r, r, r);
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(0.7, 'rgba(255,255,255,0.85)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.beginPath();
  g.arc(r, r, r, 0, Math.PI * 2);
  g.fill();
  return c;
}

// ── Zar (beyaz, yuvarlak köşeli, oyuk noktalı) ──────────────────────────────
const PIPS = {
  1: [[0.5, 0.5]],
  2: [[0.27, 0.27], [0.73, 0.73]],
  3: [[0.27, 0.27], [0.5, 0.5], [0.73, 0.73]],
  4: [[0.27, 0.27], [0.73, 0.27], [0.27, 0.73], [0.73, 0.73]],
  5: [[0.27, 0.27], [0.73, 0.27], [0.5, 0.5], [0.27, 0.73], [0.73, 0.73]],
  6: [[0.27, 0.25], [0.73, 0.25], [0.27, 0.5], [0.73, 0.5], [0.27, 0.75], [0.73, 0.75]],
};

export function paintDie(size, value) {
  const pad = size * 0.12;
  const { c, g } = canvas(size + pad * 2, size + pad * 2);
  g.translate(pad, pad);
  g.save();
  g.shadowColor = 'rgba(0,0,0,0.45)';
  g.shadowBlur = size * 0.12;
  g.shadowOffsetY = size * 0.07;
  const body = g.createLinearGradient(0, 0, size, size);
  body.addColorStop(0, '#ffffff');
  body.addColorStop(1, '#d9dbe6');
  g.fillStyle = body;
  roundRect(g, 0, 0, size, size, size * 0.2);
  g.fill();
  g.restore();
  g.strokeStyle = 'rgba(255,255,255,0.9)';
  g.lineWidth = size * 0.03;
  roundRect(g, size * 0.04, size * 0.04, size * 0.92, size * 0.92, size * 0.17);
  g.stroke();
  for (const [px, py] of PIPS[value]) {
    const x = px * size;
    const y = py * size;
    const pip = g.createRadialGradient(x - size * 0.02, y - size * 0.02, 0, x, y, size * 0.09);
    pip.addColorStop(0, value === 1 ? '#ff5a5a' : '#3a3550');
    pip.addColorStop(1, value === 1 ? '#a3121f' : '#0f0c1c');
    g.fillStyle = pip;
    g.beginPath();
    g.arc(x, y, size * (value === 1 ? 0.12 : 0.085), 0, Math.PI * 2);
    g.fill();
  }
  return c;
}

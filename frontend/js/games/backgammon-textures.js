// Tavla dokuları: tahta, pul, zar, gölge. Hepsi bir kez <canvas> üzerine çizilir, sonra ekran kartına
// (WebGL) resim olarak verilir. Resim dosyası indirilmez; her ekran yoğunluğunda (telefonun piksel
// oranı) keskin olsun diye o yoğunlukta üretilir.
//
// GERÇEKÇİLİK NEREDEN GELİYOR?
//   - Işık hep sol üstten: parlak yüzler sol üstte, gölgeler sağ altta.
//   - Malzeme dokusu: ahşapta dalgalı damar çizgileri, keçede ince tüy gürültüsü, fildişinde hafif
//     kemik lekeleri. Gürültü (noise) = rastgele küçük açık/koyu benekler.
//   - Pul tornadan çıkmış gibi: eğimli dış kenar, iki oyuk halka, ortada hafif çukur, cilalı parlama.

export const RES = Math.min(3, Math.max(1, window.devicePixelRatio || 1));

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w * RES));
  c.height = Math.max(1, Math.ceil(h * RES));
  const g = c.getContext('2d');
  g.scale(RES, RES);
  return { c, g };
}

// Tekrar edilebilir rastgele sayı (her açılışta aynı damar çıksın)
function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Piksel başına küçük açık/koyu oynama (gürültü). amount: 0-255 arası şiddet
function grain(g, x, y, w, h, amount, rand = Math.random) {
  const px = g.getImageData(x * RES, y * RES, Math.ceil(w * RES), Math.ceil(h * RES));
  const d = px.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rand() - 0.5) * amount;
    d[i] += n; d[i + 1] += n; d[i + 2] += n;
  }
  g.putImageData(px, x * RES, y * RES);
}

// Ahşap: taban renk + uzun dalgalı damarlar + budak izi + gürültü. vertical: damar dikey mi
function wood(g, x, y, w, h, { base, dark, light, vertical = false, seed = 1 }) {
  const rand = seeded(seed);
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  const lin = vertical ? g.createLinearGradient(x, 0, x + w, 0) : g.createLinearGradient(0, y, 0, y + h);
  lin.addColorStop(0, light);
  lin.addColorStop(0.5, base);
  lin.addColorStop(1, dark);
  g.fillStyle = lin;
  g.fillRect(x, y, w, h);
  const along = vertical ? h : w;
  const across = vertical ? w : h;
  const lines = Math.round(across / 1.6);
  for (let i = 0; i < lines; i++) {
    const offset = rand() * across;
    const amp = 1 + rand() * 4;
    const freq = 0.004 + rand() * 0.012;
    const phase = rand() * 10;
    g.beginPath();
    for (let t = 0; t <= along; t += 4) {
      const wave = Math.sin(t * freq + phase) * amp + Math.sin(t * freq * 3.1 + phase) * amp * 0.3;
      const px = vertical ? x + offset + wave : x + t;
      const py = vertical ? y + t : y + offset + wave;
      if (t === 0) g.moveTo(px, py); else g.lineTo(px, py);
    }
    const darkLine = rand() < 0.7;
    g.strokeStyle = darkLine ? `rgba(30, 12, 4, ${0.08 + rand() * 0.18})` : `rgba(255, 220, 170, ${0.04 + rand() * 0.08})`;
    g.lineWidth = 0.4 + rand() * 1.4;
    g.stroke();
  }
  // Budak: birkaç halkalı koyu leke
  const knots = Math.floor(rand() * 2);
  for (let k = 0; k < knots; k++) {
    const kx = x + rand() * w;
    const ky = y + rand() * h;
    for (let r = 1; r < 6; r++) {
      g.beginPath();
      g.ellipse(kx, ky, (vertical ? 3 : 9) * r * 0.6, (vertical ? 9 : 3) * r * 0.6, 0, 0, Math.PI * 2);
      g.strokeStyle = `rgba(30, 12, 4, ${0.12 - r * 0.015})`;
      g.lineWidth = 1;
      g.stroke();
    }
  }
  g.restore();
  grain(g, x, y, w, h, 14, rand);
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

// İçe gömülü görünüm: kenarlarda iç gölge
function innerShadow(g, x, y, w, h, size, alpha) {
  const sides = [
    [x, y, w, size, 0, y, 0, y + size],
    [x, y + h - size, w, size, 0, y + h, 0, y + h - size],
    [x, y, size, h, x, 0, x + size, 0],
    [x + w - size, y, size, h, x + w, 0, x + w - size, 0],
  ];
  sides.forEach(([rx, ry, rw, rh, x1, y1, x2, y2], i) => {
    const grad = g.createLinearGradient(x1, y1, x2, y2);
    grad.addColorStop(0, `rgba(0, 0, 0, ${i === 0 ? alpha : alpha * 0.6})`);
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    g.fillStyle = grad;
    g.fillRect(rx, ry, rw, rh);
  });
}

// ── Tahta (değişmeyen her şey tek resim) ───────────────────────────────────
export function paintBoard(L) {
  const { c, g } = canvas(L.W, L.H);
  // Çerçeve: ceviz
  roundRect(g, 0, 0, L.W, L.H, L.f * 1.1);
  g.save();
  g.clip();
  wood(g, 0, 0, L.W, L.H, { base: '#7a4422', dark: '#4e2810', light: '#9a5a2e', seed: 7 });
  g.restore();
  // Çerçeve kenar parlaması
  roundRect(g, 1, 1, L.W - 2, L.H - 2, L.f);
  g.strokeStyle = 'rgba(255, 215, 170, 0.18)';
  g.lineWidth = 1.5;
  g.stroke();

  for (const field of [L.left, L.right]) {
    const { x, y, w, h } = field;
    // Oyun alanı: açık renk ahşap (örnek resim: tavla_ornek.webp), dikey damarlı, ortası hafif aydınlık
    wood(g, x, y, w, h, { base: '#e2bf8c', dark: '#cfa269', light: '#f0d6a8', vertical: true, seed: 11 + Math.round(x) });
    const glowFelt = g.createRadialGradient(x + w / 2, y + h / 2, h * 0.1, x + w / 2, y + h / 2, h * 0.8);
    glowFelt.addColorStop(0, 'rgba(255, 240, 210, 0.25)');
    glowFelt.addColorStop(1, 'rgba(90, 50, 15, 0.22)');
    g.fillStyle = glowFelt;
    g.fillRect(x, y, w, h);
    // Haneler
    for (let col = 0; col < 6; col++) {
      for (const top of [true, false]) {
        const px = x + col * L.pw;
        const cream = (col % 2 === 0) === top;
        const tipY = top ? y + L.pl : y + h - L.pl;
        const baseY = top ? y : y + h;
        const inset = L.pw * 0.04;
        g.beginPath();
        g.moveTo(px + inset, baseY);
        g.lineTo(px + L.pw - inset, baseY);
        g.lineTo(px + L.pw / 2, tipY);
        g.closePath();
        const grad = g.createLinearGradient(0, baseY, 0, tipY);
        if (cream) {
          grad.addColorStop(0, '#fbf0da'); grad.addColorStop(0.75, '#f1dfba'); grad.addColorStop(1, '#e4c999');
        } else {
          grad.addColorStop(0, '#b8743c'); grad.addColorStop(0.75, '#a0612d'); grad.addColorStop(1, '#854b1f');
        }
        g.fillStyle = grad;
        g.fill();
        g.strokeStyle = cream ? 'rgba(150, 105, 50, 0.4)' : 'rgba(70, 35, 10, 0.5)';
        g.lineWidth = 0.8;
        g.stroke();
        // Kakma içi ince açık çizgi
        g.beginPath();
        g.moveTo(px + inset * 4, baseY + (top ? 2 : -2));
        g.lineTo(px + L.pw / 2, tipY + (top ? -L.pl * 0.12 : L.pl * 0.12));
        g.lineTo(px + L.pw - inset * 4, baseY + (top ? 2 : -2));
        g.strokeStyle = cream ? 'rgba(255, 255, 255, 0.35)' : 'rgba(255, 150, 120, 0.18)';
        g.lineWidth = 0.6;
        g.stroke();
      }
    }
    innerShadow(g, x, y, w, h, Math.max(6, L.f * 0.7), 0.55);
  }

  // Orta bar: dikey damarlı ceviz + menteşeler
  const b = L.bar;
  wood(g, b.x, b.y - L.f, b.w, b.h + L.f * 2, { base: '#55290f', dark: '#381806', light: '#6c381a', vertical: true, seed: 21 });
  const barShade = g.createLinearGradient(b.x, 0, b.x + b.w, 0);
  barShade.addColorStop(0, 'rgba(0, 0, 0, 0.45)');
  barShade.addColorStop(0.2, 'rgba(0, 0, 0, 0)');
  barShade.addColorStop(0.8, 'rgba(0, 0, 0, 0)');
  barShade.addColorStop(1, 'rgba(0, 0, 0, 0.45)');
  g.fillStyle = barShade;
  g.fillRect(b.x, b.y - L.f, b.w, b.h + L.f * 2);
  for (const hy of [L.H * 0.2, L.H * 0.8]) {
    const hw = b.w * 0.52;
    const hh = L.H * 0.075;
    const hx = b.x + (b.w - hw) / 2;
    const brass = g.createLinearGradient(hx, 0, hx + hw, 0);
    brass.addColorStop(0, '#7a5a20'); brass.addColorStop(0.4, '#f1d98e'); brass.addColorStop(0.6, '#d4b062'); brass.addColorStop(1, '#8a6624');
    g.fillStyle = 'rgba(0, 0, 0, 0.45)';
    roundRect(g, hx + 1, hy - hh / 2 + 2, hw, hh, 2);
    g.fill();
    g.fillStyle = brass;
    roundRect(g, hx, hy - hh / 2, hw, hh, 2);
    g.fill();
    g.fillStyle = 'rgba(60, 40, 10, 0.6)';
    for (const sy of [hy - hh * 0.3, hy + hh * 0.3]) {
      g.beginPath();
      g.arc(hx + hw / 2, sy, Math.max(1, hw * 0.09), 0, Math.PI * 2);
      g.fill();
    }
  }

  // Toplama kanalları: çerçeveye oyulmuş
  for (const t of [L.trayTop, L.trayBottom]) {
    roundRect(g, t.x, t.y, t.w, t.h, 3);
    const groove = g.createLinearGradient(t.x, 0, t.x + t.w, 0);
    groove.addColorStop(0, '#1e0c03'); groove.addColorStop(0.5, '#2e1406'); groove.addColorStop(1, '#1e0c03');
    g.fillStyle = groove;
    g.fill();
    innerShadow(g, t.x, t.y, t.w, t.h, 5, 0.8);
    g.strokeStyle = 'rgba(255, 215, 170, 0.15)';
    g.lineWidth = 1;
    roundRect(g, t.x - 0.5, t.y - 0.5, t.w + 1, t.h + 1, 3);
    g.stroke();
  }
  return c;
}

// ── Pul ────────────────────────────────────────────────────────────────────
const CHECKER_STYLE = {
  light: {
    hi: '#fffdf8', mid: '#f1e5c9', low: '#d8c193', edge: '#9d7d48',
    groove: 'rgba(125, 92, 45, 0.55)', grooveHi: 'rgba(255, 255, 255, 0.85)', dish: ['#efe0bd', '#f8eedb'],
    texture: 'bone', shine: 0.7, outline: 'rgba(90, 62, 25, 0.75)',
  },
  dark: {
    hi: '#5a5a5e', mid: '#2a2a2e', low: '#141416', edge: '#030303',
    groove: 'rgba(0, 0, 0, 0.6)', grooveHi: 'rgba(255, 255, 255, 0.22)', dish: ['#1c1c1f', '#333337'],
    texture: 'wood', shine: 0.38, outline: 'rgba(0, 0, 0, 0.85)',
  },
};

export function paintChecker(kind, size) {
  const st = CHECKER_STYLE[kind];
  const { c, g } = canvas(size, size);
  const cx = size / 2;
  const r = size / 2 - 0.5;
  const rand = seeded(kind === 'light' ? 5 : 9);

  // Gövde (ışık sol üstten)
  const body = g.createRadialGradient(cx - r * 0.35, cx - r * 0.4, r * 0.1, cx, cx, r);
  body.addColorStop(0, st.hi);
  body.addColorStop(0.55, st.mid);
  body.addColorStop(0.92, st.low);
  body.addColorStop(1, st.edge);
  g.beginPath();
  g.arc(cx, cx, r, 0, Math.PI * 2);
  g.fillStyle = body;
  g.fill();

  // Malzeme dokusu (pulun içine kırpılır)
  g.save();
  g.beginPath();
  g.arc(cx, cx, r, 0, Math.PI * 2);
  g.clip();
  if (st.texture === 'wood') {
    for (let i = 0; i < 26; i++) {
      const oy = rand() * size;
      g.beginPath();
      for (let t = -2; t <= size + 2; t += 2) {
        const py = oy + Math.sin(t * 0.08 + i) * 1.5 + (t - cx) * 0.18;
        if (t === -2) g.moveTo(t, py); else g.lineTo(t, py);
      }
      g.strokeStyle = rand() < 0.6 ? `rgba(0, 0, 0, ${0.12 + rand() * 0.15})` : `rgba(255, 160, 120, ${0.05 + rand() * 0.06})`;
      g.lineWidth = 0.3 + rand() * 0.7;
      g.stroke();
    }
  } else {
    for (let i = 0; i < 14; i++) {
      g.beginPath();
      g.ellipse(rand() * size, rand() * size, 1 + rand() * size * 0.12, 0.5 + rand() * 1.5, rand() * 3, 0, Math.PI * 2);
      g.fillStyle = `rgba(160, 125, 70, ${0.04 + rand() * 0.06})`;
      g.fill();
    }
  }
  g.restore();

  // Eğimli dış kenar: üst-sol aydınlık, alt-sağ koyu
  const bevel = g.createLinearGradient(cx - r, cx - r, cx + r, cx + r);
  bevel.addColorStop(0, 'rgba(255, 255, 255, 0.75)');
  bevel.addColorStop(0.45, 'rgba(255, 255, 255, 0)');
  bevel.addColorStop(0.6, 'rgba(0, 0, 0, 0)');
  bevel.addColorStop(1, 'rgba(0, 0, 0, 0.55)');
  g.beginPath();
  g.arc(cx, cx, r * 0.9, 0, Math.PI * 2);
  g.lineWidth = r * 0.13;
  g.strokeStyle = bevel;
  g.stroke();

  // Oyuk halkalar: koyu çizgi + altında ışığı yakalayan açık çizgi
  for (const ring of [0.7, 0.48]) {
    g.beginPath();
    g.arc(cx, cx + 0.6, r * ring, 0, Math.PI * 2);
    g.strokeStyle = st.grooveHi;
    g.lineWidth = Math.max(0.6, r * 0.045);
    g.stroke();
    g.beginPath();
    g.arc(cx, cx - 0.3, r * ring, 0, Math.PI * 2);
    g.strokeStyle = st.groove;
    g.lineWidth = Math.max(0.7, r * 0.055);
    g.stroke();
  }
  // Ortadaki hafif çukur
  const dish = g.createRadialGradient(cx + r * 0.12, cx + r * 0.15, 0, cx, cx, r * 0.47);
  dish.addColorStop(0, st.dish[1]);
  dish.addColorStop(1, st.dish[0]);
  g.beginPath();
  g.arc(cx, cx, r * 0.46, 0, Math.PI * 2);
  g.fillStyle = dish;
  g.globalAlpha = 0.65;
  g.fill();
  g.globalAlpha = 1;

  // Cilalı parlama
  const shine = g.createRadialGradient(cx - r * 0.38, cx - r * 0.45, 0, cx - r * 0.38, cx - r * 0.45, r * 0.75);
  shine.addColorStop(0, `rgba(255, 255, 255, ${st.shine})`);
  shine.addColorStop(1, 'rgba(255, 255, 255, 0)');
  g.beginPath();
  g.ellipse(cx - r * 0.25, cx - r * 0.35, r * 0.62, r * 0.38, -0.5, 0, Math.PI * 2);
  g.fillStyle = shine;
  g.fill();

  g.beginPath();
  g.arc(cx, cx, r, 0, Math.PI * 2);
  g.strokeStyle = st.outline;
  g.lineWidth = 0.8;
  g.stroke();
  return c;
}

// Yumuşak gölge (pul ve zar altında); kenarı bulanık siyah elips
export function paintShadow(size) {
  const pad = size * 0.4;
  const { c, g } = canvas(size + pad * 2, size + pad * 2);
  const cx = size / 2 + pad;
  const grad = g.createRadialGradient(cx, cx, size * 0.2, cx, cx, size * 0.5 + pad * 0.8);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.6)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.35)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, size + pad * 2, size + pad * 2);
  return c;
}

// Toplanan pul: kanalda yan yatmış dilim
export function paintSlice(kind, w, h) {
  const { c, g } = canvas(w, h);
  const grad = g.createLinearGradient(0, 0, w, 0);
  if (kind === 'light') {
    grad.addColorStop(0, '#a88b56'); grad.addColorStop(0.35, '#fbf3df'); grad.addColorStop(0.7, '#e5d1a6'); grad.addColorStop(1, '#9c7d47');
  } else {
    grad.addColorStop(0, '#050505'); grad.addColorStop(0.35, '#4a4a4e'); grad.addColorStop(0.7, '#26262a'); grad.addColorStop(1, '#050505');
  }
  roundRect(g, 0, 0, w, h, Math.min(h / 2, 3));
  g.fillStyle = grad;
  g.fill();
  g.fillStyle = 'rgba(255, 255, 255, 0.25)';
  g.fillRect(2, 0.5, w - 4, Math.max(0.6, h * 0.15));
  g.fillStyle = 'rgba(0, 0, 0, 0.35)';
  g.fillRect(1, h - Math.max(0.8, h * 0.2), w - 2, Math.max(0.8, h * 0.2));
  return c;
}

// ── Zar ────────────────────────────────────────────────────────────────────
const PIP_POS = { 1: [5], 2: [3, 7], 3: [3, 5, 7], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };

export function paintDie(value, size) {
  const { c, g } = canvas(size, size);
  const r = size * 0.2;
  // Gövde: hafif sarımsı beyaz reçine
  const body = g.createLinearGradient(0, 0, size, size);
  body.addColorStop(0, '#ffffff');
  body.addColorStop(0.55, '#f3efe6');
  body.addColorStop(1, '#d3cbb9');
  roundRect(g, 0.5, 0.5, size - 1, size - 1, r);
  g.fillStyle = body;
  g.fill();
  // Kenar yuvarlaklığı: üst-sol ışık, alt-sağ gölge
  const edge = g.createLinearGradient(0, 0, size, size);
  edge.addColorStop(0, 'rgba(255, 255, 255, 0.9)');
  edge.addColorStop(0.5, 'rgba(255, 255, 255, 0)');
  edge.addColorStop(1, 'rgba(70, 60, 40, 0.45)');
  roundRect(g, size * 0.05, size * 0.05, size * 0.9, size * 0.9, r * 0.8);
  g.strokeStyle = edge;
  g.lineWidth = size * 0.07;
  g.stroke();
  roundRect(g, 0.5, 0.5, size - 1, size - 1, r);
  g.strokeStyle = 'rgba(90, 80, 60, 0.6)';
  g.lineWidth = 0.8;
  g.stroke();
  // Oyuk noktalar
  const pr = size * 0.085;
  PIP_POS[value].forEach((p) => {
    const px = size * (0.25 + ((p - 1) % 3) * 0.25);
    const py = size * (0.25 + Math.floor((p - 1) / 3) * 0.25);
    const pip = g.createRadialGradient(px - pr * 0.3, py - pr * 0.35, 0, px, py, pr);
    pip.addColorStop(0, '#000000');
    pip.addColorStop(0.7, '#1c1c1c');
    pip.addColorStop(1, '#4a4a4a');
    g.beginPath();
    g.arc(px, py, pr, 0, Math.PI * 2);
    g.fillStyle = pip;
    g.fill();
    g.beginPath();
    g.arc(px + pr * 0.15, py + pr * 0.2, pr, 0.2, Math.PI - 0.2);
    g.strokeStyle = 'rgba(255, 255, 255, 0.75)';
    g.lineWidth = 0.7;
    g.stroke();
  });
  return c;
}

// Çift zarda yarısı oynanmış zarın üstüne konan koyu yarım örtü
export function paintHalfShade(size) {
  const { c, g } = canvas(size, size);
  g.save();
  roundRect(g, 0.5, 0.5, size - 1, size - 1, size * 0.2);
  g.clip();
  g.fillStyle = 'rgba(15, 25, 20, 0.62)';
  g.fillRect(size / 2, 0, size / 2, size);
  g.fillStyle = 'rgba(255, 255, 255, 0.4)';
  g.fillRect(size / 2, 0, 1, size);
  g.restore();
  return c;
}

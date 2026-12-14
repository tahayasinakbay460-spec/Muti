// Tavla dokuları: tahta, pul, zar, gölge. Hepsi bir kez <canvas> üzerine çizilir, sonra ekran kartına
// (WebGL) resim olarak verilir. Resim dosyası indirilmez; her ekran yoğunluğunda (telefonun piksel
// oranı) keskin olsun diye o yoğunlukta üretilir.
//
// GERÇEKÇİLİK NEREDEN GELİYOR?
//   - Işık hep sol üstten: parlak yüzler sol üstte, gölgeler sağ altta.
//   - Malzeme dokusu: bilardo ve Batak masasıyla aynı aile. Cilalı gece mavisi gövde, ışıklı turkuaz şerit,
//     çuhada ince tüy gürültüsü. Gürültü (noise) = rastgele küçük açık/koyu benekler. Kahverengi/ahşap yok.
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

// Cilalı gece mavisi gövde (bilardo masasının çerçevesiyle aynı renkler)
function lacquer(g, x, y, w, h) {
  const grad = g.createLinearGradient(x, y, x + w, y + h);
  [[0, '#2a6f90'], [0.16, '#0f3650'], [0.42, '#17506e'], [0.6, '#0a2639'], [0.84, '#10374f'], [1, '#225c7a']].forEach(([at, color]) => grad.addColorStop(at, color));
  return grad;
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
// Haneler: biri açık turkuaz, biri koyu lacivert; zemin petrol çuha. Beyaz ve siyah pul ikisinin üstünde de seçilir.
const POINT_LIGHT = ['#7fe9e6', '#3cc3cb', '#1f9fae'];
const POINT_DARK = ['#0c3146', '#0a2638', '#071b29'];

export function paintBoard(L) {
  const { c, g } = canvas(L.W, L.H);
  // Çerçeve
  roundRect(g, 0, 0, L.W, L.H, L.f * 1.1);
  g.fillStyle = lacquer(g, 0, 0, L.W, L.H);
  g.fill();
  roundRect(g, 0.8, 0.8, L.W - 1.6, L.H - 1.6, L.f);
  g.strokeStyle = 'rgba(190, 245, 250, 0.4)';
  g.lineWidth = 1.3;
  g.stroke();

  for (const field of [L.left, L.right]) {
    const { x, y, w, h } = field;
    const cloth = g.createRadialGradient(x + w / 2, y + h / 2, h * 0.08, x + w / 2, y + h / 2, h * 0.8);
    [[0, '#17808f'], [0.6, '#0e6070'], [1, '#094555']].forEach(([at, color]) => cloth.addColorStop(at, color));
    g.fillStyle = cloth;
    g.fillRect(x, y, w, h);
    grain(g, x, y, w, h, 9, seeded(11 + Math.round(x)));
    // Haneler
    for (let col = 0; col < 6; col++) {
      for (const top of [true, false]) {
        const px = x + col * L.pw;
        const bright = (col % 2 === 0) === top;
        const tipY = top ? y + L.pl : y + h - L.pl;
        const baseY = top ? y : y + h;
        const inset = L.pw * 0.05;
        g.beginPath();
        g.moveTo(px + inset, baseY);
        g.lineTo(px + L.pw - inset, baseY);
        g.lineTo(px + L.pw / 2, tipY);
        g.closePath();
        const grad = g.createLinearGradient(0, baseY, 0, tipY);
        (bright ? POINT_LIGHT : POINT_DARK).forEach((color, i) => grad.addColorStop(i / 2, color));
        g.fillStyle = grad;
        g.fill();
        g.strokeStyle = bright ? 'rgba(220, 255, 255, 0.55)' : 'rgba(111, 243, 238, 0.35)';
        g.lineWidth = 1;
        g.stroke();
      }
    }
    // Yarının ortasına basılı yazı
    g.save();
    g.font = `${Math.round(Math.min(w * 0.17, h * 0.1))}px "Lilita One", sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = 'rgba(0, 40, 54, 0.28)';
    g.fillText(field === L.left ? 'MUTI' : 'TAVLA', x + w / 2, y + h / 2);
    g.restore();
    innerShadow(g, x, y, w, h, Math.max(6, L.f * 0.6), 0.5);
    // Işıklı şerit
    g.save();
    g.shadowColor = '#4fe9ee';
    g.shadowBlur = 9 * RES;
    g.strokeStyle = '#8ff8f5';
    g.lineWidth = 1.6;
    g.strokeRect(x, y, w, h);
    g.restore();
  }

  // Orta bar: siyah deri, iki metal menteşe
  const b = L.bar;
  const leather = g.createLinearGradient(b.x, 0, b.x + b.w, 0);
  [[0, '#04090d'], [0.25, '#17242d'], [0.5, '#22323c'], [0.75, '#17242d'], [1, '#04090d']].forEach(([at, color]) => leather.addColorStop(at, color));
  g.fillStyle = leather;
  g.fillRect(b.x + 1, b.y - L.f + 1, b.w - 2, b.h + L.f * 2 - 2);
  g.save();
  g.setLineDash([4, 4]);
  g.strokeStyle = 'rgba(125, 243, 242, 0.3)';
  g.lineWidth = 1;
  for (const sx of [b.x + 4, b.x + b.w - 4]) {
    g.beginPath();
    g.moveTo(sx, b.y - L.f * 0.6);
    g.lineTo(sx, b.y + b.h + L.f * 0.6);
    g.stroke();
  }
  g.restore();
  for (const hy of [L.H * 0.2, L.H * 0.8]) {
    const hw = b.w * 0.5;
    const hh = L.H * 0.07;
    const hx = b.x + (b.w - hw) / 2;
    const metal = g.createLinearGradient(hx, 0, hx + hw, 0);
    [[0, '#3f7386'], [0.4, '#d6f4f6'], [0.6, '#8fc3cd'], [1, '#3a6a7c']].forEach(([at, color]) => metal.addColorStop(at, color));
    g.fillStyle = 'rgba(0, 0, 0, 0.5)';
    roundRect(g, hx + 1, hy - hh / 2 + 2, hw, hh, 3);
    g.fill();
    g.fillStyle = metal;
    roundRect(g, hx, hy - hh / 2, hw, hh, 3);
    g.fill();
    g.fillStyle = 'rgba(6, 32, 44, 0.75)';
    for (const sy of [hy - hh * 0.28, hy + hh * 0.28]) {
      g.beginPath();
      g.arc(hx + hw / 2, sy, Math.max(1, hw * 0.09), 0, Math.PI * 2);
      g.fill();
    }
  }

  // Toplama kanalları: çerçeveye oyulmuş
  for (const t of [L.trayTop, L.trayBottom]) {
    roundRect(g, t.x, t.y, t.w, t.h, 5);
    const groove = g.createLinearGradient(t.x, 0, t.x + t.w, 0);
    groove.addColorStop(0, '#03121c'); groove.addColorStop(0.5, '#08263a'); groove.addColorStop(1, '#03121c');
    g.fillStyle = groove;
    g.fill();
    innerShadow(g, t.x, t.y, t.w, t.h, 5, 0.7);
    g.strokeStyle = 'rgba(111, 243, 238, 0.4)';
    g.lineWidth = 1;
    g.stroke();
  }
  return c;
}

// ── Pul ────────────────────────────────────────────────────────────────────
const CHECKER_STYLE = {
  light: {
    hi: '#ffffff', mid: '#e9f1f3', low: '#bccdd4', edge: '#6f8b97',
    groove: 'rgba(60, 100, 118, 0.5)', grooveHi: 'rgba(255, 255, 255, 0.9)', dish: ['#d7e4e8', '#f7fbfc'],
    shine: 0.75, outline: 'rgba(6, 32, 44, 0.8)',
  },
  dark: {
    hi: '#4a5a64', mid: '#1b262d', low: '#0c1317', edge: '#020405',
    groove: 'rgba(79, 222, 226, 0.75)', grooveHi: 'rgba(0, 0, 0, 0.6)', dish: ['#11191e', '#2b3a43'],
    shine: 0.42, outline: 'rgba(143, 248, 245, 0.45)',
  },
};

export function paintChecker(kind, size) {
  const st = CHECKER_STYLE[kind];
  const { c, g } = canvas(size, size);
  const cx = size / 2;
  const r = size / 2 - 0.5;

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
    grad.addColorStop(0, '#7f98a3'); grad.addColorStop(0.35, '#ffffff'); grad.addColorStop(0.7, '#d3e0e5'); grad.addColorStop(1, '#748e9a');
  } else {
    grad.addColorStop(0, '#020405'); grad.addColorStop(0.35, '#4d626d'); grad.addColorStop(0.7, '#1c2930'); grad.addColorStop(1, '#020405');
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
  // Gövde: beyaz reçine
  const body = g.createLinearGradient(0, 0, size, size);
  body.addColorStop(0, '#ffffff');
  body.addColorStop(0.55, '#eef4f6');
  body.addColorStop(1, '#c0d0d6');
  roundRect(g, 0.5, 0.5, size - 1, size - 1, r);
  g.fillStyle = body;
  g.fill();
  // Kenar yuvarlaklığı: üst-sol ışık, alt-sağ gölge
  const edge = g.createLinearGradient(0, 0, size, size);
  edge.addColorStop(0, 'rgba(255, 255, 255, 0.9)');
  edge.addColorStop(0.5, 'rgba(255, 255, 255, 0)');
  edge.addColorStop(1, 'rgba(20, 60, 75, 0.45)');
  roundRect(g, size * 0.05, size * 0.05, size * 0.9, size * 0.9, r * 0.8);
  g.strokeStyle = edge;
  g.lineWidth = size * 0.07;
  g.stroke();
  roundRect(g, 0.5, 0.5, size - 1, size - 1, r);
  g.strokeStyle = 'rgba(30, 70, 85, 0.6)';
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

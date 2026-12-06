// Bilardo dokuları: masa (ahşap çerçeve, yeşil turnuva çuhası, cepler, elmas işaretler), toplar, isteka, güç çubuğu.
// Hepsi bir kez <canvas> üzerine kodla çizilir; resim dosyası indirilmez. Işık sol üstten.
import { RES } from './backgammon-textures.js';

export { RES };

// Top renkleri (bilinen bilardo renkleri; 1-7 düz, 9-15 aynı renklerin çizgilisi)
export const BALL_COLORS = ['#f4f1e8', '#f2c21b', '#1f4fd1', '#d8262e', '#6a2bb0', '#f06c12', '#13824a', '#7a1f1f',
  '#111111', '#f2c21b', '#1f4fd1', '#d8262e', '#6a2bb0', '#f06c12', '#13824a', '#7a1f1f'];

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

// ── Masa ────────────────────────────────────────────────────────────────────
// T: { x, y, w, h } oyun alanı (çuha) ekranda; rail: bant + ahşap kalınlığı; k: mm → piksel
export function paintTable(W, H, T, rail, k, headX) {
  const { c, g } = canvas(W, H);
  const ox = T.x - rail;
  const oy = T.y - rail;
  const ow = T.w + rail * 2;
  const oh = T.h + rail * 2;
  // Gölge
  g.save();
  g.shadowColor = 'rgba(0,0,0,0.55)';
  g.shadowBlur = 18;
  g.shadowOffsetY = 6;
  roundRect(g, ox, oy, ow, oh, rail * 0.6);
  g.fillStyle = '#3a1f10';
  g.fill();
  g.restore();
  // Ahşap
  const wood = g.createLinearGradient(0, oy, 0, oy + oh);
  wood.addColorStop(0, '#5a2a14');
  wood.addColorStop(0.5, '#3a1709');
  wood.addColorStop(1, '#4b2210');
  roundRect(g, ox, oy, ow, oh, rail * 0.6);
  g.fillStyle = wood;
  g.fill();
  // Ahşap damarları
  g.save();
  roundRect(g, ox, oy, ow, oh, rail * 0.6);
  g.clip();
  g.globalAlpha = 0.12;
  for (let i = 0; i < 40; i++) {
    g.strokeStyle = i % 2 ? '#000' : '#c98a55';
    g.lineWidth = 0.8;
    g.beginPath();
    const yy = oy + (i / 40) * oh;
    g.moveTo(ox, yy);
    g.bezierCurveTo(ox + ow * 0.3, yy + 4, ox + ow * 0.6, yy - 4, ox + ow, yy + 2);
    g.stroke();
  }
  g.restore();
  // Bantlar (çuhanın kenarındaki lastik): çuhadan koyu yeşil, iç kenarında ışık çizgisi
  const cushion = rail * 0.38;
  g.fillStyle = '#0b4d27';
  roundRect(g, T.x - cushion, T.y - cushion, T.w + cushion * 2, T.h + cushion * 2, 4);
  g.fill();
  // Çuha
  const cloth = g.createRadialGradient(T.x + T.w / 2, T.y + T.h / 2, T.h * 0.1, T.x + T.w / 2, T.y + T.h / 2, T.w * 0.62);
  cloth.addColorStop(0, '#2a9a55');
  cloth.addColorStop(0.7, '#1b7d42');
  cloth.addColorStop(1, '#10602f');
  g.fillStyle = cloth;
  g.fillRect(T.x, T.y, T.w, T.h);
  // Bant gölgesi çuhaya düşer (masaya derinlik verir)
  const edge = Math.max(3, rail * 0.35);
  const shade = (x0, y0, x1, y1, x, y, w, h) => {
    const gr = g.createLinearGradient(x0, y0, x1, y1);
    gr.addColorStop(0, 'rgba(0,0,0,0.35)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(x, y, w, h);
  };
  shade(0, T.y, 0, T.y + edge, T.x, T.y, T.w, edge);
  shade(0, T.y + T.h, 0, T.y + T.h - edge, T.x, T.y + T.h - edge, T.w, edge);
  shade(T.x, 0, T.x + edge, 0, T.x, T.y, edge, T.h);
  shade(T.x + T.w, 0, T.x + T.w - edge, 0, T.x + T.w - edge, T.y, edge, T.h);
  // Üstten düşen lamba ışığı
  const lamp = g.createRadialGradient(T.x + T.w / 2, T.y + T.h * 0.45, 0, T.x + T.w / 2, T.y + T.h * 0.45, T.w * 0.45);
  lamp.addColorStop(0, 'rgba(255,255,230,0.10)');
  lamp.addColorStop(1, 'rgba(255,255,230,0)');
  g.fillStyle = lamp;
  g.fillRect(T.x, T.y, T.w, T.h);
  // Çuha dokusu (ince nokta gürültüsü)
  g.save();
  g.globalAlpha = 0.05;
  for (let i = 0; i < 1600; i++) {
    g.fillStyle = i % 2 ? '#fff' : '#000';
    g.fillRect(T.x + Math.random() * T.w, T.y + Math.random() * T.h, 1, 1);
  }
  g.restore();
  // Başlangıç çizgisi
  g.strokeStyle = 'rgba(255,255,255,0.16)';
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(T.x + headX * k, T.y);
  g.lineTo(T.x + headX * k, T.y + T.h);
  g.stroke();
  // Üçgen noktası
  g.fillStyle = 'rgba(255,255,255,0.25)';
  g.beginPath();
  g.arc(T.x + T.w * 0.75, T.y + T.h / 2, 2, 0, Math.PI * 2);
  g.fill();
  // Elmas işaretler (uzun kenarda 3+3, kısa kenarda 3)
  g.fillStyle = '#f3ead8';
  const diamond = (x, y) => {
    const s = Math.max(2.5, rail * 0.13);
    g.beginPath();
    g.moveTo(x, y - s);
    g.lineTo(x + s * 0.7, y);
    g.lineTo(x, y + s);
    g.lineTo(x - s * 0.7, y);
    g.closePath();
    g.fill();
  };
  for (let i = 1; i < 8; i++) {
    if (i === 4) continue;
    const x = T.x + (T.w * i) / 8;
    diamond(x, oy + rail * 0.32);
    diamond(x, oy + oh - rail * 0.32);
  }
  for (let i = 1; i < 4; i++) {
    const y = T.y + (T.h * i) / 4;
    diamond(ox + rail * 0.32, y);
    diamond(ox + ow - rail * 0.32, y);
  }
  // Cepler: metal kenarlı siyah delikler
  const pockets = [[0, 0], [T.w / 2, -rail * 0.12], [T.w, 0], [0, T.h], [T.w / 2, T.h + rail * 0.12], [T.w, T.h]];
  const pr = Math.max(8, 54 * k);
  pockets.forEach(([px, py], i) => {
    const x = T.x + px;
    const y = T.y + py;
    const corner = i !== 1 && i !== 4;
    const ring = g.createLinearGradient(x - pr, y - pr, x + pr, y + pr);
    ring.addColorStop(0, '#f1f1f1');
    ring.addColorStop(0.5, '#9aa0a8');
    ring.addColorStop(1, '#5b6068');
    g.fillStyle = ring;
    g.beginPath();
    g.arc(x, y, pr * (corner ? 1.28 : 1.15), 0, Math.PI * 2);
    g.fill();
    const hole = g.createRadialGradient(x, y, pr * 0.2, x, y, pr);
    hole.addColorStop(0, '#000');
    hole.addColorStop(1, '#1a1a1a');
    g.fillStyle = hole;
    g.beginPath();
    g.arc(x, y, pr, 0, Math.PI * 2);
    g.fill();
  });
  return c;
}

// ── Top ─────────────────────────────────────────────────────────────────────
export function paintBall(size, n) {
  const { c, g } = canvas(size, size);
  const r = size / 2;
  const color = BALL_COLORS[n];
  const stripe = n >= 9;
  g.save();
  g.beginPath();
  g.arc(r, r, r - 0.5, 0, Math.PI * 2);
  g.clip();
  g.fillStyle = stripe ? '#f6f3ea' : color;
  g.fillRect(0, 0, size, size);
  if (stripe) {
    g.fillStyle = color;
    g.fillRect(0, r * 0.45, size, r * 1.1);
  }
  // Numara dairesi
  if (n) {
    g.fillStyle = '#fbfaf5';
    g.beginPath();
    g.arc(r, r, r * 0.46, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#111';
    g.font = `900 ${Math.round(r * (n > 9 ? 0.56 : 0.66))}px Arial`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(String(n), r, r + r * 0.04);
  } else {
    // Beyazın üstündeki kırmızı nokta (dönüşü göstermek için değil, tanınsın diye)
    g.fillStyle = 'rgba(210,40,40,0.75)';
    g.beginPath();
    g.arc(r * 1.25, r * 0.9, r * 0.12, 0, Math.PI * 2);
    g.fill();
  }
  // Küresel gölgelendirme: kenarlar koyu, sol üst parlak
  const shadeG = g.createRadialGradient(r * 0.7, r * 0.6, r * 0.1, r, r, r * 1.05);
  shadeG.addColorStop(0, 'rgba(255,255,255,0.0)');
  shadeG.addColorStop(0.7, 'rgba(0,0,0,0.05)');
  shadeG.addColorStop(1, 'rgba(0,0,0,0.5)');
  g.fillStyle = shadeG;
  g.fillRect(0, 0, size, size);
  const spec = g.createRadialGradient(r * 0.62, r * 0.55, 0, r * 0.62, r * 0.55, r * 0.45);
  spec.addColorStop(0, 'rgba(255,255,255,0.85)');
  spec.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = spec;
  g.fillRect(0, 0, size, size);
  g.restore();
  return c;
}

export function paintBallShadow(size) {
  const { c, g } = canvas(size, size);
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(0,0,0,0.45)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return c;
}

// ── İsteka (yatay çizilir; ucu sağda, 0 noktasında) ─────────────────────────
export function paintCue(length, thick) {
  const { c, g } = canvas(length, thick);
  const h = thick;
  // Gövde: uçta ince, arkada kalın (yamuk)
  g.beginPath();
  g.moveTo(length, h * 0.36);
  g.lineTo(length, h * 0.64);
  g.lineTo(0, h);
  g.lineTo(0, 0);
  g.closePath();
  const body = g.createLinearGradient(0, 0, length, 0);
  body.addColorStop(0, '#2b1408');
  body.addColorStop(0.38, '#5b2e12');
  body.addColorStop(0.4, '#d9b27a');
  body.addColorStop(0.97, '#f1d9ab');
  body.addColorStop(0.975, '#fff');
  body.addColorStop(0.985, '#5aa7ff');
  body.addColorStop(1, '#3d7de0');
  g.fillStyle = body;
  g.fill();
  // Uzunlamasına parlaklık
  const gloss = g.createLinearGradient(0, 0, 0, h);
  gloss.addColorStop(0, 'rgba(255,255,255,0.35)');
  gloss.addColorStop(0.5, 'rgba(255,255,255,0)');
  gloss.addColorStop(1, 'rgba(0,0,0,0.3)');
  g.fillStyle = gloss;
  g.fill();
  return c;
}

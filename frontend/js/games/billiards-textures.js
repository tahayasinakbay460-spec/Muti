// Bilardo dokuları: masa (deri çerçeve, altın şerit, turkuaz çuha, bantlar, cepler), isteka, numara atlası ve
// topları gerçek küre gibi döndüren gölgelendirici (shader). Resim dosyası yok, hepsi kodla çizilir.
//
// TOPLAR NEDEN SHADER? Düz resim döndürülürse top "kayan pul" gibi görünür. Burada her pikselin kürenin
// neresine denk geldiği hesaplanır; top yuvarlandıkça numarası ve şeridi de kürenin üstünde döner.
import { RES } from './backgammon-textures.js';

export { RES };

// Top renkleri (bilinen bilardo renkleri; 1-7 düz, 9-15 aynı renklerin çizgilisi)
export const BALL_COLORS = ['#f7f4ea', '#f7c31c', '#1f55e0', '#e22a30', '#6d2cc0', '#f5761a', '#12905a', '#8a2020',
  '#16181c', '#f7c31c', '#1f55e0', '#e22a30', '#6d2cc0', '#f5761a', '#12905a', '#8a2020'];

// Sunucu fiziğiyle aynı ölçüler (backend app/games/billiards_physics.py): bantlar cep ağzında biter
const CORNER_JAW = 118;
const SIDE_JAW = 84;

function canvas(w, h, res = RES) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w * res));
  c.height = Math.max(1, Math.ceil(h * res));
  const g = c.getContext('2d');
  g.scale(res, res);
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

function poly(g, points) {
  g.beginPath();
  points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
}

// ── Masa (dik) ──────────────────────────────────────────────────────────────
// T: { x, y, w, h } oyun alanı; rail: çerçeve kalınlığı; k: mm → piksel; headX: başlangıç çizgisi (alttan mm)
export function paintTable(W, H, T, rail, k, headX) {
  const { c, g } = canvas(W, H);
  const ox = T.x - rail;
  const oy = T.y - rail;
  const ow = T.w + rail * 2;
  const oh = T.h + rail * 2;
  const radius = rail * 1.25;
  // Masanın yere düşen gölgesi
  g.save();
  g.shadowColor = 'rgba(0, 0, 0, 0.65)';
  g.shadowBlur = 24 * RES;
  g.shadowOffsetY = 8 * RES;
  roundRect(g, ox, oy, ow, oh, radius);
  g.fillStyle = '#0c1114';
  g.fill();
  g.restore();
  // Siyah deri çerçeve
  g.save();
  roundRect(g, ox, oy, ow, oh, radius);
  g.clip();
  const leather = g.createLinearGradient(ox, 0, ox + ow, 0);
  leather.addColorStop(0, '#2b3438');
  leather.addColorStop(0.06, '#161c1f');
  leather.addColorStop(0.5, '#20282b');
  leather.addColorStop(0.94, '#161c1f');
  leather.addColorStop(1, '#2b3438');
  g.fillStyle = leather;
  g.fillRect(ox, oy, ow, oh);
  // Deri gözenekleri
  const grains = Math.round((ow * oh) / 22);
  for (let i = 0; i < grains; i++) {
    const x = ox + Math.random() * ow;
    const y = oy + Math.random() * oh;
    if (x > T.x && x < T.x + T.w && y > T.y && y < T.y + T.h) continue;
    g.fillStyle = i % 2 ? 'rgba(255,255,255,0.055)' : 'rgba(0,0,0,0.3)';
    g.beginPath();
    g.ellipse(x, y, 0.5 + Math.random() * 0.9, 0.4 + Math.random() * 0.5, Math.random() * 3, 0, 7);
    g.fill();
  }
  g.restore();
  g.lineWidth = 1.2;
  g.strokeStyle = 'rgba(190, 245, 250, 0.28)';
  roundRect(g, ox + 0.6, oy + 0.6, ow - 1.2, oh - 1.2, radius);
  g.stroke();

  // Çuha: ortada aydınlık turkuaz, kenarlarda derin petrol
  const cloth = g.createRadialGradient(T.x + T.w / 2, T.y + T.h * 0.46, T.w * 0.05, T.x + T.w / 2, T.y + T.h / 2, T.h * 0.6);
  cloth.addColorStop(0, '#2fc3cb');
  cloth.addColorStop(0.45, '#159aa8');
  cloth.addColorStop(0.8, '#0d7285');
  cloth.addColorStop(1, '#095a6d');
  g.fillStyle = cloth;
  g.fillRect(T.x - 1, T.y - 1, T.w + 2, T.h + 2);
  for (let i = 0; i < Math.round((T.w * T.h) / 14); i++) {
    g.fillStyle = i % 2 ? 'rgba(255,255,255,0.045)' : 'rgba(0,30,40,0.06)';
    g.fillRect(T.x + Math.random() * T.w, T.y + Math.random() * T.h, 0.8, 0.8);
  }
  // Başlangıç çizgisi ve üçgen noktası
  const hy = T.y + T.h - headX * k;
  const line = g.createLinearGradient(T.x, 0, T.x + T.w, 0);
  line.addColorStop(0, 'rgba(220,255,255,0)');
  line.addColorStop(0.5, 'rgba(220,255,255,0.5)');
  line.addColorStop(1, 'rgba(220,255,255,0)');
  g.fillStyle = line;
  g.fillRect(T.x, hy - 0.6, T.w, 1.2);
  g.fillStyle = 'rgba(220,255,255,0.4)';
  g.beginPath();
  g.arc(T.x + T.w / 2, T.y + T.h * 0.25, 1.8, 0, 7);
  g.fill();

  // Cepler: önce deri/metal yuva, sonra delik
  const side = T.h / 2;
  const cj = CORNER_JAW * k;
  const sj = SIDE_JAW * k;
  const holes = [
    [-14 * k, -14 * k, 86 * k], [T.w + 14 * k, -14 * k, 86 * k], [-14 * k, T.h + 14 * k, 86 * k], [T.w + 14 * k, T.h + 14 * k, 86 * k],
    [-44 * k, side, 80 * k], [T.w + 44 * k, side, 80 * k],
  ];
  holes.forEach(([hx, hy2, r]) => {
    const x = T.x + hx;
    const y = T.y + hy2;
    g.save();
    roundRect(g, ox, oy, ow, oh, radius);
    g.clip();
    const collar = g.createRadialGradient(x - r * 0.4, y - r * 0.5, r * 0.5, x, y, r * 1.35);
    collar.addColorStop(0, '#5d686c');
    collar.addColorStop(0.75, '#22292c');
    collar.addColorStop(1, '#0a0d0f');
    g.fillStyle = collar;
    g.beginPath();
    g.arc(x, y, r * 1.3, 0, 7);
    g.fill();
    g.restore();
    const hole = g.createRadialGradient(x, y + r * 0.25, r * 0.1, x, y, r);
    hole.addColorStop(0, '#000');
    hole.addColorStop(0.82, '#030506');
    hole.addColorStop(1, '#171d20');
    g.fillStyle = hole;
    g.beginPath();
    g.arc(x, y, r, 0, 7);
    g.fill();
  });

  // Bantlar: altı yamuk; burun çizgisi fizikteki bant çizgisiyle aynı yerde
  const d = rail * 0.4;
  const slant = d * 0.85;
  const tight = d * 0.3;
  const cushion = (points, gx0, gy0, gx1, gy1) => {
    const shade = g.createLinearGradient(gx0, gy0, gx1, gy1);
    shade.addColorStop(0, '#0a5566');
    shade.addColorStop(0.55, '#1292a2');
    shade.addColorStop(1, '#35cdd4');
    g.save();
    g.shadowColor = 'rgba(0, 25, 35, 0.6)';
    g.shadowBlur = rail * 0.35 * RES;
    g.shadowOffsetY = 2 * RES;
    poly(g, points);
    g.fillStyle = shade;
    g.fill();
    g.restore();
    g.strokeStyle = 'rgba(170, 255, 255, 0.55)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(...points[2]);
    g.lineTo(...points[3]);
    g.stroke();
  };
  const L = T.x;
  const Rr = T.x + T.w;
  const top = T.y;
  const bot = T.y + T.h;
  cushion([[L + cj - slant, top - d], [Rr - cj + slant, top - d], [Rr - cj, top], [L + cj, top]], 0, top - d, 0, top);
  cushion([[L + cj - slant, bot + d], [Rr - cj + slant, bot + d], [Rr - cj, bot], [L + cj, bot]], 0, bot + d, 0, bot);
  const mid = top + side;
  [[L, -1], [Rr, 1]].forEach(([x, s]) => {
    cushion([[x + s * d, top + cj - slant], [x + s * d, mid - sj + tight], [x, mid - sj], [x, top + cj]], x + s * d, 0, x, 0);
    cushion([[x + s * d, mid + sj - tight], [x + s * d, bot - cj + slant], [x, bot - cj], [x, mid + sj]], x + s * d, 0, x, 0);
  });

  // Altın şeritler (cep yuvasıyla derinin birleştiği yer) ve dikişler
  const gold = g.createLinearGradient(ox, oy, ox + ow, oy + oh);
  gold.addColorStop(0, '#ffe9a6');
  gold.addColorStop(0.5, '#c8922e');
  gold.addColorStop(1, '#ffe08a');
  g.strokeStyle = gold;
  g.lineCap = 'round';
  g.lineWidth = Math.max(1.4, rail * 0.07);
  const strip = (x0, y0, x1, y1) => {
    g.beginPath();
    g.moveTo(x0, y0);
    g.lineTo(x1, y1);
    g.stroke();
  };
  const a = cj + rail * 0.35;
  [[L, 1], [Rr, -1]].forEach(([x, s]) => {
    [[top, 1], [bot, -1]].forEach(([y, v]) => {
      strip(x + s * a, y - v * rail * 0.94, x + s * (a - rail * 0.42), y - v * rail * 0.5);
      strip(x - s * rail * 0.94, y + v * a, x - s * rail * 0.5, y + v * (a - rail * 0.42));
    });
    [-1, 1].forEach((v) => strip(x - s * rail * 0.94, mid + v * (sj + rail * 0.3), x - s * rail * 0.5, mid + v * (sj + rail * 0.18)));
  });
  g.lineCap = 'butt';
  g.setLineDash([3, 2.4]);
  g.lineWidth = 0.9;
  g.strokeStyle = 'rgba(225, 240, 240, 0.3)';
  const stitch = rail * 0.16;
  strip(L + a + 4, oy + stitch, Rr - a - 4, oy + stitch);
  strip(L + a + 4, oy + oh - stitch, Rr - a - 4, oy + oh - stitch);
  [ox + stitch, ox + ow - stitch].forEach((x) => {
    strip(x, top + a + 4, x, mid - sj - rail * 0.45);
    strip(x, mid + sj + rail * 0.45, x, bot - a - 4);
  });
  g.setLineDash([]);
  // İnci işaretler: nişan için ölçü noktaları
  const pearl = (x, y) => {
    const r = Math.max(1.7, rail * 0.085);
    const p = g.createRadialGradient(x - r * 0.3, y - r * 0.3, 0, x, y, r);
    p.addColorStop(0, '#ffffff');
    p.addColorStop(1, '#a9d8dc');
    g.fillStyle = p;
    g.beginPath();
    g.arc(x, y, r, 0, 7);
    g.fill();
  };
  for (let i = 1; i < 4; i++) {
    pearl(L + (T.w * i) / 4, oy + rail * 0.34);
    pearl(L + (T.w * i) / 4, oy + oh - rail * 0.34);
  }
  for (let i = 1; i < 8; i++) {
    if (i === 4) continue;
    pearl(ox + rail * 0.34, top + (T.h * i) / 8);
    pearl(ox + ow - rail * 0.34, top + (T.h * i) / 8);
  }
  return c;
}

// ── Top gölgesi ─────────────────────────────────────────────────────────────
export function paintBallShadow(size) {
  const { c, g } = canvas(size, size);
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(0,18,26,0.62)');
  grad.addColorStop(0.55, 'rgba(0,18,26,0.36)');
  grad.addColorStop(1, 'rgba(0,18,26,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return c;
}

// ── Numara atlası: 4 × 4 hücre, beyaz zeminde siyah sayı ─────────────────────
export function paintNumbers() {
  const cell = 64;
  const { c, g } = canvas(cell * 4, cell * 4, 1);
  g.fillStyle = '#fdfbf3';
  g.fillRect(0, 0, cell * 4, cell * 4);
  g.fillStyle = '#101214';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (let n = 1; n < 16; n++) {
    g.font = `900 ${n > 9 ? 38 : 46}px Arial`;
    g.fillText(String(n), (n % 4) * cell + cell / 2, Math.floor(n / 4) * cell + cell / 2 + 3);
  }
  return c;
}

const VERTEX = `#version 300 es
in vec2 aPosition;
in vec2 aUV;
out vec2 vUV;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
void main() {
  mat3 m = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix;
  gl_Position = vec4((m * vec3(aPosition, 1.0)).xy, 0.0, 1.0);
  vUV = aUV;
}`;

const FRAGMENT = `#version 300 es
in vec2 vUV;
out vec4 finalColor;
uniform sampler2D uTexture;
uniform mat3 uSpin;
uniform vec3 uBall;
uniform float uNumber;
uniform float uFade;
void main() {
  vec2 p = vUV * 2.0 - 1.0;
  float r2 = dot(p, p);
  float edge = fwidth(r2) * 1.2;
  float alpha = 1.0 - smoothstep(1.0 - edge, 1.0, r2);
  if (alpha <= 0.0) discard;
  vec3 n = vec3(p, sqrt(max(0.0, 1.0 - r2)));
  vec3 q = n * uSpin;
  vec3 ivory = vec3(0.985, 0.97, 0.92);
  vec3 col = uBall;
  if (uNumber > 8.5) {
    float band = fwidth(q.z) + 0.01;
    col = mix(uBall, ivory, smoothstep(0.56 - band, 0.56 + band, abs(q.z)));
  }
  if (uNumber < 0.5) {
    vec3 a = abs(q);
    float m = max(a.x, max(a.y, a.z));
    col = mix(ivory, vec3(0.85, 0.16, 0.16), smoothstep(0.972, 0.982, m));
  } else {
    float s = sign(q.x);
    vec2 uv = vec2(q.y * s, q.z) / 0.5;
    float d = length(uv);
    float w = fwidth(d) + 0.02;
    vec2 cell = vec2(mod(uNumber, 4.0), floor(uNumber / 4.0));
    vec3 ink = texture(uTexture, (cell + clamp(uv * 0.5 + 0.5, 0.02, 0.98)) / 4.0).rgb;
    col = mix(ink, col, smoothstep(1.0 - w, 1.0, d));
  }
  vec3 light = normalize(vec3(-0.42, -0.62, 0.72));
  float diff = max(0.0, dot(n, light));
  float rim = pow(1.0 - n.z, 2.6);
  vec3 lit = col * (0.4 + 0.72 * diff);
  lit += vec3(0.05, 0.42, 0.46) * rim * max(0.0, n.y) * 0.7;
  lit *= 1.0 - 0.5 * rim;
  float spec = pow(max(0.0, dot(reflect(-light, n), vec3(0.0, 0.0, 1.0))), 38.0);
  lit += vec3(0.95) * spec + vec3(0.16) * pow(diff, 7.0);
  finalColor = vec4(lit * uFade, 1.0) * alpha;
}`;

const toVec = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

// Her topun kendi shader'ı (dönüş matrisi + renk); geometri ortak (1 × 1 kare, ortası 0,0)
export function createBallMeshes(PIXI) {
  const { Geometry, GlProgram, Mesh, Shader, Texture, UniformGroup } = PIXI;
  const numbers = Texture.from(paintNumbers());
  const geometry = new Geometry({
    attributes: { aPosition: [-0.5, -0.5, 0.5, -0.5, 0.5, 0.5, -0.5, 0.5], aUV: [0, 0, 1, 0, 1, 1, 0, 1] },
    indexBuffer: [0, 1, 2, 0, 2, 3],
  });
  const glProgram = GlProgram.from({ vertex: VERTEX, fragment: FRAGMENT, name: 'billiard-ball', preferredFragmentPrecision: 'highp' });
  return BALL_COLORS.map((color, n) => {
    const uniforms = new UniformGroup({
      uSpin: { value: new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]), type: 'mat3x3<f32>' },
      uBall: { value: new Float32Array(toVec(color)), type: 'vec3<f32>' },
      uNumber: { value: n, type: 'f32' },
      uFade: { value: 1, type: 'f32' },
    });
    const mesh = new Mesh({ geometry, shader: new Shader({ glProgram, resources: { ball: uniforms, uTexture: numbers.source } }) });
    mesh.eventMode = 'none';
    return { mesh, uniforms: uniforms.uniforms };
  });
}

// ── İsteka (yatay çizilir; ucu sağda) ───────────────────────────────────────
export function paintCue(length, thick) {
  const { c, g } = canvas(length, thick);
  const h = thick;
  poly(g, [[length, h * 0.31], [length, h * 0.69], [0, h], [0, 0]]);
  const body = g.createLinearGradient(0, 0, length, 0);
  [[0, '#0d0f10'], [0.012, '#0d0f10'], [0.014, '#e9d9a8'], [0.024, '#e9d9a8'], [0.026, '#101315'], [0.2, '#1b2023'],
    [0.202, '#dfe9ea'], [0.212, '#dfe9ea'], [0.214, '#5c1f16'], [0.42, '#7d2d1c'], [0.422, '#f0e2b8'], [0.434, '#f0e2b8'],
    [0.436, '#d9a866'], [0.955, '#f4dcae'], [0.957, '#ffffff'], [0.985, '#f2f4f4'], [0.987, '#25b9cc'], [1, '#1795ab']]
    .forEach(([at, color]) => body.addColorStop(at, color));
  g.fillStyle = body;
  g.fill();
  const gloss = g.createLinearGradient(0, 0, 0, h);
  gloss.addColorStop(0, 'rgba(0,0,0,0.25)');
  gloss.addColorStop(0.3, 'rgba(255,255,255,0.5)');
  gloss.addColorStop(0.5, 'rgba(255,255,255,0)');
  gloss.addColorStop(1, 'rgba(0,0,0,0.45)');
  g.fillStyle = gloss;
  g.fill();
  return c;
}

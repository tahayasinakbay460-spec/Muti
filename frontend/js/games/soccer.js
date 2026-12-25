// Parmak Futbolu ekranı (2 kişi, dik ekran). Kuralları ve fiziği SUNUCU uygular (backend app/games/soccer.py,
// soccer_physics.py): vuruşu sunucu hesaplar, cisimlerin kare kare yerini gönderir; burası yalnızca oynatır.
//
// Çizim: tek <canvas> (2D). Saha turkuaz çim şeritleri, beyaz çizgiler, ağlı kaleler; çevresinde uygulamanın
// lacivert çerçevesi ve ışıklı turkuaz şerit. Benim pullarım turkuaz, rakibinkiler altın.
// Herkes kendini ALTTA görür: 1. oyuncuya saha 180° çevrilerek çizilir (koordinatlar sunucuda değişmez).
// Vuruş (sapan): kendi pulunu parmakla tut, geriye çek; pulun önünde ok çıkar (yönü + gücü), bırakınca gider.
// Parmağı pulun üstüne geri getirip bırakmak vazgeçmektir.
import { esc, avatarImg, icon, toast } from '../ui.js';
import { playSound, playTick, playTurn, soccerSounds, useSounds, unlock } from './sound.js';
import { miniPitch, openFormationSheet, savedFormation } from './soccer-formation.js';
import { BUBBLE_MS, LOW_SECONDS, bottomBar, clockHtml, cornerTop, kitClick, paintClocks, setHtml } from './table-kit.js';

const BALL = 10;
const FRAME = 22;               // sahanın çevresindeki çerçeve (saha birimi)
// Sapan: çekiş uzunluğu → güç (0-1). Pulun yarıçapının PULL_CANCEL katından az çekiş = vazgeç;
// PULL_MAX katı (en az PULL_MIN_PX piksel) = tam güç. Güç eğrisi sunucuda (soccer_physics.shot_speed).
const PULL_CANCEL = 0.5;
const PULL_MAX = 4.2;
const PULL_MIN_PX = 120;
const GOAL_SHOW_MS = 1900;
const LAUNCH_MS = 70;           // bırakınca pulun geri çekildiği yerden öne fırlaması
const TRAIL_MS = 170;           // topun arkasındaki izin ömrü
const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

let ctx = null;
let rootEl = null;
let canvas = null;
let g = null;                    // canvas 2D çizim bağlamı
let match = null;
let matchId = null;
let bodies = null;               // ekranda çizilen yerler (oynatma sırasında karelerden)
let field = { w: 1000, h: 1580, rp: 68, rb: 40, goal_w: 520, goal_depth: 100 };
let view = { scale: 1, ox: 0, oy: 0, dpr: 1, cw: 0, ch: 0 };
let flip = false;
let seenShot = null;
let replay = null;               // { shot, start, nextEvent, then }
let goalBanner = null;           // { scorer, own, until }
let settle = null;               // { from, to, start } gol sonrası yerine dönüş
let aim = null;                  // benim nişanım { body, sx, sy } (sx, sy = parmağın ekrandaki yeri)
let maxBuzzed = false;
let rivalAim = null;             // { body?, cue, angle, power, until }
let sent = false;
let raf = 0;
let pitch = null;                // durağan saha: bir kez çizilir, her karede kopyalanır (telefonda akıcılık)
let launch = null;               // { body, dx, dy, start } bırakılan pulun öne fırlaması
let trail = [];                  // topun son yerleri { x, y, at } (saha birimi)
let sparks = [];                 // çarpma halkaları { x, y, at, power, kick }
let shake = null;                // { at, power } sert vuruşta kısa sarsıntı
let netHit = null;               // { top, x, at, power } ağın şişmesi (ekrandaki üst/alt kale)
let lastAimSent = 0;
let wasMyTurn = false;
let lastTick = 0;
let tickTimer = null;
let observer = null;
let paintedKey = '';
const bubbles = {};

const myTurn = () => match && match.status === 'playing' && match.state.turn === match.me && !match.state.result;
const busy = () => Boolean(replay || goalBanner || settle);
const mine = (i) => i < 10 && Math.floor(i / 5) === match.me;

// ── Koordinat ────────────────────────────────────────────────────────────────
function toScreen(x, y) {
  const fx = flip ? field.w - x : x;
  const fy = flip ? field.h - y : y;
  return [view.ox + fx * view.scale, view.oy + fy * view.scale];
}
function toField(sx, sy) {
  const fx = (sx - view.ox) / view.scale;
  const fy = (sy - view.oy) / view.scale;
  return flip ? [field.w - fx, field.h - fy] : [fx, fy];
}
// Ekrandaki açı ↔ sunucudaki açı (saha çevrikse 180° fark)
const fieldAngle = (screenAngle) => (flip ? screenAngle + Math.PI : screenAngle);

function fit() {
  if (!canvas) return;
  const box = canvas.parentElement;
  const cw = box.clientWidth;
  const ch = box.clientHeight;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(cw * dpr);
  canvas.height = Math.round(ch * dpr);
  canvas.style.width = `${cw}px`;
  canvas.style.height = `${ch}px`;
  // Saha ekranı boydan boya doldursun: yalnızca ince çerçeve kadar pay
  const scale = Math.min(cw / (field.w + FRAME * 2), (ch - 4) / (field.h + field.goal_depth * 2 + 8));
  view = { scale, dpr, cw, ch, ox: (cw - field.w * scale) / 2, oy: (ch - field.h * scale) / 2 };
  paintPitch();
}

// Saha, çizgiler ve çerçeve hiç değişmez: ayrı bir tuvale bir kez çizilir
function paintPitch() {
  if (!canvas?.width || !canvas.height) return;
  pitch = document.createElement('canvas');
  pitch.width = canvas.width;
  pitch.height = canvas.height;
  const main = g;
  g = pitch.getContext('2d');
  g.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  drawPitch(view.scale);
  g = main;
}

// ── Çizim ────────────────────────────────────────────────────────────────────
function draw() {
  raf = requestAnimationFrame(draw);
  if (!g || !match || !bodies) return;
  step();
  const { dpr, cw, ch } = view;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, cw, ch);
  g.save();
  if (shake) {
    const age = (performance.now() - shake.at) / 180;
    if (age >= 1) shake = null;
    else g.translate(Math.sin(age * 26) * shake.power * 4 * (1 - age), Math.cos(age * 21) * shake.power * 4 * (1 - age));
  }
  if (pitch) g.drawImage(pitch, 0, 0, cw, ch);
  drawNets();
  drawTrail();
  // Pullar, sonra top (top üstte görünsün)
  for (let i = 0; i < 10; i++) drawDisc(i);
  drawAims();
  drawBall();
  drawPosts();
  drawShutters();
  drawSparks();
  g.restore();
  if (goalBanner) drawGoalBanner();
}

function drawPitch(s) {
  const [x0, y0] = [view.ox, view.oy];
  const w = field.w * s;
  const h = field.h * s;
  const gw = field.goal_w * s;
  const gd = field.goal_depth * s;
  // Çerçeve: lacivert gövde + ışıklı turkuaz şerit
  const frame = FRAME * s;
  g.save();
  roundRect(x0 - frame, y0 - gd - 2, w + frame * 2, h + gd * 2 + 4, 14);
  const body = g.createLinearGradient(0, y0 - frame, 0, y0 + h + frame);
  body.addColorStop(0, '#164a63'); body.addColorStop(0.5, '#0b2c3f'); body.addColorStop(1, '#051824');
  g.fillStyle = body;
  g.shadowColor = 'rgba(0, 6, 12, 0.6)'; g.shadowBlur = 24; g.shadowOffsetY = 10;
  g.fill();
  g.restore();
  // Kaleler (ağ) — saha dışında, çizginin arkasında
  for (const top of [true, false]) {
    const gx = x0 + (w - gw) / 2;
    const gy = top ? y0 - gd : y0 + h;
    g.save();
    g.fillStyle = '#04141e';
    g.fillRect(gx, gy, gw, gd);
    g.restore();
  }
  // Çim şeritleri
  g.save();
  g.beginPath();
  g.rect(x0, y0, w, h);
  g.clip();
  const stripes = 12;
  for (let k = 0; k < stripes; k++) {
    g.fillStyle = k % 2 ? '#0f6266' : '#0c5559';
    g.fillRect(x0, y0 + (h / stripes) * k, w, h / stripes + 1);
  }
  const glow = g.createRadialGradient(x0 + w / 2, y0 + h / 2, 10, x0 + w / 2, y0 + h / 2, h * 0.7);
  glow.addColorStop(0, 'rgba(120, 255, 240, 0.10)'); glow.addColorStop(1, 'rgba(0, 10, 20, 0.35)');
  g.fillStyle = glow;
  g.fillRect(x0, y0, w, h);
  // Çizgiler
  g.strokeStyle = 'rgba(240, 255, 255, 0.78)';
  g.lineWidth = Math.max(1.5, 5 * s);
  g.strokeRect(x0 + 2, y0 + 2, w - 4, h - 4);
  g.beginPath(); g.moveTo(x0, y0 + h / 2); g.lineTo(x0 + w, y0 + h / 2); g.stroke();
  g.beginPath(); g.arc(x0 + w / 2, y0 + h / 2, 150 * s, 0, Math.PI * 2); g.stroke();
  g.fillStyle = 'rgba(240, 255, 255, 0.85)';
  g.beginPath(); g.arc(x0 + w / 2, y0 + h / 2, 8 * s, 0, Math.PI * 2); g.fill();
  for (const top of [true, false]) {
    const dir = top ? 1 : -1;
    const ly = top ? y0 : y0 + h;
    const bw = 780 * s; const bh = 270 * s; const sw = 600 * s; const sh = 115 * s;
    g.strokeRect(x0 + (w - bw) / 2, top ? ly : ly - bh, bw, bh);
    g.strokeRect(x0 + (w - sw) / 2, top ? ly : ly - sh, sw, sh);
    g.beginPath();
    g.arc(x0 + w / 2, ly + dir * bh, 110 * s, top ? 0 : Math.PI, top ? Math.PI : Math.PI * 2);
    g.stroke();
  }
  // "MUTI" yazısı orta yuvarlakta, çok soluk
  g.fillStyle = 'rgba(230, 255, 255, 0.07)';
  g.font = `900 ${Math.round(90 * s)}px 'Lilita One', sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('MUTI', x0 + w / 2, y0 + h / 2 + 4 * s);
  g.restore();
  // Işıklı şerit
  g.save();
  g.strokeStyle = 'rgba(111, 243, 238, 0.75)';
  g.shadowColor = 'rgba(111, 243, 238, 0.7)'; g.shadowBlur = 10;
  g.lineWidth = 2;
  roundRect(x0 - 5, y0 - 5, w + 10, h + 10, 8);
  g.stroke();
  g.restore();
}

// Ağlar: top girince arkaya doğru şişer, birkaç kez sallanıp durur
function drawNets() {
  const s = view.scale;
  const gw = field.goal_w * s;
  const gd = field.goal_depth * s;
  const gx = view.ox + (field.w * s - gw) / 2;
  const cell = gd / 5;
  const cols = Math.round(gw / cell);
  for (const top of [true, false]) {
    const gy = top ? view.oy : view.oy + field.h * s;
    const dir = top ? -1 : 1;
    let amp = 0;
    if (netHit && netHit.top === top) {
      const age = (performance.now() - netHit.at) / 1000;
      if (age > 1.2) netHit = null;
      else amp = gd * (0.25 + 0.35 * netHit.power) * Math.exp(-age * 3.5) * Math.cos(age * 13);
    }
    const point = (c, r) => {
      const x = gx + (gw * c) / cols;
      const sag = amp ? amp * (r / 5) * Math.exp(-(((x - netHit.x) / (gd * 0.9)) ** 2)) : 0;
      return [x, gy + dir * (cell * r + sag)];
    };
    g.strokeStyle = 'rgba(220, 250, 255, 0.3)';
    g.lineWidth = 1;
    g.beginPath();
    for (let c = 0; c <= cols; c++) for (let r = 0; r <= 5; r++) g[r ? 'lineTo' : 'moveTo'](...point(c, r));
    for (let r = 1; r <= 5; r++) for (let c = 0; c <= cols; c++) g[c ? 'lineTo' : 'moveTo'](...point(c, r));
    g.stroke();
    g.strokeStyle = '#f4fbfc';
    g.lineWidth = Math.max(2, 6 * s);
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(gx, gy); g.lineTo(gx, gy + dir * gd); g.lineTo(gx + gw, gy + dir * gd); g.lineTo(gx + gw, gy);
    g.stroke();
  }
}

function drawPosts() {
  const s = view.scale;
  for (const [px, py] of [[(field.w - field.goal_w) / 2, 0], [(field.w + field.goal_w) / 2, 0], [(field.w - field.goal_w) / 2, field.h], [(field.w + field.goal_w) / 2, field.h]]) {
    const [sx, sy] = toScreen(px, py);
    g.fillStyle = '#ffffff';
    g.beginPath(); g.arc(sx, sy, Math.max(3, 11 * s), 0, Math.PI * 2); g.fill();
  }
}

// Santra vuruşunda kaleler kapalı: kale ağzında ışıklı bant (top ondan seker)
function drawShutters() {
  if (goalBanner || match.state.result || !(replay ? replay.shot.kickoff : match.state.kickoff)) return;
  const s = view.scale;
  const x0 = view.ox + ((field.w - field.goal_w) / 2) * s;
  g.save();
  g.lineCap = 'round';
  g.strokeStyle = '#ffd35c';
  g.shadowColor = 'rgba(255, 211, 92, 0.9)';
  g.shadowBlur = 10;
  g.lineWidth = Math.max(4, 14 * s);
  for (const y of [view.oy, view.oy + field.h * s]) {
    g.beginPath(); g.moveTo(x0, y); g.lineTo(x0 + field.goal_w * s, y); g.stroke();
  }
  g.restore();
}

function roundRect(x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

const TEAM = {
  me: { light: '#d8fffd', mid: '#3fe0dc', dark: '#077480', rim: '#e9fffe' },
  rival: { light: '#fff4c4', mid: '#ffc53d', dark: '#9a5a00', rim: '#fff7dc' },
};

function drawDisc(i) {
  const [ox, oy] = discOffset(i);
  const [bx, by] = toScreen(bodies[i][0], bodies[i][1]);
  const x = bx + ox;
  const y = by + oy;
  const r = field.rp * view.scale;
  const team = mine(i) ? TEAM.me : TEAM.rival;
  const selectable = myTurn() && !busy() && !sent && mine(i);
  g.save();
  // Gölge
  g.fillStyle = 'rgba(0, 12, 20, 0.45)';
  g.beginPath(); g.ellipse(x + r * 0.12, y + r * 0.22, r, r * 0.92, 0, 0, Math.PI * 2); g.fill();
  // Sırası gelen pullar hafifçe nabız gibi parlar
  if (selectable) {
    const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 260);
    g.strokeStyle = `rgba(111, 243, 238, ${0.35 + pulse * 0.4})`;
    g.lineWidth = 3;
    g.beginPath(); g.arc(x, y, r + 4 + pulse * 2, 0, Math.PI * 2); g.stroke();
  }
  if (aim && aim.body === i) {
    g.shadowColor = '#6ff3ee'; g.shadowBlur = 18;
  }
  const body = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  body.addColorStop(0, team.light); body.addColorStop(0.45, team.mid); body.addColorStop(1, team.dark);
  g.fillStyle = body;
  g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  g.shadowBlur = 0;
  // Kenar halkası ve ortada yıldız amblem
  g.strokeStyle = team.rim; g.lineWidth = Math.max(1.5, r * 0.09);
  g.beginPath(); g.arc(x, y, r * 0.74, 0, Math.PI * 2); g.stroke();
  g.fillStyle = 'rgba(255, 255, 255, 0.9)';
  star(x, y, r * 0.34);
  g.restore();
}

// Nişan alırken pul parmağa doğru biraz geri kayar (yay gerilir); bırakınca yerinden öne fırlar
function discOffset(i) {
  if (aim?.body === i) {
    const pull = aimPull(aim);
    if (!pull) return [0, 0];
    const back = field.rp * view.scale * 0.5 * pull.power;
    return [-Math.cos(pull.screenAngle) * back, -Math.sin(pull.screenAngle) * back];
  }
  if (launch?.body === i) {
    const t = (performance.now() - launch.start) / LAUNCH_MS;
    if (t < 1) return [launch.dx * (1 - t * t), launch.dy * (1 - t * t)];
    launch = null;
  }
  return [0, 0];
}

function star(x, y, r) {
  g.beginPath();
  for (let k = 0; k < 10; k++) {
    const a = -Math.PI / 2 + (k * Math.PI) / 5;
    const rr = k % 2 ? r * 0.45 : r;
    g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  g.closePath();
  g.fill();
}

function drawBall() {
  const [x, y] = toScreen(bodies[BALL][0], bodies[BALL][1]);
  const r = field.rb * view.scale;
  g.save();
  g.fillStyle = 'rgba(0, 12, 20, 0.45)';
  g.beginPath(); g.ellipse(x + r * 0.15, y + r * 0.3, r, r * 0.9, 0, 0, Math.PI * 2); g.fill();
  const body = g.createRadialGradient(x - r * 0.4, y - r * 0.4, r * 0.1, x, y, r);
  body.addColorStop(0, '#ffffff'); body.addColorStop(0.7, '#e9eef1'); body.addColorStop(1, '#9fb0b8');
  g.fillStyle = body;
  g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.clip();
  // Dikişler: iki komşu beşgenin köşeleri arası
  g.strokeStyle = 'rgba(40, 55, 64, 0.55)';
  g.lineWidth = Math.max(0.8, r * 0.07);
  g.beginPath();
  for (const [a, b] of BALL_EDGES) {
    const p = between(a, b);
    const q = between(b, a);
    if (p[2] < 0 || q[2] < 0) continue;
    g.moveTo(x + p[0] * r, y + p[1] * r);
    g.lineTo(x + q[0] * r, y + q[1] * r);
  }
  g.stroke();
  // Siyah beşgenler: yalnızca topun bize bakan yüzündekiler
  g.fillStyle = '#1b2329';
  ballPoints.forEach((v, i) => {
    if (v[2] < -0.1) return;
    g.beginPath();
    for (const n of BALL_NEAR[i]) {
      const p = between(i, n);
      g.lineTo(x + p[0] * r, y + p[1] * r);
    }
    g.closePath();
    g.fill();
  });
  // Işık sabit kalır, desen altında döner: küre hissini veren bu
  const shade = g.createRadialGradient(x - r * 0.4, y - r * 0.45, r * 0.1, x, y, r);
  shade.addColorStop(0, 'rgba(255, 255, 255, 0.45)'); shade.addColorStop(0.45, 'rgba(255, 255, 255, 0)'); shade.addColorStop(1, 'rgba(0, 14, 24, 0.5)');
  g.fillStyle = shade;
  g.fillRect(x - r, y - r, r * 2, r * 2);
  g.restore();
}

// Futbol topu = köşeleri kesilmiş yirmiyüzlü: 12 köşesinin her biri bir siyah beşgendir. Köşeler küre üstünde
// tutulur ve top ilerledikçe gerçekten yuvarlanır (yol / yarıçap kadar döner).
const PHI = (1 + Math.sqrt(5)) / 2;
const unit = (v) => { const d = Math.hypot(...v); return v.map((k) => k / d); };
let ballPoints = [-1, 1].flatMap((a) => [-PHI, PHI].flatMap((b) => [[0, a, b], [a, b, 0], [b, 0, a]]))
  .map((v) => { const [x, y, z] = unit(v); return [x * 0.9 + z * 0.436, y, z * 0.9 - x * 0.436]; });
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
// Her köşenin beş komşusu, çevresinde dönüş sırasıyla
const BALL_NEAR = ballPoints.map((v, i) => {
  const near = ballPoints.map((_, n) => n).filter((n) => n !== i && dot(v, ballPoints[n]) > 0.4);
  const ring = [near.shift()];
  while (near.length) {
    const last = ballPoints[ring[ring.length - 1]];
    near.sort((a, b) => dot(last, ballPoints[b]) - dot(last, ballPoints[a]));
    ring.push(near.shift());
  }
  return ring;
});
const BALL_EDGES = BALL_NEAR.flatMap((near, i) => near.filter((n) => n > i).map((n) => [i, n]));
// a köşesinden b'ye üçte bir yol: beşgenin o yöndeki köşesi
const between = (a, b) => unit(ballPoints[a].map((k, n) => k * 2 + ballPoints[b][n]));

// Topu ekranda (dx, dy) piksel yuvarla: yola dik eksen çevresinde dönüş
function rollBall(dx, dy) {
  const d = Math.hypot(dx, dy);
  if (d < 0.01) return;
  const angle = d / (field.rb * view.scale);
  const [ax, ay] = [-dy / d, dx / d];
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  ballPoints = ballPoints.map(([x, y, z]) => {
    const k = (ax * x + ay * y) * (1 - c);
    return unit([x * c + ay * z * s + ax * k, y * c - ax * z * s + ay * k, z * c + (ax * y - ay * x) * s]);
  });
}

// Hızlı topun arkasında solan iz
function drawTrail() {
  const now = performance.now();
  trail = trail.filter((p) => now - p.at < TRAIL_MS);
  if (trail.length < 2) return;
  const r = field.rb * view.scale;
  g.save();
  g.lineCap = 'butt';             // yuvarlak uç parçaların üst üste bindiği yerde boncuk gibi iz bırakıyor
  for (let i = 1; i < trail.length; i++) {
    const a = trail[i - 1];
    const b = trail[i];
    const speed = Math.hypot(b.x - a.x, b.y - a.y) / Math.max(1, b.at - a.at);      // birim/ms
    const life = 1 - (now - b.at) / TRAIL_MS;
    const alpha = Math.min(0.3, Math.max(0, speed - 0.7) * 0.2) * life;
    if (alpha <= 0.01) continue;
    g.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
    g.lineWidth = r * 1.7 * life;
    g.beginPath(); g.moveTo(...toScreen(a.x, a.y)); g.lineTo(...toScreen(b.x, b.y)); g.stroke();
  }
  g.restore();
}

// Çarpma anı: dışa açılan halka, topa vuruşta kısa ışın çizgileri
function drawSparks() {
  const now = performance.now();
  sparks = sparks.filter((p) => now - p.at < 260);
  for (const p of sparks) {
    const t = (now - p.at) / 260;
    const [x, y] = toScreen(p.x, p.y);
    const r = field.rb * view.scale * (0.5 + t * (1 + p.power * 1.6));
    g.save();
    g.strokeStyle = `rgba(255, 255, 255, ${(1 - t) * (0.3 + p.power * 0.6)})`;
    g.lineWidth = 1 + (1 - t) * 3 * p.power;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2);
    if (p.kick) {
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4 + 0.3;
        g.moveTo(x + Math.cos(a) * r * 1.2, y + Math.sin(a) * r * 1.2);
        g.lineTo(x + Math.cos(a) * r * 1.6, y + Math.sin(a) * r * 1.6);
      }
    }
    g.stroke();
    g.restore();
  }
}

// Gücün rengi: turkuaz → sarı → kırmızı
function powerColor(p, alpha = 1) {
  const stops = [[111, 243, 238], [255, 214, 74], [255, 84, 72]];
  const t = Math.min(1, Math.max(0, p)) * 2;
  const [a, b] = t < 1 ? [stops[0], stops[1]] : [stops[1], stops[2]];
  const k = t < 1 ? t : t - 1;
  return `rgba(${a.map((v, n) => Math.round(v + (b[n] - v) * k)).join(', ')}, ${alpha})`;
}

// Pul bu yönde ilk neye değer? Dönüş (ekran): { x, y, hit, nx, ny }; hit = değdiği cisim (null = kenar)
function firstContact(body, angle) {
  const r = field.rp * view.scale;
  const [x, y] = toScreen(bodies[body][0], bodies[body][1]);
  const ux = Math.cos(angle);
  const uy = Math.sin(angle);
  const s = view.scale;
  const limits = [
    ux > 0 ? (view.ox + field.w * s - r - x) / ux : ux < 0 ? (view.ox + r - x) / ux : Infinity,
    uy > 0 ? (view.oy + field.h * s - r - y) / uy : uy < 0 ? (view.oy + r - y) / uy : Infinity,
  ];
  let dist = Math.max(0, Math.min(...limits));
  let hit = null;
  for (let i = 0; i < bodies.length; i++) {
    if (i === body) continue;
    const [bx, by] = toScreen(bodies[i][0], bodies[i][1]);
    const along = (bx - x) * ux + (by - y) * uy;
    const side = (bx - x) * uy - (by - y) * ux;
    const reach = r + (i === BALL ? field.rb * s : r);
    if (along <= 0 || Math.abs(side) >= reach) continue;
    const d = Math.max(0, along - Math.sqrt(reach * reach - side * side));
    if (d < dist) { dist = d; hit = i; }
  }
  const at = { x: x + ux * dist, y: y + uy * dist, hit, dist };
  if (hit !== null) {
    const [bx, by] = toScreen(bodies[hit][0], bodies[hit][1]);
    const d = Math.hypot(bx - at.x, by - at.y) || 1;
    Object.assign(at, { bx, by, nx: (bx - at.x) / d, ny: (by - at.y) / d });
  }
  return at;
}

// Nişan yardımı: pulun değeceği yer (boş halka) ve topa değiyorsa topun çıkış yönü
function drawPrediction(body, angle) {
  const r = field.rp * view.scale;
  const [x, y] = toScreen(bodies[body][0], bodies[body][1]);
  const c = firstContact(body, angle);
  g.save();
  g.strokeStyle = 'rgba(240, 255, 255, 0.4)';
  g.lineWidth = 2;
  g.lineCap = 'round';
  g.setLineDash([4, 9]);
  g.beginPath(); g.moveTo(x, y); g.lineTo(c.x, c.y); g.stroke();
  g.setLineDash([]);
  g.beginPath(); g.arc(c.x, c.y, r * 0.96, 0, Math.PI * 2); g.stroke();
  if (c.hit === BALL) {
    const from = field.rb * view.scale + 3;
    g.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    g.lineWidth = 3;
    g.beginPath(); g.moveTo(c.bx + c.nx * from, c.by + c.ny * from); g.lineTo(c.bx + c.nx * (from + r * 2.2), c.by + c.ny * (from + r * 2.2)); g.stroke();
  }
  g.restore();
}

// Ok: pulun kenarından vuruş yönüne, gücü kadar uzun.
function arrow(x, y, angle, power, rival) {
  const r = field.rp * view.scale;
  const ux = Math.cos(angle);
  const uy = Math.sin(angle);
  const start = r + 6;
  const len = r * 0.7 + power * r * 2.3;
  const tip = start + len;
  const color = rival ? 'rgba(255, 205, 80, 0.95)' : powerColor(power);
  g.save();
  // Gövde: dipte ince, uca doğru kalınlaşan
  const w0 = r * 0.16;
  const w1 = r * (0.3 + power * 0.18);
  const head = r * (0.75 + power * 0.25);
  const nx = -uy;
  const ny = ux;
  const bx = x + ux * (tip - head);
  const by = y + uy * (tip - head);
  g.shadowColor = color;
  g.shadowBlur = 10 + power * 14;
  const grad = g.createLinearGradient(x + ux * start, y + uy * start, x + ux * tip, y + uy * tip);
  grad.addColorStop(0, rival ? 'rgba(255, 205, 80, 0.25)' : powerColor(0, 0.35));
  grad.addColorStop(1, color);
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(x + ux * start + nx * w0, y + uy * start + ny * w0);
  g.lineTo(bx + nx * w1, by + ny * w1);
  g.lineTo(bx + nx * w1 * 2, by + ny * w1 * 2);
  g.lineTo(x + ux * tip, y + uy * tip);
  g.lineTo(bx - nx * w1 * 2, by - ny * w1 * 2);
  g.lineTo(bx - nx * w1, by - ny * w1);
  g.lineTo(x + ux * start - nx * w0, y + uy * start - ny * w0);
  g.closePath();
  g.fill();
  g.shadowBlur = 0;
  g.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  g.lineWidth = 1.5;
  g.stroke();
  // Güç halkası: pulun çevresinde gücü kadar dolan yay
  g.strokeStyle = color;
  g.lineWidth = 4;
  g.lineCap = 'round';
  g.beginPath();
  g.arc(x, y, r + 7, angle + Math.PI - power * Math.PI, angle + Math.PI + power * Math.PI);
  g.stroke();
  g.restore();
}

function drawAims() {
  if (aim) {
    const pull = aimPull(aim);
    const [x, y] = toScreen(bodies[aim.body][0], bodies[aim.body][1]);
    // Lastik: pulun merkezinden parmağa ince çizgi (geri çekildiğini hissettirir)
    g.save();
    g.strokeStyle = 'rgba(240, 255, 255, 0.35)';
    g.lineWidth = 2;
    g.beginPath(); g.moveTo(x, y); g.lineTo(aim.sx, aim.sy); g.stroke();
    g.fillStyle = 'rgba(240, 255, 255, 0.5)';
    g.beginPath(); g.arc(aim.sx, aim.sy, 5, 0, Math.PI * 2); g.fill();
    g.restore();
    if (pull) {
      drawPrediction(aim.body, pull.screenAngle);
      const [ox, oy] = discOffset(aim.body);
      arrow(x + ox, y + oy, pull.screenAngle, pull.power, false);
    }
  }
  if (rivalAim && rivalAim.until > Date.now() && !busy() && match.state.turn !== match.me) {
    // Rakibin nişanı: dokunduğu pulda altın ok (açı sunucu koordinatında gelir)
    const body = nearestRival(rivalAim.cue);
    if (body !== null && rivalAim.power > 0) {
      const [x, y] = toScreen(bodies[body][0], bodies[body][1]);
      arrow(x, y, flip ? rivalAim.angle - Math.PI : rivalAim.angle, rivalAim.power, true);
    }
  }
}

function nearestRival(cue) {
  if (!cue) return null;
  let best = null;
  let bestD = Infinity;
  for (let i = 0; i < 10; i++) {
    if (mine(i)) continue;
    const d = Math.hypot(bodies[i][0] - cue[0], bodies[i][1] - cue[1]);
    if (d < bestD) { best = i; bestD = d; }
  }
  return bestD < field.rp * 2 ? best : null;
}

function drawGoalBanner() {
  const { scorer, own, until } = goalBanner;
  const left = (until - performance.now()) / GOAL_SHOW_MS;
  const t = 1 - Math.max(0, left);
  const scale = Math.min(1, t * 5) * (1 + Math.sin(t * 20) * 0.03);
  const mineGoal = scorer === match.me;
  g.save();
  g.translate(view.cw / 2, view.ch / 2);
  g.scale(scale, scale);
  g.fillStyle = 'rgba(3, 15, 26, 0.7)';
  roundRect(-150, -62, 300, 124, 26);
  g.fill();
  g.strokeStyle = mineGoal ? '#6ff3ee' : '#ffc53d';
  g.lineWidth = 3;
  g.stroke();
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = "400 58px 'Lilita One', sans-serif";
  g.fillStyle = mineGoal ? '#6ff3ee' : '#ffd35c';
  g.shadowColor = g.fillStyle; g.shadowBlur = 18;
  g.fillText('GOL!', 0, -12);
  g.shadowBlur = 0;
  g.font = '700 15px sans-serif';
  g.fillStyle = '#e4f5fa';
  g.fillText(own ? 'Kendi kalesine' : mineGoal ? 'Harika vuruş!' : 'Rakip attı', 0, 34);
  g.restore();
}

// ── Oynatma ─────────────────────────────────────────────────────────────────
function startReplay(shot) {
  replay = { shot, start: performance.now(), nextEvent: 0 };
  bodies = shot.start.map((b) => [...b]);
  aim = null;
  trail = [];
  soccerSounds.flick(shot.power);
}

function step() {
  const now = performance.now();
  if (replay) {
    const { shot } = replay;
    const elapsed = now - replay.start;
    const times = shot.times;
    let k = 0;
    while (k < times.length - 1 && times[k + 1] <= elapsed) k++;
    const frame = shot.frames[k];
    const next = shot.frames[Math.min(k + 1, shot.frames.length - 1)];
    const span = (times[k + 1] ?? times[k]) - times[k] || 1;
    const t = Math.min(1, Math.max(0, (elapsed - times[k]) / span));
    const prevBall = bodies[BALL];
    for (let i = 0; i < 11; i++) {
      bodies[i] = [frame[i * 2] + (next[i * 2] - frame[i * 2]) * t, frame[i * 2 + 1] + (next[i * 2 + 1] - frame[i * 2 + 1]) * t];
    }
    const [ax, ay] = toScreen(prevBall[0], prevBall[1]);
    const [zx, zy] = toScreen(bodies[BALL][0], bodies[BALL][1]);
    rollBall(zx - ax, zy - ay);
    trail.push({ x: bodies[BALL][0], y: bodies[BALL][1], at: now });
    while (replay.nextEvent < shot.events.length && shot.events[replay.nextEvent][0] <= k) {
      impact(shot.events[replay.nextEvent], shot);
      replay.nextEvent++;
    }
    if (elapsed >= times[times.length - 1]) {
      replay = null;
      if (shot.goal !== null && shot.goal !== undefined) {
        goalBanner ??= { scorer: shot.goal, own: shot.own_goal, until: now + GOAL_SHOW_MS };
      } else {
        bodies = match.state.bodies.map((b) => [...b]);
        afterSettled();
      }
    }
  } else if (goalBanner && now >= goalBanner.until) {
    goalBanner = null;
    settle = { from: bodies.map((b) => [...b]), to: match.state.bodies.map((b) => [...b]), start: now };
  } else if (settle) {
    const t = Math.min(1, (now - settle.start) / 450);
    const e = 1 - (1 - t) ** 3;
    bodies = settle.from.map((b, i) => [b[0] + (settle.to[i][0] - b[0]) * e, b[1] + (settle.to[i][1] - b[1]) * e]);
    if (t >= 1) {
      settle = null;
      afterSettled();
    }
  }
}

function afterSettled() {
  paintLayer();
  if (match.status === 'finished') ctx?.refresh();
  else if (myTurn()) playTurn();
}

// Çarpma anı: ses + görüntü + titreşim aynı karede
function impact([frame, kind, body, power], shot) {
  const now = performance.now();
  const x = shot.frames[frame][body * 2];
  const y = shot.frames[frame][body * 2 + 1];
  if (kind === 'kick') {
    soccerSounds.kick(power);
    sparks.push({ x, y, at: now, power, kick: true });
    if (power > 0.45 && !calm) shake = { at: now, power };
    if (shot.seat === match.me) navigator.vibrate?.(Math.round(8 + power * 22));
  } else if (kind === 'clack') {
    soccerSounds.clack(power);
    if (power > 0.15) sparks.push({ x, y, at: now, power: power * 0.6 });
  } else if (kind === 'wall') soccerSounds.wall(power);
  else if (kind === 'post') {
    soccerSounds.post(power);
    sparks.push({ x, y, at: now, power: Math.max(0.5, power) });
  } else if (kind === 'goal') {
    const [sx, sy] = toScreen(x, y);
    netHit = { top: sy < view.ch / 2, x: sx, at: now, power };
    goalBanner = { scorer: shot.goal, own: shot.own_goal, until: now + GOAL_SHOW_MS };
    paintLayer();
    soccerSounds.net(power);
    playSound('ui:good', { volume: 0.9, delay: 0.12 });
    navigator.vibrate?.([30, 40, 60]);
  }
}

// ── HTML katı ────────────────────────────────────────────────────────────────
function seatHtml(seat) {
  const p = match.players[seat];
  const isMe = seat === match.me;
  const s = match.state;
  const bubble = bubbles[seat]?.until > Date.now() ? bubbles[seat].text : '';
  const inVoice = !p.is_bot && (ctx?.voice?.state.joined || []).includes(p.id);
  const turn = match.status === 'playing' && s.turn === seat && !s.result;
  return `
    <button class="sc-seat ${isMe ? 'is-me' : 'is-rival'} ${turn ? 'is-turn' : ''}" data-player="${seat}" aria-label="${esc(p.display_name)} profili">
      <span class="bt-avatar sc-avatar">${avatarImg(p, 'avatar-sm')}${clockHtml(seat)}${inVoice ? `<em class="bt-mic">${icon('mic', 12)}</em>` : ''}</span>
      <b>${esc(isMe ? 'Sen' : p.display_name)}</b>
      ${bubble ? `<span class="okx-bubble sc-bubble">${esc(bubble)}</span>` : ''}
    </button>`;
}

function statusText() {
  const s = match.state;
  if (match.status !== 'playing' || s.result) return '';
  if (busy()) return '';
  if (s.message && s.timeout) return esc(s.message);
  if (s.kickoff && myTurn()) return '<b>Sıra sende:</b> santra, bu vuruşta kaleler kapalı';
  return myTurn() ? '<b>Sıra sende:</b> pulu geri çek, nişan al, bırak' : `<b>${esc(match.players[s.turn].display_name)}</b> nişan alıyor…`;
}

function paintLayer() {
  if (!rootEl || !match) return;
  const s = match.state;
  // Sunucu skoru vuruşla birlikte gönderir; top ağa girmeden gösterilirse golü önceden söyler
  const pending = replay && !goalBanner ? replay.shot.goal : null;
  const score = s.score.map((n, seat) => (seat === pending ? n - 1 : n));
  const top = rootEl.querySelector('[data-sc="top"]');
  setHtml(top, `
    ${cornerTop({ height: 52, left: `<button class="kit-btn" data-action="back" aria-label="Geri">${icon('chevron-left', 22)}</button>` })}
    <div class="sc-board">
      ${seatHtml(match.me)}
      <div class="sc-score"><b class="is-me">${score[match.me]}</b><span>:</span><b class="is-rival">${score[1 - match.me]}</b>
        <small>${s.goals_to_win} gol kazanır · ${Math.min(s.shot_no + 1, s.max_turns)}/${s.max_turns}</small></div>
      ${seatHtml(1 - match.me)}
    </div>`);
  setHtml(rootEl.querySelector('[data-sc="status"]'), `<p>${statusText()}</p>`);
  setHtml(rootEl.querySelector('[data-sc="bar"]'), bottomBar(ctx, match, 'height:64px'));
  // Pullarımın ekrandaki yeri (tarayıcı testi parmağı buraya koyar)
  if (bodies && canvas) canvas.dataset.mine = JSON.stringify(bodies.filter((_, i) => mine(i)).map(([x, y]) => toScreen(x, y).map(Math.round)));
  paintClock();
}

function paintClock() {
  if (!match || !rootEl) return;
  const show = match.status === 'playing' && match.deadline && !busy();
  const left = paintClocks(rootEl, match, show);
  if (show && myTurn() && left > 0 && left <= LOW_SECONDS && Math.ceil(left) !== lastTick) {
    lastTick = Math.ceil(left);
    playTick();
  }
}

// ── Dokunma: pula dokun, sürükle, bırak (fiske) ─────────────────────────────
function pointerPos(e) {
  const rect = canvas.getBoundingClientRect();
  return [e.clientX - rect.left, e.clientY - rect.top];
}

// Çekişten vuruş: yön = parmaktan pula doğru (sapan), güç = çekiş uzunluğu. Az çekiş = null (vazgeç).
function aimPull(a) {
  const [x, y] = toScreen(bodies[a.body][0], bodies[a.body][1]);
  const dx = x - a.sx;
  const dy = y - a.sy;
  const len = Math.hypot(dx, dy);
  const r = field.rp * view.scale;
  const min = r * PULL_CANCEL;
  if (len < min) return null;
  const max = Math.max(r * PULL_MAX, PULL_MIN_PX);
  const power = Math.min(1, (len - min) / (max - min));
  const screenAngle = Math.atan2(dy, dx);
  return { screenAngle, angle: fieldAngle(screenAngle), power: Math.max(0.03, power) };
}

function onDown(e) {
  unlock();
  if (!myTurn() || busy() || sent) return;
  const [sx, sy] = pointerPos(e);
  const [fx, fy] = toField(sx, sy);
  let best = null;
  let bestD = field.rp * 1.6;
  for (let i = 0; i < 10; i++) {
    if (!mine(i)) continue;
    const d = Math.hypot(bodies[i][0] - fx, bodies[i][1] - fy);
    if (d < bestD) { best = i; bestD = d; }
  }
  if (best === null) return;
  e.preventDefault();
  canvas.setPointerCapture?.(e.pointerId);
  aim = { body: best, sx, sy };
  maxBuzzed = false;
  sendAimNow();
}

function onMove(e) {
  if (!aim) return;
  const [sx, sy] = pointerPos(e);
  aim.sx = sx;
  aim.sy = sy;
  // Tam güce ulaşınca telefon bir kez kısaca titrer (destekleyen cihazda)
  const pull = aimPull(aim);
  const full = Boolean(pull && pull.power >= 1);
  if (full && !maxBuzzed) navigator.vibrate?.(12);
  maxBuzzed = full;
  if (performance.now() - lastAimSent > 90) sendAimNow();
}

// Rakibin ekranında nişanım görünsün: hangi pul (cue), yön ve güç
function sendAimNow() {
  if (match.players[1 - match.me].is_bot) return;
  lastAimSent = performance.now();
  const [cx, cy] = bodies[aim.body];
  const pull = aimPull(aim);
  ctx?.sendAim?.({ angle: pull ? normal(pull.angle) : 0, power: pull ? Math.round(pull.power * 100) / 100 : 0, cue: [Math.max(0, cx), Math.max(0, cy)] });
}

const normal = (a) => Math.atan2(Math.sin(a), Math.cos(a));

function onUp() {
  if (!aim) return;
  const drag = aim;
  aim = null;
  const shot = aimPull(drag);
  if (!shot) {                                        // pulun üstüne geri bıraktı: vazgeçti
    if (!match.players[1 - match.me].is_bot) ctx?.sendAim?.({ angle: 0, power: 0, cue: [0, 0] });
    return;
  }
  sent = true;
  const back = field.rp * view.scale * 0.5 * shot.power;
  launch = { body: drag.body, dx: -Math.cos(shot.screenAngle) * back, dy: -Math.sin(shot.screenAngle) * back, start: performance.now() };
  ctx?.send({ piece: drag.body - match.me * 5, angle: normal(shot.angle), power: Math.round(shot.power * 1000) / 1000 });
}

function onClick(e) {
  unlock();
  if (!match) return;
  kitClick(e, {
    match, ctx, repaint: paintLayer,
    items: match.status === 'playing' ? [{ label: 'Dizilişim', desc: 'Değişiklik bir sonraki santrada geçerli olur', run: changeFormation }] : [],
  });
}

// Maç içinde diziliş: sunucu saklar, sonraki golden sonra pullar yeni yerlerine dizilir
function changeFormation() {
  openFormationSheet({
    note: 'Yeni dizilişin bir sonraki santrada geçerli olur; rakibin o zamana kadar görmez. Süren işlemeye devam eder.',
    onSave: (formation) => {
      if (match?.status !== 'playing') return;
      ctx?.send({ formation });
      toast('Dizilişin bir sonraki santrada geçerli olacak');
    },
  });
}

// Giriş ekranındaki "Dizilişim" tuşu
const lobbyOptions = [{
  name: 'formation', label: 'Dizilişini değiştir',
  desc: () => `Şu an: ${savedFormation().name}`,
  art: () => miniPitch(savedFormation().spots),
  open: (done) => openFormationSheet({ onSave: () => { done(); toast('Dizilişin kaydedildi'); } }),
}];

// ── play.js arayüzü ─────────────────────────────────────────────────────────
function afterRender(container, m) {
  const fresh = matchId !== m.match_id;
  match = m;
  const host = container.querySelector('#sc-host');
  if (!host || !rootEl) return;
  if (rootEl.parentElement !== host) host.append(rootEl);
  field = m.state.field || field;
  flip = m.me === 1;
  if (fresh) {
    matchId = m.match_id;
    seenShot = m.state.shot?.no ?? 0;
    replay = goalBanner = settle = aim = launch = shake = netHit = null;
    trail = [];
    sparks = [];
    bodies = m.state.bodies.map((b) => [...b]);
    fit();
  }
  const shot = m.state.shot;
  if (shot && shot.no > seenShot) {
    seenShot = shot.no;
    sent = false;
    startReplay(shot);
  } else if (!busy()) {
    bodies = m.state.bodies.map((b) => [...b]);
  }
  const key = `${m.state.turn_no}:${m.status}`;
  if (key !== paintedKey) {
    paintedKey = key;
    sent = false;
    if (!busy() && myTurn() && !wasMyTurn) playTurn();
  }
  wasMyTurn = myTurn();
  paintLayer();
}

function attach(root, options) {
  ctx = options;
  useSounds('soccer');
  useSounds('ui');
  rootEl = document.createElement('div');
  rootEl.className = 'sc-table';
  rootEl.innerHTML = `
    <div class="okx-layer lu-layer sc-layer">
      <div class="sc-top" data-sc="top"></div>
      <div class="sc-pitch"><div class="sc-status" data-sc="status"></div><canvas class="sc-canvas" aria-label="Futbol sahası"></canvas></div>
      <div class="sc-bar" data-sc="bar"></div>
    </div>`;
  canvas = rootEl.querySelector('canvas');
  g = canvas.getContext('2d');
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', () => { aim = null; });
  rootEl.addEventListener('click', onClick);
  observer = new ResizeObserver(fit);
  observer.observe(rootEl.querySelector('.sc-pitch'));
  tickTimer = setInterval(paintClock, 100);
  document.fonts?.ready.then(paintPitch);       // sahadaki yazı doğru yazı tipiyle çizilsin
  raf = requestAnimationFrame(draw);
  return () => {
    cancelAnimationFrame(raf);
    clearInterval(tickTimer);
    observer?.disconnect();
    rootEl?.remove();
    rootEl = canvas = g = ctx = match = matchId = bodies = pitch = null;
    replay = goalBanner = settle = aim = rivalAim = launch = shake = netHit = null;
    seenShot = null;
    sent = false;
    wasMyTurn = false;
    paintedKey = '';
  };
}

function onError() {
  sent = false;
  aim = null;
}

function onAim(a) {
  if (match && a.match_id === match.match_id && a.seat !== match.me) rivalAim = { ...a, until: Date.now() + 1400 };
}

function onChat(seat, text) {
  bubbles[seat] = { text, until: Date.now() + BUBBLE_MS };
  paintLayer();
  setTimeout(() => { if (match) paintLayer(); }, BUBBLE_MS + 100);
}

// Son gol görünsün, sonra sonuç paneli
function resultReady(m) {
  if (matchId !== m.match_id || !m.state.shot) return true;
  return seenShot >= m.state.shot.no && !busy();
}

function resultExtra(m) {
  const r = m.state.result;
  if (!r) return '';
  const why = r.why === 'turns' ? 'Vuruş hakkı bitti' : r.why === 'idle' ? 'Üst üste 3 kez süre doldu' : `${m.state.goals_to_win} gole ulaştı`;
  return `<p class="ok-result-how">${why} · <b>${m.state.score[m.me]} - ${m.state.score[1 - m.me]}</b></p>`;
}

export const soccerView = {
  render: () => '<div class="sc-host" id="sc-host"></div>',
  afterRender, attach, onError, onAim, onChat, onVoice: () => paintLayer(), statusText: () => '', resultExtra, resultReady,
  ownPlayers: true, fullscreen: true, icon: '⚽',
  hint: 'Sıra sende iken kendi pullarından birine dokun ve parmağını geriye çek: pulun önünde ok çıkar. Ne kadar çok çekersen ok o kadar uzar, vuruş o kadar sert olur. Bırakınca pul okun yönünde gider; vazgeçmek için parmağını pulun üstüne geri getirip bırak. Topu rakip kaleye sok; 3 gol atan kazanır.',
  lobbyOptions,
  setup: () => savedFormation().spots,
  lobby: { human: 'Gerçek bir rakiple maç yap', bot: 'Botla hemen başla' },
};

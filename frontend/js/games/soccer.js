// Parmak Futbolu ekranı (2 kişi, dik ekran). Kuralları ve fiziği SUNUCU uygular (backend app/games/soccer.py,
// soccer_physics.py): vuruşu sunucu hesaplar, cisimlerin kare kare yerini gönderir; burası yalnızca oynatır.
//
// Çizim: tek <canvas> (2D). Saha turkuaz çim şeritleri, beyaz çizgiler, ağlı kaleler; çevresinde uygulamanın
// lacivert çerçevesi ve ışıklı turkuaz şerit. Benim pullarım turkuaz, rakibinkiler altın.
// Herkes kendini ALTTA görür: 1. oyuncuya saha 180° çevrilerek çizilir (koordinatlar sunucuda değişmez).
// Vuruş (sapan): kendi pulunu parmakla tut, geriye çek; pulun önünde ok çıkar (yönü + gücü), bırakınca gider.
// Parmağı pulun üstüne geri getirip bırakmak vazgeçmektir.
import { esc, avatarImg, icon } from '../ui.js';
import { billiardSounds, playSound, playTick, playTurn, useSounds, unlock } from './sound.js';
import { BUBBLE_MS, LOW_SECONDS, bottomBar, clockHtml, cornerTop, kitClick, paintClocks, setHtml } from './table-kit.js';

const BALL = 10;
const GOAL_DEPTH = 60;          // kalenin çizgiden dışarı taşan derinliği (çizim)
const FRAME = 22;               // sahanın çevresindeki çerçeve (saha birimi)
// Sapan: çekiş uzunluğu → güç (0-1). Pulun yarıçapının PULL_CANCEL katından az çekiş = vazgeç;
// PULL_MAX katı (en az PULL_MIN_PX piksel) = tam güç. Güç eğrisi sunucuda (soccer_physics.shot_speed).
const PULL_CANCEL = 0.5;
const PULL_MAX = 4.2;
const PULL_MIN_PX = 120;
const GOAL_SHOW_MS = 1900;

let ctx = null;
let rootEl = null;
let canvas = null;
let g = null;                    // canvas 2D çizim bağlamı
let match = null;
let matchId = null;
let bodies = null;               // ekranda çizilen yerler (oynatma sırasında karelerden)
let field = { w: 1000, h: 1700, rp: 68, rb: 40, goal_w: 380 };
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
let ballSpin = 0;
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
  const scale = Math.min(cw / (field.w + FRAME * 2), (ch - 4) / (field.h + GOAL_DEPTH * 2 + 8));
  view = { scale, dpr, cw, ch, ox: (cw - field.w * scale) / 2, oy: (ch - field.h * scale) / 2 };
}

// ── Çizim ────────────────────────────────────────────────────────────────────
function draw() {
  raf = requestAnimationFrame(draw);
  if (!g || !match || !bodies) return;
  step();
  const { dpr, cw, ch, scale } = view;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, cw, ch);
  drawPitch(scale);
  // Pullar, sonra top (top üstte görünsün)
  for (let i = 0; i < 10; i++) drawDisc(i);
  drawAims();
  drawBall();
  if (goalBanner) drawGoalBanner();
}

function drawPitch(s) {
  const [x0, y0] = [view.ox, view.oy];
  const w = field.w * s;
  const h = field.h * s;
  const gw = field.goal_w * s;
  const gd = GOAL_DEPTH * s;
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
    g.strokeStyle = 'rgba(220, 250, 255, 0.22)';
    g.lineWidth = 1;
    g.beginPath();
    for (let k = 0; k <= gw; k += 9) { g.moveTo(gx + k, gy); g.lineTo(gx + k, gy + gd); }
    for (let k = 0; k <= gd; k += 9) { g.moveTo(gx, gy + k); g.lineTo(gx + gw, gy + k); }
    g.stroke();
    g.strokeStyle = '#f4fbfc';
    g.lineWidth = Math.max(2, 5 * s);
    g.strokeRect(gx, gy, gw, gd);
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
    const bw = 620 * s; const bh = 230 * s; const sw = 360 * s; const sh = 90 * s;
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
  // Direkler
  for (const [px, py] of [[(field.w - field.goal_w) / 2, 0], [(field.w + field.goal_w) / 2, 0], [(field.w - field.goal_w) / 2, field.h], [(field.w + field.goal_w) / 2, field.h]]) {
    const [sx, sy] = toScreen(px, py);
    g.fillStyle = '#ffffff';
    g.beginPath(); g.arc(sx, sy, Math.max(3, 11 * s), 0, Math.PI * 2); g.fill();
  }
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
  const [x, y] = toScreen(bodies[i][0], bodies[i][1]);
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
  // Siyah beşgenler: top yuvarlandıkça döner
  g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.clip();
  g.fillStyle = '#1b2329';
  pentagon(x, y, r * 0.36, ballSpin);
  for (let k = 0; k < 5; k++) {
    const a = ballSpin + (k * Math.PI * 2) / 5 - Math.PI / 2;
    pentagon(x + Math.cos(a) * r * 0.95, y + Math.sin(a) * r * 0.95, r * 0.3, a);
  }
  g.restore();
}

function pentagon(x, y, r, rot) {
  g.beginPath();
  for (let k = 0; k < 5; k++) {
    const a = rot + (k * Math.PI * 2) / 5 - Math.PI / 2;
    g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  g.closePath();
  g.fill();
}

// Gücün rengi: turkuaz → sarı → kırmızı
function powerColor(p, alpha = 1) {
  const stops = [[111, 243, 238], [255, 214, 74], [255, 84, 72]];
  const t = Math.min(1, Math.max(0, p)) * 2;
  const [a, b] = t < 1 ? [stops[0], stops[1]] : [stops[1], stops[2]];
  const k = t < 1 ? t : t - 1;
  return `rgba(${a.map((v, n) => Math.round(v + (b[n] - v) * k)).join(', ')}, ${alpha})`;
}

// Ok: pulun kenarından vuruş yönüne, gücü kadar uzun. Arkasında kesik çizgiyle kısa bir yol tahmini.
function arrow(x, y, angle, power, rival) {
  const r = field.rp * view.scale;
  const ux = Math.cos(angle);
  const uy = Math.sin(angle);
  const start = r + 6;
  const len = r * 0.7 + power * r * 3.6;
  const tip = start + len;
  const color = rival ? 'rgba(255, 205, 80, 0.95)' : powerColor(power);
  g.save();
  // Yol tahmini (yalnızca yön; çarpışma hesabı yok)
  g.setLineDash([4, 9]);
  g.lineCap = 'round';
  g.strokeStyle = 'rgba(240, 255, 255, 0.28)';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(x + ux * tip, y + uy * tip);
  g.lineTo(x + ux * (tip + r * 4), y + uy * (tip + r * 4));
  g.stroke();
  g.setLineDash([]);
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
    if (pull) arrow(x, y, pull.screenAngle, pull.power, false);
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
    ballSpin += Math.hypot(bodies[BALL][0] - prevBall[0], bodies[BALL][1] - prevBall[1]) / (field.rb * 1.4);
    while (replay.nextEvent < shot.events.length && shot.events[replay.nextEvent][0] <= k) {
      sound(shot.events[replay.nextEvent]);
      replay.nextEvent++;
    }
    if (elapsed >= times[times.length - 1]) {
      replay = null;
      if (shot.goal !== null && shot.goal !== undefined) {
        goalBanner = { scorer: shot.goal, own: shot.own_goal, until: now + GOAL_SHOW_MS };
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

function sound(e) {
  const [, kind, , power] = e;
  if (kind === 'kick') billiardSounds.clack(power);
  else if (kind === 'clack') billiardSounds.clack(power * 0.7);
  else if (kind === 'wall') billiardSounds.cushion(power);
  else if (kind === 'post') billiardSounds.clack(1);
  else if (kind === 'goal') playSound('ui:good', { volume: 0.9 });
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
  return myTurn() ? '<b>Sıra sende:</b> pulu geri çek, nişan al, bırak' : `<b>${esc(match.players[s.turn].display_name)}</b> nişan alıyor…`;
}

function paintLayer() {
  if (!rootEl || !match) return;
  const s = match.state;
  const top = rootEl.querySelector('[data-sc="top"]');
  setHtml(top, `
    ${cornerTop({ height: 52, left: `<button class="kit-btn" data-action="back" aria-label="Geri">${icon('chevron-left', 22)}</button>` })}
    <div class="sc-board">
      ${seatHtml(match.me)}
      <div class="sc-score"><b class="is-me">${s.score[match.me]}</b><span>:</span><b class="is-rival">${s.score[1 - match.me]}</b>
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
  ctx?.send({ piece: drag.body - match.me * 5, angle: normal(shot.angle), power: Math.round(shot.power * 1000) / 1000 });
}

function onClick(e) {
  unlock();
  if (!match) return;
  kitClick(e, { match, ctx, repaint: paintLayer });
}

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
    replay = goalBanner = settle = aim = null;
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
  useSounds('billiards');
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
  raf = requestAnimationFrame(draw);
  return () => {
    cancelAnimationFrame(raf);
    clearInterval(tickTimer);
    observer?.disconnect();
    rootEl?.remove();
    rootEl = canvas = g = ctx = match = matchId = bodies = null;
    replay = goalBanner = settle = aim = rivalAim = null;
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
  lobby: { human: 'Gerçek bir rakiple maç yap', bot: 'Botla hemen başla' },
};

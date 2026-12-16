// Parmak Futbolu ekranı (2 kişi, dik ekran). Kuralları ve fiziği SUNUCU uygular (backend app/games/soccer.py,
// soccer_physics.py): vuruşu sunucu hesaplar, cisimlerin kare kare yerini gönderir; burası yalnızca oynatır.
//
// Çizim: tek <canvas> (2D). Saha turkuaz çim şeritleri, beyaz çizgiler, ağlı kaleler; çevresinde uygulamanın
// lacivert çerçevesi ve ışıklı turkuaz şerit. Benim pullarım turkuaz, rakibinkiler altın.
// Herkes kendini ALTTA görür: 1. oyuncuya saha 180° çevrilerek çizilir (koordinatlar sunucuda değişmez).
// Vuruş: kendi pulunu parmakla tut, geriye çek (ne kadar çok çekersen o kadar sert), bırak.
import { esc, avatarImg, icon } from '../ui.js';
import { billiardSounds, playSound, playTick, playTurn, useSounds, unlock } from './sound.js';
import { BUBBLE_MS, LOW_SECONDS, bottomBar, clockHtml, cornerTop, kitClick, paintClocks, setHtml } from './table-kit.js';

const BALL = 10;
const GOAL_DEPTH = 70;          // kalenin çizgiden dışarı taşan derinliği (çizim)
// Sürükle-bırak (fiske): pula dokun, gitmesini istediğin yöne parmağını kaydır, bırak. Pul parmağın son
// anlardaki hızıyla kayar. Hız sunucudaki güç eğrisinin tersiyle güce çevrilir (bkz. soccer_physics.shot_speed).
const MIN_SPEED = 300;
const MAX_SPEED = 3400;
const POWER_CURVE = 1.5;
const FLICK_GAIN = 1.15;         // parmak hızı → pul hızı (biraz canlı hissettirsin)
const FLICK_WINDOW = 90;         // hız son kaç ms'deki harekete göre ölçülür
const FOLLOW = 0.7;              // sürüklerken pul parmağın peşinden en fazla yarıçapın bu katı kadar kayar
const GOAL_SHOW_MS = 1900;

let ctx = null;
let rootEl = null;
let canvas = null;
let g = null;                    // canvas 2D çizim bağlamı
let match = null;
let matchId = null;
let bodies = null;               // ekranda çizilen yerler (oynatma sırasında karelerden)
let field = { w: 1000, h: 1560, rp: 54, rb: 31, goal_w: 320 };
let view = { scale: 1, ox: 0, oy: 0, dpr: 1, cw: 0, ch: 0 };
let flip = false;
let seenShot = null;
let replay = null;               // { shot, start, nextEvent, then }
let goalBanner = null;           // { scorer, own, until }
let settle = null;               // { from, to, start } gol sonrası yerine dönüş
let aim = null;                  // benim sürüklemem { body, x0, y0, sx, sy, samples: [[t, x, y]] }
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
  const pad = 14;
  const scale = Math.min((cw - pad * 2) / (field.w + 60), (ch - pad * 2) / (field.h + GOAL_DEPTH * 2 + 40));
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
  const frame = 18 * s + 6;
  g.save();
  roundRect(x0 - frame, y0 - frame - gd * 0.2, w + frame * 2, h + frame * 2 + gd * 0.4, 18);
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
  let [x, y] = toScreen(bodies[i][0], bodies[i][1]);
  if (aim && aim.body === i) {
    // Sürüklenen pul parmağın peşinden biraz kayar (gerçek yeri vuruşta sunucudan gelir)
    const [ox, oy] = dragOffset();
    x += ox;
    y += oy;
  }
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

function drawAims() {
  if (aim) {
    // Parmağın izi: pulun arkasında kısa, solan bir çizgi (yön oku yok)
    const pts = aim.samples.slice(-12);
    g.save();
    g.lineCap = 'round';
    for (let k = 1; k < pts.length; k++) {
      g.strokeStyle = `rgba(111, 243, 238, ${(k / pts.length) * 0.5})`;
      g.lineWidth = 3 + (k / pts.length) * field.rp * view.scale * 0.5;
      g.beginPath(); g.moveTo(pts[k - 1][1], pts[k - 1][2]); g.lineTo(pts[k][1], pts[k][2]); g.stroke();
    }
    g.restore();
  }
  if (rivalAim && rivalAim.until > Date.now() && !busy() && match.state.turn !== match.me) {
    // Rakip bir pula dokunmuş: o pulun çevresinde altın halka
    const body = nearestRival(rivalAim.cue);
    if (body !== null) {
      const [x, y] = toScreen(bodies[body][0], bodies[body][1]);
      const r = field.rp * view.scale;
      g.save();
      g.strokeStyle = 'rgba(255, 210, 90, 0.85)'; g.lineWidth = 3;
      g.shadowColor = '#ffd25a'; g.shadowBlur = 14;
      g.beginPath(); g.arc(x, y, r + 6, 0, Math.PI * 2); g.stroke();
      g.restore();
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
  return myTurn() ? '<b>Sıra sende:</b> pulu gideceği yöne kaydır' : `<b>${esc(match.players[s.turn].display_name)}</b> nişan alıyor…`;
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

function dragOffset() {
  const dx = aim.sx - aim.x0;
  const dy = aim.sy - aim.y0;
  const d = Math.hypot(dx, dy);
  const max = field.rp * view.scale * FOLLOW;
  return d > max ? [(dx / d) * max, (dy / d) * max] : [dx, dy];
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
  aim = { body: best, x0: sx, y0: sy, sx, sy, samples: [[performance.now(), sx, sy]] };
  sendTouch();
}

function onMove(e) {
  if (!aim) return;
  const [sx, sy] = pointerPos(e);
  aim.sx = sx;
  aim.sy = sy;
  const now = performance.now();
  aim.samples.push([now, sx, sy]);
  if (aim.samples.length > 40) aim.samples.shift();
  if (now - lastAimSent > 120) sendTouch();
}

// Rakibin ekranında dokunduğum pul parlasın (yalnızca hangi pul; yön ve güç gitmez)
function sendTouch() {
  if (match.players[1 - match.me].is_bot) return;
  lastAimSent = performance.now();
  const [cx, cy] = bodies[aim.body];
  ctx?.sendAim?.({ angle: 0, power: 0, cue: [Math.max(0, cx), Math.max(0, cy)] });
}

const normal = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// Bırakınca: yön = parmağın gittiği yön; güç = parmağın son anlardaki hızı ya da (yavaş sürükleyip
// bıraktıysa) sürüklenen mesafe, hangisi büyükse.
function flick(drag) {
  const last = drag.samples[drag.samples.length - 1];
  const totalX = last[1] - drag.x0;
  const totalY = last[2] - drag.y0;
  const length = Math.hypot(totalX, totalY);
  const r = field.rp * view.scale;
  if (length < r * 0.35) return null;                // yerinde dokunup bıraktı: vazgeçti
  // Son FLICK_WINDOW ms içindeki hareket (parmağın hızı)
  let first = drag.samples[0];
  for (const sample of drag.samples) {
    if (last[0] - sample[0] <= FLICK_WINDOW) { first = sample; break; }
  }
  const fx = last[1] - first[1];
  const fy = last[2] - first[2];
  const fast = Math.hypot(fx, fy) >= 6 && performance.now() - last[0] < 120;
  let share = 0;
  if (fast) {
    const dt = Math.max(0.016, (last[0] - first[0]) / 1000);
    const speed = (Math.hypot(fx, fy) / dt / view.scale) * FLICK_GAIN;     // saha birimi / sn
    share = Math.min(1, Math.max(0, (speed - MIN_SPEED) / (MAX_SPEED - MIN_SPEED))) ** (1 / POWER_CURVE);
  }
  share = Math.max(share, Math.min(1, length / (r * 6)));
  // Yön: hızlı fiskede son hareketin yönü, yoksa baştan sona
  const [dx, dy] = fast ? [fx, fy] : [totalX, totalY];
  return { angle: fieldAngle(Math.atan2(dy, dx)), power: Math.max(0.05, share) };
}

function onUp() {
  if (!aim) return;
  const drag = aim;
  aim = null;
  const shot = flick(drag);
  if (!shot) return;                                  // sürüklemeden bıraktı: vazgeçti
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
      <div class="sc-status" data-sc="status"></div>
      <div class="sc-pitch"><canvas class="sc-canvas" aria-label="Futbol sahası"></canvas></div>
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
  hint: 'Sıra sende iken kendi pullarından birine dokun, gitmesini istediğin yöne parmağını kaydırıp bırak: ne kadar hızlı kaydırırsan o kadar sert gider. Topu rakip kaleye sok; 3 gol atan kazanır.',
  lobby: { human: 'Gerçek bir rakiple maç yap', bot: 'Botla hemen başla' },
};

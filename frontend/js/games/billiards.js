// 8 Top Bilardo ekranı (dik). Kuralları ve fiziği SUNUCU yapar (backend app/games/billiards.py); masa motoru
// (`billiards-board.js`) sunucunun gönderdiği vuruşu oynatır ve masadaki dokunuşları toplar.
//
// Burası masanın çevresi, iki parça:
//   1) `layerEl`: duruma göre yeniden yazılan HTML (oyuncular, kalan toplar, süre, durum yazısı, sohbet çubuğu)
//   2) `controlsEl`: bir kez kurulan tuşlar (sağda güç kutusu, altta cetvel, solda falso). Ayrı durur, çünkü
//      parmak basılıyken HTML yeniden yazılırsa sürükleme yarıda kalır.
import { esc, avatarImg, icon, toast } from '../ui.js';
import { BALL_COLORS, createBilliardsBoard } from './billiards-board.js';
import { playTick, playTurn, useSounds, unlock } from './sound.js';
import { BUBBLE_MS, kitClick, setHtml, cornerTop, bottomBar, settingsButton } from './table-kit.js';

const SOLIDS = [1, 2, 3, 4, 5, 6, 7];
const STRIPES = [9, 10, 11, 12, 13, 14, 15];
const GROUP_NAME = { solid: 'düz', stripe: 'çizgili' };
const FINE = 0.0011;              // cetvel: bir piksel kaydırma = bu kadar radyan (~0,06°)
const LOW_SECONDS = 8;

let ctx = null;
let tableEl = null;
let layerEl = null;
let controlsEl = null;
let board = null;
let boardLoading = null;
let match = null;
let clock = null;
let lastGroups = [null, null];    // ekranda ilan edilmiş gruplar (toplar durmadan yeni grup yazılmaz)
let lastTick = null;
let lastTimeout = null;
let notice = null;                // masanın ortasında kısa süre görünen yazı
let noticeTimer = null;
let turnKey = '';
let spin = [0, 0];
const bubbles = {};

const myTurnOf = (m) => m.status === 'playing' && m.to_move.includes(m.me);
const busy = () => Boolean(board?.busy());
const aiming = () => Boolean(match && myTurnOf(match) && board?.canAim());

// Küçük top (HTML): numara + renk; çizgililerde beyaz zemin üstünde renk bandı
function miniBall(n) {
  return `<i class="bi-mini ${n >= 9 ? 'is-stripe' : ''}" style="--c:${BALL_COLORS[n]}"><b>${n}</b></i>`;
}

// Oyuncunun masada KALAN topları üstte, soktukları kadar boş yuva altta. Grup bitince sıra 8'de.
function rack(seat) {
  const balls = board?.shown || match.state.balls;
  const group = lastGroups[seat];
  if (!group) return '<i class="bi-slot"></i>'.repeat(7);
  const left = (group === 'solid' ? SOLIDS : STRIPES).filter((n) => balls[n]);
  if (!left.length) return miniBall(8);
  return left.map(miniBall).join('') + '<i class="bi-slot"></i>'.repeat(7 - left.length);
}

function playerColumn(seat, side) {
  const p = match.players[seat];
  const isMe = seat === match.me;
  const turn = busy() && board.play ? board.play.item.shot.seat : match.state.turn;
  const active = match.status === 'playing' && turn === seat;
  const inVoice = !p.is_bot && (ctx?.voice?.state.joined || []).includes(p.id);
  const bubble = bubbles[seat]?.until > Date.now() ? bubbles[seat].text : '';
  const group = lastGroups[seat];
  const { L } = board;
  return `
    <div class="bi-side is-${side} ${active ? 'is-turn' : ''}" style="width:${L.col}px;top:${L.outer.y + 4}px" data-seat="${seat}">
      <button class="bi-avatar" data-player="${seat}" aria-label="${esc(p.display_name)} profili">
        ${avatarImg(p, 'avatar-sm')}
        <span class="bi-clock" data-clock="${seat}" hidden><b></b></span>
        ${inVoice ? '<em class="okx-mic">🎙</em>' : ''}
      </button>
      <b class="bi-name">${esc(isMe ? 'Sen' : p.is_bot ? 'Bot' : p.display_name)}</b>
      <span class="bi-group ${group ? `is-${group}` : ''}">${group ? (group === 'solid' ? 'Düz' : 'Çizgili') : 'Açık'}</span>
      <div class="bi-rack">${rack(seat)}</div>
      ${bubble ? `<span class="okx-bubble kit-bubble">${esc(bubble)}</span>` : ''}
    </div>`;
}

function statusLine() {
  const s = match.state;
  if (match.status !== 'playing' || busy()) return '';         // toplar dönerken yazı yok
  if (!myTurnOf(match)) return `<b>${esc(match.players[s.turn].display_name)}</b> nişan alıyor…`;
  if (s.kitchen) return '<b>Açılış sende!</b> Beyazı çizginin gerisinde kaydırabilirsin';
  if (s.ball_in_hand) return '<b>Top elinde:</b> beyazı istediğin yere sürükle';
  const group = lastGroups[match.me];
  if (!group) return '<b>Sıra sende!</b> Masa açık: 8 dışında her topa vurabilirsin';
  if (s.targets.length === 1 && s.targets[0] === 8) return '<b>Sıra sende!</b> Son top: 8 numara';
  return `<b>Sıra sende!</b> ${group === 'solid' ? 'Düz' : 'Çizgili'} toplara vur`;
}

function paint() {
  if (!layerEl || !match) return;
  if (!board) {
    setHtml(layerEl, '<p class="okx-loading">Masa hazırlanıyor…</p>');
    return;
  }
  const { L } = board;
  setHtml(layerEl, `
    ${cornerTop({ height: L.top, left: `<button class="kit-btn" data-action="back" aria-label="Geri">${icon('chevron-left', 22)}</button>`, right: settingsButton() })}
    <p class="bi-status" style="height:${L.top}px"><span>${statusLine()}</span></p>
    ${playerColumn(match.me, 'left')}
    ${playerColumn(1 - match.me, 'right')}
    ${notice ? `<div class="bi-notice is-${notice.kind}" style="top:${L.outer.y + L.outer.h * 0.4}px"><b>${esc(notice.title)}</b>${notice.text ? `<span>${esc(notice.text)}</span>` : ''}</div>` : ''}
    ${bottomBar(ctx, match, `height:${L.bar}px`)}`);
  paintClock();
  paintControls();
}

function announce(kind, title, text = '') {
  notice = { kind, title, text };
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { notice = null; paint(); }, 2300);
  paint();
}

// ── Süre ────────────────────────────────────────────────────────────────────
// Sırası olanın fotoğrafının üstünde sayı + azalan halka. Saniyede 10 kez yalnızca iki değer değişir
// (HTML yeniden yazılmaz), halka bu yüzden akarak azalır.
function paintClock() {
  if (!match || !layerEl) return;
  const show = match.status === 'playing' && match.deadline && !busy() && !board?.strike;
  const left = show ? clampSeconds((new Date(match.deadline) - Date.now()) / 1000) : 0;
  layerEl.querySelectorAll('[data-clock]').forEach((el) => {
    const on = Boolean(show) && Number(el.dataset.clock) === match.state.turn;
    if (el.hidden === on) el.hidden = !on;
    if (!on) return;
    el.style.setProperty('--left', (left / match.move_seconds).toFixed(4));
    el.classList.toggle('is-mid', left <= match.move_seconds / 2 && left > LOW_SECONDS);
    el.classList.toggle('is-low', left <= LOW_SECONDS);
    const text = String(Math.ceil(left));
    if (el.firstElementChild.textContent !== text) el.firstElementChild.textContent = text;
  });
  if (show && myTurnOf(match) && left > 0 && left <= LOW_SECONDS && Math.ceil(left) !== lastTick) {
    lastTick = Math.ceil(left);
    playTick();
  }
}

const clampSeconds = (v) => Math.max(0, Math.min(match.move_seconds, v));

// ── Tuşlar: güç, cetvel, falso ───────────────────────────────────────────────
function buildControls() {
  controlsEl = document.createElement('div');
  controlsEl.className = 'bi-controls';
  controlsEl.innerHTML = `
    <div class="bi-power" role="slider" aria-label="Güç: aşağı çek, bırakınca vurur" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
      <span class="bi-power-fill"></span><span class="bi-power-cue"></span></div>
    <div class="bi-ruler" aria-label="İnce nişan: sağa sola kaydır"></div>
    <button class="bi-spin" data-bi-spin aria-label="Beyaza vurulacak nokta"><i></i></button>
    <div class="bi-spin-panel" hidden><div class="bi-spin-ball"><i></i></div>
      <p>Beyaza nereden vuracaksın?<br>Üst: ileri gider · Alt: geri döner</p>
      <button class="bi-spin-reset" data-bi-center>Ortala</button></div>`;
  const power = controlsEl.querySelector('.bi-power');
  let pull = null;
  const setPower = (value) => {
    board?.setPower(value ** 1.1);                             // başta biraz yavaş artar: hafif vuruş kolay ayarlanır
    power.style.setProperty('--p', value.toFixed(3));
    power.setAttribute('aria-valuenow', Math.round(value * 100));
  };
  drag(power, {
    start: (e) => { pull = aiming() ? e.clientY : null; power.classList.toggle('is-held', pull !== null); },
    move: (e) => { if (pull !== null) setPower(Math.max(0, Math.min(1, (e.clientY - pull) / (power.clientHeight * 0.62)))); },
    end: (cancelled) => {
      power.classList.remove('is-held');
      const held = pull !== null;
      pull = null;
      if (held && !cancelled && board?.shoot()) paint();
      setPower(0);
    },
  });
  const ruler = controlsEl.querySelector('.bi-ruler');
  let last = null;
  let offset = 0;
  drag(ruler, {
    start: (e) => { last = aiming() ? e.clientX : null; },
    move: (e) => {
      if (last === null) return;
      const dx = e.clientX - last;
      last = e.clientX;
      offset += dx;
      ruler.style.setProperty('--x', `${offset}px`);
      board?.nudge(dx * FINE);
    },
    end: () => { last = null; },
  });
  const ball = controlsEl.querySelector('.bi-spin-ball');
  const pick = (e) => {
    const r = ball.getBoundingClientRect();
    let x = (e.clientX - r.left - r.width / 2) / (r.width * 0.36);
    let y = (e.clientY - r.top - r.height / 2) / (r.height * 0.36);
    const d = Math.hypot(x, y);
    if (d > 1) { x /= d; y /= d; }
    setSpin([x, -y]);
  };
  drag(ball, { start: pick, move: pick, end: () => {} });
  return controlsEl;
}

// Parmakla sürükleme: `setPointerCapture` sayesinde parmak kutunun dışına taşsa da bize gelmeye devam eder
function drag(el, { start, move, end }) {
  let id = null;
  el.addEventListener('pointerdown', (e) => {
    if (id !== null) return;
    e.preventDefault();
    id = e.pointerId;
    el.setPointerCapture(id);
    start(e);
  });
  el.addEventListener('pointermove', (e) => { if (e.pointerId === id) move(e); });
  const stop = (cancelled) => (e) => {
    if (e.pointerId !== id) return;
    id = null;
    end(cancelled);
  };
  el.addEventListener('pointerup', stop(false));
  el.addEventListener('pointercancel', stop(true));
}

function setSpin(next) {
  spin = next.map((v) => Number(v.toFixed(2)));
  board?.setSpin(spin);
  controlsEl.style.setProperty('--sx', spin[0]);
  controlsEl.style.setProperty('--sy', -spin[1]);
}

const spinPanel = () => controlsEl.querySelector('.bi-spin-panel');

function paintControls() {
  if (!controlsEl || !board) return;
  const { L } = board;
  const { outer } = L;
  const on = aiming();
  controlsEl.classList.toggle('is-off', !on);
  if (!on) spinPanel().hidden = true;
  const key = `${L.W}x${L.H}`;
  if (controlsEl.dataset.size === key) return;
  controlsEl.dataset.size = key;
  const place = (sel, style) => Object.assign(controlsEl.querySelector(sel).style, style);
  const bottom = outer.y + outer.h;
  const powerTop = Math.max(outer.y + 268, outer.y + outer.h * 0.56);     // oyuncu sütununun altında başlar
  const w = Math.min(34, L.col - 12);
  place('.bi-power', { left: `${L.W - (L.col + w) / 2}px`, width: `${w}px`, top: `${powerTop}px`, height: `${bottom + 24 - powerTop}px` });
  place('.bi-ruler', { left: `${L.ruler.x}px`, width: `${L.ruler.w}px`, top: `${L.ruler.y}px`, height: `${L.ruler.h}px` });
  place('.bi-spin', { left: `${L.col / 2 - 22}px`, top: `${bottom - 26}px` });
  place('.bi-spin-panel', { left: `${L.col + 4}px`, width: `${outer.w - 8}px`, bottom: `${L.H - bottom + 8}px` });
}

// ── Masadan gelenler ─────────────────────────────────────────────────────────
function onSettled(shot) {
  if (!match) return;
  const s = match.state;
  const before = lastGroups;
  lastGroups = [...s.groups];
  const mine = shot.seat === match.me;
  if (shot.foul) announce('foul', mine ? 'Faul yaptın' : 'Rakip faul yaptı', shot.foul);
  else if (!before[match.me] && lastGroups[match.me]) {
    announce('group', lastGroups[match.me] === 'solid' ? 'Düz toplar senin' : 'Çizgili toplar senin', 'Hepsini sok, sonra 8 numara');
  }
  checkTurn();
  paint();
  if (match.status === 'finished') ctx?.refresh?.();
}

function checkTurn() {
  if (!match || busy()) return;
  const key = `${match.match_id}:${match.state.turn_no}`;
  if (key === turnKey) return;
  turnKey = key;
  lastTick = null;
  if (myTurnOf(match)) playTurn();
}

function ensureBoard() {
  if (board || boardLoading) return;
  boardLoading = createBilliardsBoard({
    onShoot: (move) => ctx?.send(move),
    onAim: (aim) => { if (match && !match.players[1 - match.me].is_bot) ctx?.sendAim?.(aim); },
    onBlocked: (text) => toast(text),
    onTurn: () => { if (controlsEl) setSpin([0, 0]); },
    onPot: () => paint(),
    onSettled,
    onStart: () => paint(),
    onLayout: () => paint(),
    onTouch: () => { unlock(); spinPanel().hidden = true; },
  }).then((created) => {
    if (!tableEl) {
      created.destroy();
      return;
    }
    board = created;
    board.mount(tableEl);
    tableEl.append(buildControls());
    sync();
  }).catch((error) => {
    console.error(error);
    boardLoading = null;
    toast('Masa yüklenemedi. İnternet bağlantını kontrol edip tekrar dene.', 'error');
  });
}

// Sunucudan gelen son durumu masaya ver
function sync() {
  if (!board || !match) return;
  const fresh = board.matchId !== match.match_id;
  board.update(match, { myTurn: myTurnOf(match) });
  const { timeout } = match.state;
  if (fresh) {
    lastGroups = [...match.state.groups];
    lastTimeout = timeout?.no ?? null;
    turnKey = '';
  } else if (timeout && timeout.no !== lastTimeout) {
    lastTimeout = timeout.no;
    if (match.status === 'playing') {
      announce('foul', timeout.seat === match.me ? 'Faul: süren doldu' : 'Rakibin süresi doldu',
        timeout.seat === match.me ? 'Rakip beyazı istediği yere koyar' : 'Beyazı istediğin yere koy');
    }
  }
  checkTurn();
  paint();
}

function onClick(e) {
  unlock();
  if (!match) return;
  if (e.target.closest('[data-bi-spin]')) {
    if (aiming()) spinPanel().hidden = !spinPanel().hidden;
    return;
  }
  if (e.target.closest('[data-bi-center]')) {
    setSpin([0, 0]);
    spinPanel().hidden = true;
    return;
  }
  kitClick(e, { match, ctx, repaint: paint });
}

// ── play.js arayüzü ─────────────────────────────────────────────────────────
function render() {
  return '<div class="bi-host" id="bi-host"></div>';
}

function afterRender(container, m) {
  match = m;
  const host = container.querySelector('#bi-host');
  if (!host || !tableEl) return;
  if (tableEl.parentElement !== host) host.append(tableEl);
  ensureBoard();
  board?.mount(tableEl);
  sync();
  paint();
}

function attach(root, options) {
  ctx = options;
  useSounds('billiards');
  tableEl = document.createElement('div');
  tableEl.className = 'bi-table';
  layerEl = document.createElement('div');
  layerEl.className = 'okx-layer lu-layer bi-layer';
  tableEl.append(layerEl);
  tableEl.addEventListener('click', onClick);
  tableEl.addEventListener('pointerdown', unlock, { passive: true });
  clock = setInterval(paintClock, 100);
  return () => {
    clearInterval(clock);
    clearTimeout(noticeTimer);
    board?.destroy();
    tableEl?.remove();
    board = boardLoading = ctx = tableEl = layerEl = controlsEl = match = notice = null;
    lastGroups = [null, null];
    turnKey = '';
  };
}

function onError() {
  board?.revert();
}

function onAim(aim) {
  if (match && aim.match_id === match.match_id) board?.showAim(aim);
}

function onChat(seat, text) {
  bubbles[seat] = { text, until: Date.now() + BUBBLE_MS };
  paint();
  setTimeout(() => { if (match) paint(); }, BUBBLE_MS + 100);
}

// Maç son vuruşla bitti: önce toplar dursun, 8'in girişi görünsün, sonra sonuç paneli açılsın
function resultReady(m) {
  if (!board || board.matchId !== m.match_id || !m.state.result || !m.state.shot) return true;
  return board.seenShot >= m.state.shot.no && !busy();
}

function resultExtra(m) {
  const r = m.state.result;
  if (!r) return '';
  return `
    <p class="ok-result-how">${esc(r.why)}</p>
    <ol class="ok-scores">${[m.me, 1 - m.me].map((seat) => `
      <li class="${seat === m.me ? 'is-me' : ''}"><em>${seat === r.winner ? '🏆' : ''}</em>${avatarImg(m.players[seat], 'avatar-sm')}
        <span>${esc(seat === m.me ? 'Sen' : m.players[seat].display_name)}
          <small>${m.state.groups[seat] ? `${GROUP_NAME[m.state.groups[seat]]} toplar` : 'grup yok'}</small></span>
        <b>${(m.state.groups[seat] === 'solid' ? SOLIDS : m.state.groups[seat] === 'stripe' ? STRIPES : []).filter((n) => !m.state.balls[n]).length}/7</b></li>`).join('')}</ol>`;
}

export const billiardsView = {
  render, afterRender, attach, onError, onAim, onChat, onVoice: () => paint(), statusText: () => '', resultExtra, resultReady,
  ownPlayers: true, fullscreen: true, icon: '🎱',
  hint: '8 top bilardo. Açılıştan sonra ilk soktuğun top grubunu (düz ya da çizgili) belirler. Grubunu bitirip 8\'i sokan kazanır; 8 erken girerse kaybedersin.',
  lobby: { human: 'Gerçek bir rakiple oyna', bot: 'Botla hemen başla' },
};

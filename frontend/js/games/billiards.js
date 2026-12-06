// 8 Top Bilardo ekranı (hep yatay). Kuralları ve fiziği SUNUCU yapar (backend app/games/billiards.py);
// masa motoru (`billiards-board.js`) sunucunun gönderdiği vuruş karelerini oynatır, nişan/güç/beyaz
// yerleştirme dokunuşlarını toplar. Burası HTML katı: üst şerit, iki oyuncu + grup topları, falso topu
// (beyazın neresine vurulacağı), kısa durum yazısı, sonuç.
import { esc, avatarImg, toast } from '../ui.js';
import { BALL_COLORS, createBilliardsBoard } from './billiards-board.js';
import { useSounds, unlock } from './sound.js';
import { BUBBLE_MS, kitClick, seatCard, setHtml, cornerTop, seatActions, settingsButton } from './table-kit.js';

const SOLIDS = [1, 2, 3, 4, 5, 6, 7];
const STRIPES = [9, 10, 11, 12, 13, 14, 15];
const GROUP_NAME = { solid: 'düz', stripe: 'çizgili' };

let ctx = null;
let tableEl = null;
let layerEl = null;
let board = null;
let boardLoading = null;
let match = null;
let rotated = false;
let spin = [0, 0];
let spinOpen = false;
let lastGroups = null;
const bubbles = {};

const myTurnOf = (m) => m.status === 'playing' && m.to_move.includes(m.me);

// Küçük top (HTML): numara + renk; çizgililerde beyaz zemin üstünde renk bandı
function miniBall(n, gone = false) {
  const color = BALL_COLORS[n];
  const stripe = n >= 9;
  return `<i class="bi-mini ${stripe ? 'is-stripe' : ''} ${gone ? 'is-gone' : ''}" style="--c:${color}"><b>${n}</b></i>`;
}

function groupBalls(m, seat) {
  const s = m.state;
  const group = s.groups[seat];
  if (!group) return '<span class="bi-group is-open">Masa açık</span>';
  const list = group === 'solid' ? SOLIDS : STRIPES;
  const left = list.filter((n) => s.balls[n]).length;
  return `<span class="bi-group">${list.map((n) => miniBall(n, !s.balls[n])).join('')}${left ? '' : miniBall(8)}</span>`;
}

function spinButton() {
  const [x, y] = spin;
  return `<button class="bi-spin" data-bi-spin aria-label="Falso"><i style="left:${50 + x * 36}%;top:${50 - y * 36}%"></i></button>`;
}

function spinPanel() {
  const [x, y] = spin;
  return `
    <div class="bi-spin-panel" data-bi-spin-panel>
      <div class="bi-spin-card">
        <h3>Falso</h3>
        <p>Beyazın neresine vurulacağını seç</p>
        <div class="bi-spin-ball" data-bi-spin-ball><i style="left:${50 + x * 36}%;top:${50 - y * 36}%"></i></div>
        <small>Üst: takip · Alt: geri çekme · Yan: bantta açı</small>
        <div class="bi-spin-actions">
          <button class="btn btn-soft btn-sm" data-bi-spin-reset>Ortala</button>
          <button class="btn btn-primary btn-sm" data-bi-spin-close>Tamam</button>
        </div>
      </div>
    </div>`;
}

function statusLine(m) {
  const s = m.state;
  if (m.status !== 'playing' || board?.busy()) return '';      // toplar dönerken yazı yok (bitince yeniden çizilir)
  if (!myTurnOf(m)) return `${esc(m.players[s.turn].display_name)} vuruyor…`;
  if (s.ball_in_hand) return s.kitchen ? '<b>Açılış:</b> beyazı çizginin gerisine koy, nişan al, soldaki çubuğu çekip bırak'
    : '<b>Top elde:</b> beyazı sürükleyip istediğin yere koy';
  if (s.phase === 'break') return '<b>Açılış:</b> soldaki çubuğu aşağı çekip bırak';
  return '<b>Sıra sende:</b> masaya dokunup nişan al, soldaki çubuğu çekip bırak';
}

function paint() {
  if (!layerEl || !match) return;
  const s = match.state;
  const me = match.me;
  const rival = 1 - me;
  const L = board?.L;
  const top = L ? L.top : 56;
  setHtml(layerEl, `
    ${cornerTop({ height: top, left: spinButton(), right: `${seatActions(ctx, match, 'position:static')}${settingsButton()}` })}
    <div class="bi-players" style="height:${top}px">
      ${seatCard({ match, ctx, seat: me, bubbles, cls: 'bi-seat', active: s.turn === me && match.status === 'playing', tags: groupBalls(match, me) })}
      <span class="bi-vs">VS</span>
      ${seatCard({ match, ctx, seat: rival, bubbles, cls: 'bi-seat is-rival', active: s.turn === rival && match.status === 'playing', tags: groupBalls(match, rival) })}
    </div>
    ${statusLine(match) ? `<p class="bi-status">${statusLine(match)}</p>` : ''}
    ${spinOpen ? spinPanel() : ''}`);
}

function onSettled(shot) {
  if (!match) return;
  const s = match.state;
  const who = shot.seat === match.me ? 'Sen' : match.players[shot.seat].display_name;
  if (shot.foul) toast(`Faul (${who}): ${shot.foul}`, 'error');
  const groups = s.groups.join(',');
  if (lastGroups !== null && lastGroups !== groups && s.groups[match.me]) {
    toast(`Senin topların: ${GROUP_NAME[s.groups[match.me]]}`);
  }
  lastGroups = groups;
  paint();
}

function ensureBoard() {
  if (board || boardLoading) return;
  boardLoading = createBilliardsBoard({
    onShoot: (move) => ctx?.send(move),
    onBlocked: (text) => toast(text),
    onSettled,
    onStart: () => paint(),
    onLayout: () => paint(),
    onTouch: unlock,
  }).then((created) => {
    if (!tableEl) {
      created.destroy();
      return;
    }
    board = created;
    board.setRotated(rotated);
    board.mount(tableEl);
    if (match) {
      lastGroups = match.state.groups.join(',');
      board.update(match, { myTurn: myTurnOf(match) });
    }
    paint();
  }).catch(() => {
    boardLoading = null;
    toast('Masa yüklenemedi. İnternet bağlantını kontrol edip tekrar dene.', 'error');
  });
}

// Ekran CSS ile çevrildiyse dokunulan yerin öğe içindeki konumu (0..1)
function localPoint(el, event) {
  const rect = el.getBoundingClientRect();
  if (!rotated) return [(event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height];
  return [(event.clientY - rect.top) / rect.height, (rect.right - event.clientX) / rect.width];
}

function onClick(e) {
  unlock();
  if (!match) return;
  if (kitClick(e, { match, ctx, repaint: paint })) return;
  if (e.target.closest('[data-bi-spin]')) {
    spinOpen = true;
    paint();
    return;
  }
  const ball = e.target.closest('[data-bi-spin-ball]');
  if (ball) {
    const [u, v] = localPoint(ball, e);
    let x = (u - 0.5) / 0.36;
    let y = -(v - 0.5) / 0.36;
    const m = Math.hypot(x, y);
    if (m > 1) { x /= m; y /= m; }
    spin = [Number(x.toFixed(2)), Number(y.toFixed(2))];
    board?.setSpin(spin);
    paint();
    return;
  }
  if (e.target.closest('[data-bi-spin-reset]')) {
    spin = [0, 0];
    board?.setSpin(spin);
    paint();
    return;
  }
  if (e.target.closest('[data-bi-spin-close]') || e.target.matches('[data-bi-spin-panel]')) {
    spinOpen = false;
    paint();
  }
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
  if (board) {
    board.mount(tableEl);
    board.update(m, { myTurn: myTurnOf(m) });
  }
  paint();
}

function attach(root, options) {
  ctx = options;
  useSounds('billiards');
  tableEl = document.createElement('div');
  tableEl.className = 'bi-table okx';
  layerEl = document.createElement('div');
  layerEl.className = 'okx-layer bi-layer';
  tableEl.append(layerEl);
  tableEl.addEventListener('click', onClick);
  tableEl.addEventListener('pointerdown', unlock, { passive: true });
  return () => {
    board?.destroy();
    board = null;
    boardLoading = null;
    ctx = null;
    tableEl?.remove();
    tableEl = null;
    layerEl = null;
    match = null;
    spin = [0, 0];
    spinOpen = false;
    lastGroups = null;
  };
}

function setLandscape(mode) {
  rotated = mode === 'rotated';
  board?.setRotated(rotated);
  if (tableEl) tableEl.classList.toggle('is-rotated', rotated);
}

function onError() {
  board?.revert();
}

function onChat(seat, text) {
  bubbles[seat] = { text, until: Date.now() + BUBBLE_MS };
  paint();
  setTimeout(() => { if (match) paint(); }, BUBBLE_MS + 100);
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
  render, afterRender, attach, setLandscape, onError, onChat, onVoice: () => paint(), statusText: () => '', resultExtra,
  landscape: true, forceLandscape: true, ownPlayers: true, icon: '🎱',
  hint: '8 top bilardo. Açılıştan sonra ilk soktuğun top grubunu (düz ya da çizgili) belirler. Grubunu bitirip 8\'i sokan kazanır; 8 erken girerse kaybedersin.',
  lobby: { human: 'Gerçek bir rakiple oyna', bot: 'Botla hemen başla' },
};

// 8 Top Bilardo ekranı (hep yatay). Kuralları ve fiziği SUNUCU yapar (backend app/games/billiards.py);
// masa motoru (`billiards-board.js`) sunucunun gönderdiği vuruş karelerini oynatır, nişan/çekip vurma/beyaz
// yerleştirme dokunuşlarını toplar. Burası HTML katı: üst şerit (solda kısa durum yazısı, ortada iki oyuncu +
// grup topları, sağda sohbet/mikrofon/ayarlar), sonuç.
// 2026-12-06: falso (spin) seçimi ve soldaki güç çubuğu kaldırıldı (kullanıcı: "falso ne alaka", "sürükleyerek
// vuramaz mıyız"); vuruş artık istekayı geri çekip bırakarak yapılır. Sunucu falsoyu hâlâ kabul eder (0 gider).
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

function statusLine(m) {
  const s = m.state;
  if (m.status !== 'playing' || board?.busy()) return '';      // toplar dönerken yazı yok (bitince yeniden çizilir)
  if (!myTurnOf(m)) return `${esc(m.players[s.turn].display_name)} vuruyor…`;
  if (s.ball_in_hand) return s.kitchen ? '<b>Açılış:</b> beyazı sürükleyip yerleştir, istekayı tutup geri çek, bırak'
    : '<b>Top elde:</b> beyazı sürükleyip istediğin yere koy';
  if (s.phase === 'break') return '<b>Açılış:</b> istekayı geri çekip bırak';
  return '<b>Sıra sende:</b> masada sürükleyip nişan al, istekayı geri çekip bırak';
}

function paint() {
  if (!layerEl || !match) return;
  const s = match.state;
  const me = match.me;
  const rival = 1 - me;
  const L = board?.L;
  const top = L ? L.top : 56;
  setHtml(layerEl, `
    ${cornerTop({ height: top, left: statusLine(match) ? `<p class="bi-status">${statusLine(match)}</p>` : '', right: `${seatActions(ctx, match, 'position:static')}${settingsButton()}` })}
    <div class="bi-players" style="height:${top}px">
      ${seatCard({ match, ctx, seat: me, bubbles, cls: 'bi-seat', active: s.turn === me && match.status === 'playing', tags: groupBalls(match, me) })}
      <span class="bi-vs">VS</span>
      ${seatCard({ match, ctx, seat: rival, bubbles, cls: 'bi-seat is-rival', active: s.turn === rival && match.status === 'playing', tags: groupBalls(match, rival) })}
    </div>
`);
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

function onClick(e) {
  unlock();
  if (!match) return;
  if (kitClick(e, { match, ctx, repaint: paint })) return;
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

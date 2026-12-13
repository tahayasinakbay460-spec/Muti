// Ludo ekranı (2 ya da 4 kişi, dik ekran). Kuralları SUNUCU uygular (backend app/games/ludo.py): zarı sunucu
// atar, hangi taşın oynanabileceğini sunucu söyler. Burası tahtayı çizer ve "zar at" / "şu taşı oynat" der.
//
// İKİ KAT (okey ve tavla ile aynı yöntem):
//   1) Tahta motoru (ludo-board.js, PixiJS): zemin, tahta, piyonlar, zar; zıplama ve zar animasyonları.
//   2) Üstündeki HTML katı (bu dosya): üst şerit, köşelerdeki oyuncu kartları (süre halkası), durum yazısı.
import { esc, avatarImg, icon, toast } from '../ui.js';
import { playTick, playTurn, useSounds, unlock } from './sound.js';
import { createLudoBoard, ludoLayout } from './ludo-board.js';
import { COLOR_CSS, COLOR_NAMES, FINISH, cornerOf } from './ludo-rules.js';
import { BUBBLE_MS, kitClick, seatCard, setHtml, cornerTop, bottomBar } from './table-kit.js';

const DUO_KEY = 'muti_ludo_duo';

let ctx = null;
let tableEl = null;
let layerEl = null;
let board = null;
let boardLoading = null;
let L = null;
let match = null;
let wasMyTurn = false;
let tickTimer = null;
let seenTimeout = null;          // süre dolma uyarısı bir kez çıksın
let sentFor = null;              // aynı tur için iki kez göndermeyelim
const bubbles = {};

const lobbyOptions = [
  {
    name: 'duo', label: 'Masa', choices: ['4 kişilik', '2 kişilik'], server: true,
    get: () => { try { return localStorage.getItem(DUO_KEY) === 'on'; } catch { return false; } },
    set: (value) => { try { localStorage.setItem(DUO_KEY, value ? 'on' : 'off'); } catch { /* yok say */ } },
  },
];

const myTurn = () => match && match.status === 'playing' && match.state.turn === match.me;
const canRoll = () => myTurn() && match.state.phase === 'roll' && sentFor !== `r${match.state.turn_no}`;

function homeCount(seat) {
  return (match.state.pieces[seat] || []).filter((s) => s === FINISH).length;
}

// ── Çizim ───────────────────────────────────────────────────────────────────
function paint() {
  if (!tableEl || !match) return;
  if (board) {
    board.update({ state: match.state, me: match.me, legal: myTurn() ? match.state.legal : [] });
  }
  paintLayer();
  if (myTurn() && !wasMyTurn && match.status === 'playing') playTurn();
  wasMyTurn = myTurn();
  const last = match.state.last;
  const late = last?.timeout ? match.state.turn_no : null;
  if (late !== null && late !== seenTimeout && last.seat === match.me) toast('Süren doldu, sıra geçti');
  seenTimeout = late;
}

function paintLayer() {
  if (!layerEl || !L || !match) return;
  const s = match.state;
  const myColor = s.colors[match.me];
  const cards = s.pieces.map((_, seat) => {
    const color = s.colors[seat];
    const corner = cornerOf(color, myColor);
    const c = L.corners[corner];
    const pos = c.side === 'left' ? `left:${c.x}px` : `right:${L.W - c.x}px`;
    const style = `${pos};top:${c.y - L.cardH / 2}px;height:${L.cardH}px;width:${L.cardW}px`;
    const home = homeCount(seat);
    return seatCard({
      match, ctx, seat, bubbles, style, cls: `lu-seat is-${c.side} is-${c.vertical}`,
      active: match.status === 'playing' && s.turn === seat, accent: COLOR_CSS[color],
      // Eve giren taş sayısı: dört küçük nokta, dolanlar oyuncunun renginde
      tags: `<em class="lu-home" aria-label="${home}/4 taş evde">${[0, 1, 2, 3].map((i) => `<i class="${i < home ? 'is-in' : ''}"></i>`).join('')}</em>`,
    });
  }).join('');
  setHtml(layerEl, `
    ${cornerTop({ height: L.top, left: `<button class="kit-btn" data-action="back" aria-label="Geri">${icon('chevron-left', 22)}</button>` })}
    ${cards}
    ${bottomBar(ctx, match, `height:${L.bar}px`)}
    <p class="lu-status" style="top:${L.statusY}px">${statusText(match)}</p>
    ${board ? '' : '<p class="okx-loading">Tahta hazırlanıyor…</p>'}`);
}

function statusText(m) {
  if (m.status !== 'playing' || !board) return '';      // tahta yüklenmeden "zara dokun" deme: dokunuş boşa gider
  const s = m.state;
  const color = `<i class="lu-dot" style="background:${COLOR_CSS[s.colors[m.me]]}"></i>`;
  // Zar dönerken sonucu yazmayalım: sayıyı zar göstersin (animasyon bitince onSettled yeniden yazar)
  const rolling = Boolean(board?.busy);
  if (s.turn !== m.me) {
    const p = m.players[s.turn];
    return `<b>${esc(p.display_name)}</b> ${s.phase === 'roll' || rolling ? 'zar atıyor…' : 'taşını seçiyor…'}`;
  }
  if (rolling) return '&nbsp;';
  if (s.phase === 'roll') return `${color}<b>Sıra sende!</b> Zara dokun ${s.sixes ? `(${s.sixes}. altı)` : ''}`;
  return `${color}<b>${s.dice}</b> geldi. ${s.legal.length > 1 ? 'Parlayan taşlardan birini seç.' : 'Parlayan taşına dokun, yürüsün.'}`;
}

// ── Hamleler ────────────────────────────────────────────────────────────────
const boardCallbacks = {
  onLayout(layout) {
    L = layout;
    if (match) paintLayer();
  },
  canRoll: () => canRoll(),
  onRoll() {
    unlock();
    if (!canRoll()) {
      if (match?.status === 'playing' && !myTurn()) toast('Sıra sende değil');
      return;
    }
    sentFor = `r${match.state.turn_no}`;
    ctx?.send('roll');
  },
  onPiece(piece) {
    unlock();
    if (!myTurn() || match.state.phase !== 'move') return;
    const key = `m${match.state.turn_no}`;
    if (sentFor === key) return;
    sentFor = key;
    ctx?.send({ piece });
  },
  onSettled: () => paintLayer(),
};

function onClick(e) {
  unlock();
  if (!match) return;
  kitClick(e, { match, ctx, repaint: paintLayer });
}

// ── play.js arayüzü ─────────────────────────────────────────────────────────
function render() {
  return '<div class="lu-host" id="lu-host"></div>';
}

function afterRender(container, m) {
  match = m;
  const host = container.querySelector('#lu-host');
  if (!host || !tableEl) return;
  if (tableEl.parentElement !== host) host.append(tableEl);
  ensureBoard();
  board?.mount(tableEl);
  if (!L) L = ludoLayout(tableEl.clientWidth || 360, tableEl.clientHeight || 640);
  paint();
}

function ensureBoard() {
  if (board || boardLoading) return;
  boardLoading = createLudoBoard(boardCallbacks).then((created) => {
    if (!tableEl) {
      created.destroy();
      return;
    }
    board = created;
    board.mount(tableEl);
    if (match) paint();
  }).catch(() => {
    boardLoading = null;
    toast('Tahta yüklenemedi. İnternet bağlantını kontrol edip tekrar dene.', 'error');
  });
}

function attach(root, options) {
  ctx = options;
  useSounds('ludo');
  tableEl = document.createElement('div');
  tableEl.className = 'lu-table';
  layerEl = document.createElement('div');
  layerEl.className = 'okx-layer lu-layer';
  tableEl.append(layerEl);
  tableEl.addEventListener('click', onClick);
  tableEl.addEventListener('pointerdown', unlock, { passive: true });
  tickTimer = setInterval(() => {
    if (!myTurn() || !match.deadline) return;
    const left = (new Date(match.deadline) - Date.now()) / 1000;
    if (left > 0 && left < 5) playTick();
  }, 1000);
  return () => {
    clearInterval(tickTimer);
    board?.destroy();
    board = null;
    boardLoading = null;
    ctx = null;
    tableEl?.remove();
    tableEl = null;
    layerEl = null;
    match = null;
    L = null;
    wasMyTurn = false;
    sentFor = null;
  };
}

function onError() {
  sentFor = null;
  if (match) paint();
}

function onChat(seat, text) {
  bubbles[seat] = { text, until: Date.now() + BUBBLE_MS };
  paintLayer();
  setTimeout(() => { if (match) paintLayer(); }, BUBBLE_MS + 100);
}

function resultExtra(m) {
  const s = m.state;
  const order = s.pieces.map((_, seat) => seat)
    .sort((a, b) => (b === m.winner) - (a === m.winner) || homeCount2(s, b) - homeCount2(s, a));
  return `
    <ol class="ok-scores">${order.map((seat, i) => `
      <li class="${seat === m.me ? 'is-me' : ''}"><em>${i + 1}</em>${avatarImg(m.players[seat], 'avatar-sm')}
        <span>${esc(seat === m.me ? 'Sen' : m.players[seat].display_name)}
          <small><i class="lu-dot" style="background:${COLOR_CSS[s.colors[seat]]}"></i>${COLOR_NAMES[s.colors[seat]]}</small></span>
        <b>🏠 ${homeCount2(s, seat)}/4</b></li>`).join('')}</ol>`;
}

const homeCount2 = (s, seat) => (s.pieces[seat] || []).filter((x) => x === FINISH).length;

export const ludoView = {
  render, afterRender, attach, onError, onChat, onVoice: () => paintLayer(), statusText: () => '', resultExtra,
  ownPlayers: true, fullscreen: true, icon: '🎲',
  seats: (options) => (options.duo ? 2 : 4),
  hint: 'Zarı at, 6 ile taşını çıkar, dört taşını ilk eve sokan kazanır. Rakibin taşının üstüne gelirsen onu evine yollarsın; yıldızlı kareler güvenli.',
  lobby: { human: 'Gerçek oyuncularla masa kur', bot: 'Botlarla hemen başla' },
  lobbyOptions,
};

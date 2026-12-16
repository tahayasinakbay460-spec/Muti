// Dört Bağla ekranı (2 kişi, dik ekran). Kuralları SUNUCU uygular (backend app/games/connect4.py): taşın
// düşeceği satır, dörtlü, beraberlik. Burası masayı çizer ve dokunulan sütunu sunucuya gönderir.
//
// Çizim düz HTML/CSS + SVG (oyun motoru gerekmez):
//   - Pullar tahtanın ARKASINDA durur, deliklerden görünür; ön levha delikli bir SVG'dir. Böylece pul
//     düşerken gerçekteki gibi levhanın arkasından kayar.
//   - Renkler kişiye göre: benim pullarım hep turkuaz, rakibinki hep altın (kim önce başlarsa başlasın).
//   - Sütuna dokununca pul sunucuyu beklemeden düşmeye başlar; sunucu reddederse geri alınır.
import { esc, avatarImg, icon, toast } from '../ui.js';
import { playSound, playTick, playTurn, useSounds, unlock } from './sound.js';
import { BUBBLE_MS, LOW_SECONDS, bottomBar, clockHtml, cornerTop, kitClick, paintClocks, setHtml } from './table-kit.js';

const ROWS = 6;
const COLS = 7;
const RESULT_DELAY_MS = 1700;      // kazanan dörtlü parlasın, sonuç paneli sonra gelsin

let ctx = null;
let rootEl = null;
let match = null;
let matchId = null;
let discs = new Map();             // "satır:sütun" → pul elemanı
let pending = null;                // { key, col } sunucu cevabı gelmeden düşürülen pul
let hoverCol = null;
let wasMyTurn = false;
let lastTick = 0;
let tickTimer = null;
let resultAt = 0;                  // sonuç panelinin gösterilebileceği an
let lineFor = null;
let observer = null;
const bubbles = {};

const myTurn = () => match && match.status === 'playing' && match.state.turn === match.me;
const tone = (piece) => (piece === match.me + 1 ? 'is-me' : 'is-rival');
const dropRow = (board, col) => {
  for (let r = ROWS - 1; r >= 0; r--) if (board[r][col] === 0) return r;
  return -1;
};

// ── İskelet ─────────────────────────────────────────────────────────────────
// Katlar bir kez kurulur; sonra yalnızca değişen bölmeler yazılır (tuşa basılıyken tuş silinmesin)
function build() {
  rootEl.innerHTML = `
    <div class="okx-layer lu-layer c4-layer">
      <div class="c4-top" data-c4="top"></div>
      <div class="c4-stage" data-c4="stage">
        <div class="c4-plate-row" data-c4="rival"></div>
        <div class="c4-frame">
          <div class="c4-ghosts" data-c4="ghosts">${Array.from({ length: COLS }, (_, c) => `<i data-ghost="${c}"></i>`).join('')}</div>
          <div class="c4-well">
            <div class="c4-discs" data-c4="discs"></div>
            ${plateSvg()}
            <svg class="c4-line" viewBox="0 0 ${COLS * 100} ${ROWS * 100}" preserveAspectRatio="none" data-c4="line"></svg>
            <div class="c4-cols" data-c4="cols">${Array.from({ length: COLS }, (_, c) => `<button data-col="${c}" aria-label="${c + 1}. sütuna at"></button>`).join('')}</div>
          </div>
          <span class="c4-feet"></span>
        </div>
        <div class="c4-plate-row is-me" data-c4="me"></div>
      </div>
      <div class="c4-bar" data-c4="bar"></div>
    </div>`;
}

// Delikli ön levha. Maske: beyaz = levha, siyah daire = delik. Deliklerin kenarında ince bir iç gölge halkası.
function plateSvg() {
  const holes = [];
  const rims = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const x = c * 100 + 50;
      const y = r * 100 + 50;
      holes.push(`<circle cx="${x}" cy="${y}" r="39"/>`);
      rims.push(`<circle cx="${x}" cy="${y}" r="40.5"/>`);
    }
  }
  return `
    <svg class="c4-plate" viewBox="0 0 ${COLS * 100} ${ROWS * 100}" aria-hidden="true">
      <defs>
        <linearGradient id="c4-face" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#1b5f7c"/><stop offset="0.5" stop-color="#0f3d55"/><stop offset="1" stop-color="#082636"/>
        </linearGradient>
        <mask id="c4-holes"><rect width="100%" height="100%" fill="#fff"/><g fill="#000">${holes.join('')}</g></mask>
      </defs>
      <rect width="100%" height="100%" fill="url(#c4-face)" mask="url(#c4-holes)"/>
      <g class="c4-rims" fill="none">${rims.join('')}</g>
    </svg>`;
}

const part = (name) => rootEl?.querySelector(`[data-c4="${name}"]`);

// Tahtanın boyu: sahneye sığan en büyük hücre (7 sütun × 6 satır + üstteki gölge pul satırı).
// Sahnede tahtanın üstünde ve altında oyuncu plakaları var (her biri ~62 px + aralık); hepsi ortada toplanır.
function fit() {
  const stage = part('stage');
  if (!stage) return;
  const W = stage.clientWidth;
  const H = stage.clientHeight;
  const cell = Math.floor(Math.min((W - 40) / COLS, (H - 2 * 78 - 24) / (ROWS + 1.45), 62));
  stage.style.setProperty('--cell', `${Math.max(28, cell)}px`);
}

// ── Çizim ───────────────────────────────────────────────────────────────────
function paint() {
  if (!rootEl || !match) return;
  if (matchId !== match.match_id) {
    matchId = match.match_id;
    build();
    discs = new Map();
    pending = null;
    resultAt = 0;
    lineFor = null;
    fit();
    syncDiscs(false);                  // maça (yeniden) girerken pullar yerinde durur, düşmez
  } else {
    syncDiscs(true);
  }
  paintLayer();
  paintLine();
  if (match.status === 'playing' && myTurn() && !wasMyTurn) playTurn();
  wasMyTurn = myTurn();
  if (match.status === 'finished' && !resultAt) {
    resultAt = Date.now() + (match.state.line ? RESULT_DELAY_MS : 600);
    if (match.state.line) setTimeout(() => playSound('connect4:win', { volume: 0.8 }), 450);
    setTimeout(() => ctx?.refresh(), resultAt - Date.now() + 30);
  }
}

// Sunucunun tahtası ile ekrandaki pulları eşitler: yeni pul eklenir (son atılan düşerek), fazlası kalkar
function syncDiscs(animate) {
  const { board, last } = match.state;
  const layer = part('discs');
  const lastKey = last ? `${last[0]}:${last[1]}` : null;
  const seen = new Set();
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const piece = board[r][c];
      if (!piece) continue;
      const key = `${r}:${c}`;
      seen.add(key);
      if (pending?.key === key) pending = null;           // sunucu bizim pulu onayladı
      const el = discs.get(key);
      if (el) {
        el.className = `c4-disc ${tone(piece)}`;
        continue;
      }
      addDisc(layer, r, c, tone(piece), animate && key === lastKey);
    }
  }
  // Sunucunun tahtasında olmayan pul (bekleyen hamle hariç) kalkar
  for (const [key, el] of discs) {
    if (!seen.has(key) && pending?.key !== key) {
      el.remove();
      discs.delete(key);
    }
  }
}

function addDisc(layer, r, c, cls, animate) {
  const el = document.createElement('i');
  el.className = `c4-disc ${cls}`;
  el.style.left = `${(c * 100) / COLS}%`;
  el.style.top = `${(r * 100) / ROWS}%`;
  layer.append(el);
  discs.set(`${r}:${c}`, el);
  if (animate) drop(el, r);
  return el;
}

// Düşüş: yerçekimi gibi hızlanır, dibe çarpınca küçük bir sekme. Süre düşülen yüksekliğin kareköküyle artar.
function drop(el, row) {
  const fall = row + 1.35;                          // üstteki gölge satırından başlar
  const ms = Math.round(150 * Math.sqrt(fall) + 40);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    playSound('connect4:drop', { volume: 0.7 });
    return;
  }
  el.animate([
    { transform: `translateY(${-fall * 100}%)`, easing: 'cubic-bezier(0.55, 0, 1, 0.45)' },
    { transform: 'translateY(0)', offset: 0.78, easing: 'cubic-bezier(0, 0.55, 0.45, 1)' },
    { transform: 'translateY(-11%)', offset: 0.89, easing: 'cubic-bezier(0.55, 0, 1, 0.45)' },
    { transform: 'translateY(0)' },
  ], { duration: Math.round(ms / 0.78) });
  setTimeout(() => playSound('connect4:drop', { volume: 0.7, rate: 0.95 + Math.random() * 0.1 }), ms);
}

// Kazanan dörtlü: pullar parlar, merkezlerinden geçen ışıklı çizgi (pul yere oturduktan sonra)
function paintLine() {
  const line = match.state.line;
  const key = line ? JSON.stringify(line) : null;
  if (key === lineFor) return;
  lineFor = key;
  const svg = part('line');
  if (!line) {
    svg.innerHTML = '';
    return;
  }
  const cells = [...line].sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  const [r1, c1] = cells[0];
  const [r2, c2] = cells[cells.length - 1];
  const winner = match.state.board[line[0][0]][line[0][1]];
  setTimeout(() => {
    line.forEach(([r, c]) => discs.get(`${r}:${c}`)?.classList.add('is-win'));
    svg.innerHTML = `<line class="${tone(winner)}" x1="${c1 * 100 + 50}" y1="${r1 * 100 + 50}" x2="${c2 * 100 + 50}" y2="${r2 * 100 + 50}"/>`;
  }, 520);
}

function seatHtml(seat) {
  const s = match.state;
  const p = match.players[seat];
  const isMe = seat === match.me;
  const bubble = bubbles[seat]?.until > Date.now() ? bubbles[seat].text : '';
  const inVoice = !p.is_bot && (ctx?.voice?.state.joined || []).includes(p.id);
  const away = !p.is_bot && (s.away || []).includes(seat);
  const turn = match.status === 'playing' && s.turn === seat;
  const count = s.board.flat().filter((v) => v === seat + 1).length;
  return `
    <button class="c4-seat ${isMe ? 'is-me' : 'is-rival'} ${turn ? 'is-turn' : ''}" data-player="${seat}" aria-label="${esc(p.display_name)} profili">
      <span class="bt-avatar c4-avatar">${avatarImg(p, 'avatar-sm')}${clockHtml(seat)}${inVoice ? `<em class="bt-mic">${icon('mic', 12)}</em>` : ''}</span>
      <span class="c4-who">
        <b>${esc(isMe ? 'Sen' : p.display_name)}</b>
        <small>${away ? 'Uzakta' : p.is_bot ? 'Bot' : turn ? (isMe ? 'Sıra sende' : 'Düşünüyor…') : `${count} pul`}</small>
      </span>
      <i class="c4-chip ${isMe ? 'is-me' : 'is-rival'}"></i>
      ${bubble ? `<span class="okx-bubble c4-bubble">${esc(bubble)}</span>` : ''}
    </button>`;
}

function statusText() {
  if (match.status !== 'playing') return match.state.line ? '' : 'Tahta doldu';
  return myTurn() ? '<b>Sıra sende:</b> bir sütuna dokun' : `<b>${esc(match.players[match.state.turn].display_name)}</b> düşünüyor…`;
}

function paintLayer() {
  if (!rootEl || !match) return;
  setHtml(part('top'), `
    ${cornerTop({ height: 52, left: `<button class="kit-btn" data-action="back" aria-label="Geri">${icon('chevron-left', 22)}</button>` })}
    <p class="bi-status" style="height:52px"><span>${statusText()}</span></p>`);
  setHtml(part('rival'), seatHtml(1 - match.me));
  setHtml(part('me'), seatHtml(match.me));
  setHtml(part('bar'), bottomBar(ctx, match, 'height:64px'));
  const can = myTurn() && !pending;
  part('cols').classList.toggle('can-play', can);
  part('ghosts').querySelectorAll('[data-ghost]').forEach((g) => {
    const c = Number(g.dataset.ghost);
    g.className = can && hoverCol === c && dropRow(match.state.board, c) >= 0 ? 'is-on' : '';
  });
  paintClock();
}

function paintClock() {
  if (!match || !rootEl) return;
  const show = match.status === 'playing' && match.deadline;
  const left = paintClocks(rootEl, match, show);
  if (show && myTurn() && left > 0 && left <= LOW_SECONDS && Math.ceil(left) !== lastTick) {
    lastTick = Math.ceil(left);
    playTick();
  }
}

// ── Dokunma ─────────────────────────────────────────────────────────────────
function play(col) {
  if (!match || match.status !== 'playing') return;
  if (!myTurn()) {
    toast('Sıra rakibinde');
    return;
  }
  if (pending) return;
  const row = dropRow(match.state.board, col);
  if (row < 0) {
    toast('Bu sütun dolu');
    return;
  }
  // Sunucuyu beklemeden düşür: cevap gelince aynı yerde durur, reddedilirse onError kaldırır
  pending = { key: `${row}:${col}`, col };
  hoverCol = null;
  addDisc(part('discs'), row, col, 'is-me', true);
  paintLayer();
  ctx?.send(col);
}

function onPointer(e) {
  const btn = e.target.closest?.('[data-col]');
  const col = btn ? Number(btn.dataset.col) : null;
  if (col === hoverCol) return;
  hoverCol = col;
  if (match) paintLayer();
}

function onClick(e) {
  unlock();
  if (!match) return;
  if (kitClick(e, { match, ctx, repaint: paintLayer })) return;
  const btn = e.target.closest('[data-col]');
  if (btn) play(Number(btn.dataset.col));
}

// ── play.js arayüzü ─────────────────────────────────────────────────────────
function afterRender(container, m) {
  match = m;
  const host = container.querySelector('#c4-host');
  if (!host || !rootEl) return;
  if (rootEl.parentElement !== host) host.append(rootEl);
  paint();
}

function attach(root, options) {
  ctx = options;
  useSounds('connect4');
  rootEl = document.createElement('div');
  rootEl.className = 'c4-table';
  rootEl.addEventListener('click', onClick);
  rootEl.addEventListener('pointerdown', (e) => { unlock(); onPointer(e); }, { passive: true });
  rootEl.addEventListener('pointermove', onPointer, { passive: true });
  rootEl.addEventListener('pointerleave', () => { hoverCol = null; if (match) paintLayer(); });
  observer = new ResizeObserver(fit);
  observer.observe(rootEl);
  tickTimer = setInterval(paintClock, 100);
  return () => {
    clearInterval(tickTimer);
    observer?.disconnect();
    rootEl?.remove();
    rootEl = ctx = match = matchId = pending = hoverCol = lineFor = null;
    discs = new Map();
    resultAt = 0;
    wasMyTurn = false;
  };
}

// Sunucu hamleyi reddetti (ör. süre o an doldu): bekleyen pul kalkar
function onError() {
  if (pending) {
    discs.get(pending.key)?.remove();
    discs.delete(pending.key);
    pending = null;
  }
  if (match) paintLayer();
}

function onChat(seat, text) {
  bubbles[seat] = { text, until: Date.now() + BUBBLE_MS };
  paintLayer();
  setTimeout(() => { if (match) paintLayer(); }, BUBBLE_MS + 100);
}

export const connect4View = {
  render: () => '<div class="c4-host" id="c4-host"></div>',
  afterRender, attach, onError, onChat, onVoice: () => paintLayer(), statusText: () => '',
  resultReady: () => Boolean(resultAt) && Date.now() >= resultAt,
  ownPlayers: true, fullscreen: true, icon: '🔵',
  hint: 'Sırayla bir sütuna pul atarsınız, pul en alta düşer. Yatay, dikey ya da çapraz dört pulunu yan yana getiren kazanır.',
  lobby: { human: 'Gerçek bir rakip bulunur', bot: 'Beklemeden botla başla' },
};

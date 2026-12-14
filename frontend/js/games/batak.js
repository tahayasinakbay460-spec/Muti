// İhaleli Batak ekranı (4 kişi, tekli, dik ekran). Kuralları SUNUCU uygular (backend app/games/batak.py):
// kartları sunucu karıştırır ve dağıtır, hangi kartın atılabileceğini sunucu söyler.
//
// İKİ KAT:
//   1) Masa motoru (batak-board.js, PixiJS): turkuaz masa, elimdeki kartlar, rakiplerin kart arkaları, ortadaki el.
//   2) HTML katı (bu dosya): üstte geri / durum yazısı / Ayarlar, iki köşede el ve koz bilgisi, oyuncular
//      (fotoğrafın üstünde akan süre, köşesinde aldığı el), ihale / koz paneli, duyurular, el sonu tablosu, altta sohbet çubuğu.
// Kart atmak: karta dokun (kalkar) + bir daha dokun; ya da kartı masaya sürükle.
import { esc, avatarImg, icon, toast } from '../ui.js';
import { playTick, playTurn, useSounds, unlock } from './sound.js';
import { createBatakBoard, batakLayout } from './batak-board.js';
import { SUIT_NAME, SUIT_SYMBOL, isRed } from './batak-textures.js';
import { BUBBLE_MS, LOW_SECONDS, bottomBar, clockHtml, cornerTop, kitClick, paintClocks, setHtml } from './table-kit.js';

const LONG_KEY = 'muti_batak_long';
const SUMMARY_MS = 4200;
const NOTICE_MS = 2300;

let ctx = null;
let tableEl = null;
let layerEl = null;
// Katın üç ayrı bölmesi. Neden: tek parça olsaydı bir botun "Pas" balonu kaybolunca bile bütün kat baştan
// yazılıyor, ihale şeridi ve el sonu tablosu silinip yeniden doğuyor, açılış animasyonu her seferinde
// tekrar oynuyordu (kullanıcı: "ihale ekranı 4 kere kapanıp açılıyor"). Şimdi her bölme yalnızca KENDİ
// içeriği değişince yazılır.
let mainEl = null;
let stripEl = null;
let summaryEl = null;
let board = null;
let boardLoading = null;
let L = null;
let match = null;
let wasMyTurn = false;
let tickTimer = null;
let sentFor = null;
let seenHistory = null;
let summary = null;            // el sonu tablosu { entry, until }
let seenEvent = 0;
let notice = null;             // masanın ortasındaki kısa duyuru { title, text }
let noticeTimer = null;
let lastTick = 0;
const bubbles = {};
const bidBubbles = {};          // koltuk → { text, until } (ihale sırasında "6" / "Pas")

const lobbyOptions = [
  {
    name: 'long', label: 'Uzunluk', choices: ['Kısa · 3 el', 'Uzun · 7 el'], server: true,
    get: () => { try { return localStorage.getItem(LONG_KEY) === 'on'; } catch { return false; } },
    set: (value) => { try { localStorage.setItem(LONG_KEY, value ? 'on' : 'off'); } catch { /* yok say */ } },
  },
];

const relOf = (seat) => (seat - match.me + 4) % 4;
const myTurn = () => match && match.status === 'playing' && match.state.turn === match.me;
const suitHtml = (suit) => `<span class="bt-suit ${isRed(suit) ? 'is-red' : ''}">${SUIT_SYMBOL[suit]}</span>`;
const nameOf = (seat) => (seat === match.me ? 'Sen' : match.players[seat].display_name);

// ── Çizim ───────────────────────────────────────────────────────────────────
function paint() {
  if (!tableEl || !match) return;
  const s = match.state;
  if (seenHistory === null) seenHistory = (s.history || []).length;
  if ((s.history || []).length > seenHistory) {
    seenHistory = s.history.length;
    summary = { entry: s.history[s.history.length - 1], until: Date.now() + SUMMARY_MS };
    setTimeout(() => { if (match) paintLayer(); }, SUMMARY_MS + 50);
  }
  announce(s);
  board?.update({ state: s, me: match.me });
  paintLayer();
  if (myTurn() && !wasMyTurn && match.status === 'playing') playTurn();
  wasMyTurn = myTurn();
}

// İhale sırasındaki konuşma balonları ve önemli olaylar
function announce(s) {
  const events = s.events || [];
  if (!seenEvent) {
    seenEvent = events.length ? events[events.length - 1].no : 0;
    return;
  }
  for (const e of events) {
    if (e.no <= seenEvent) continue;
    seenEvent = e.no;
    if (e.kind === 'bid') bidBubbles[e.seat] = { text: String(e.value), until: Date.now() + 2600 };
    else if (e.kind === 'pass') bidBubbles[e.seat] = { text: 'Pas', until: Date.now() + 2600 };
    else if (e.kind === 'forced') showNotice('Herkes pas dedi', e.seat === match.me ? "İhale sana 5'ten kaldı" : `İhale 5'ten kaldı: ${nameOf(e.seat)}`);
    else if (e.kind === 'trump') showNotice(`Koz ${SUIT_NAME[e.suit]} ${SUIT_SYMBOL[e.suit]}`, `${nameOf(e.seat)} · ihale ${s.high_bid}`);
  }
  setTimeout(() => { if (match) paintLayer(); }, 2700);
}

function showNotice(title, text) {
  notice = { title, text };
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { notice = null; if (match) paintLayer(); }, NOTICE_MS);
}

// Fotoğrafın köşesindeki rozet: ihalede verdiği sayı / Pas, oyunda aldığı el (ihalecide "aldığı/ihale", altın)
function seatBadge(seat) {
  const s = match.state;
  if (s.phase === 'bid') {
    if (s.bids[seat] === 0) return '<em class="bt-badge is-pass">Pas</em>';
    return s.bids[seat] ? `<em class="bt-badge is-bid">${s.bids[seat]}</em>` : '';
  }
  if (s.bidder === seat) return `<em class="bt-badge is-bid">${s.tricks[seat]}/${s.high_bid}</em>`;
  return s.phase === 'trump' ? '' : `<em class="bt-badge">${s.tricks[seat]}</em>`;
}

function seatHtml(seat, allBubbles) {
  const s = match.state;
  const p = match.players[seat];
  const rel = relOf(seat);
  const at = L.seats[rel];
  const bubble = allBubbles[seat]?.until > Date.now() ? allBubbles[seat].text : '';
  const inVoice = !p.is_bot && (ctx?.voice?.state.joined || []).includes(p.id);
  const away = !p.is_bot && (s.away || []).includes(seat);
  return `
    <button class="bt-seat pos-${rel} ${match.status === 'playing' && s.turn === seat ? 'is-turn' : ''}" data-player="${seat}"
      style="left:${at.x}px;top:${at.y - L.av / 2}px;--av:${L.av}px" aria-label="${esc(p.display_name)} profili">
      <span class="bt-avatar">${avatarImg(p, 'avatar-sm')}${clockHtml(seat)}${seatBadge(seat)}${inVoice ? `<em class="bt-mic">${icon('mic', 12)}</em>` : ''}</span>
      <span class="bt-who"><b>${esc(seat === match.me ? 'Sen' : p.is_bot ? 'Bot' : p.display_name)}</b><small class="${s.scores[seat] < 0 ? 'is-neg' : ''}">${away ? 'Uzakta' : `${s.scores[seat]} puan`}</small></span>
      ${bubble ? `<span class="okx-bubble bt-bubble">${esc(bubble)}</span>` : ''}
    </button>`;
}

function paintLayer() {
  if (!layerEl || !L || !match) return;
  const s = match.state;
  const allBubbles = { ...bubbles };
  Object.entries(bidBubbles).forEach(([seat, b]) => { if (b.until > Date.now()) allBubbles[seat] = b; });
  const hasTrump = s.trump !== null && s.trump !== undefined;
  setHtml(mainEl, `
    ${cornerTop({ height: L.top, left: `<button class="kit-btn" data-action="back" aria-label="Geri">${icon('chevron-left', 22)}</button>` })}
    <p class="bi-status bt-status" style="height:${L.top}px"><span>${statusText(match)}</span></p>
    <div class="bt-info is-left" style="top:${L.top + 2}px"><small>El</small><b>${s.hand_no}/${s.hands_total}</b></div>
    ${hasTrump ? `<div class="bt-info is-right" style="top:${L.top + 2}px"><small>Koz</small><b class="bt-trump ${isRed(s.trump) ? 'is-red' : ''}" aria-label="${SUIT_NAME[s.trump]}">${SUIT_SYMBOL[s.trump]}</b></div>` : ''}
    ${[0, 1, 2, 3].map((seat) => seatHtml(seat, allBubbles)).join('')}
    ${notice ? `<div class="bi-notice" style="top:${L.mid}px"><b>${esc(notice.title)}</b><span>${esc(notice.text)}</span></div>` : ''}
    ${bottomBar(ctx, match, `height:${L.bar}px`)}
    ${board ? '' : '<p class="okx-loading">Masa hazırlanıyor…</p>'}`);
  // Konum dıştaki kutuda: ekran boyutu değişince panel yeniden yazılmaz, yalnızca kutu kayar
  stripEl.style.cssText = `position:absolute;left:0;right:0;bottom:${L.H - (L.seats[0].y - L.av / 2 - 14)}px`;
  setHtml(stripEl, panelHtml());
  setHtml(summaryEl, summaryHtml());
  paintClock();
}

function paintClock() {
  if (!match || !layerEl) return;
  const show = match.status === 'playing' && match.deadline;
  const left = paintClocks(layerEl, match, show);
  if (show && myTurn() && left > 0 && left <= LOW_SECONDS && Math.ceil(left) !== lastTick) {
    lastTick = Math.ceil(left);
    playTick();
  }
}

// İhale ve koz seçimi: benim fotoğrafımın hemen üstünde, masanın boş alt yarısında. Sayıların yeri hiç değişmez
// (verilemeyecek ihaleler soluk durur): parmak her turda aynı tuşu aynı yerde bulur.
function panelHtml() {
  const s = match.state;
  if (match.status !== 'playing' || !myTurn()) return '';
  if (s.phase === 'bid') {
    const min = s.min_bid || 5;
    return `
      <div class="bt-strip is-bid" role="group" aria-label="İhale ver">
        ${[5, 6, 7, 8, 9, 10, 11, 12, 13].map((v) => `<button class="bt-chip" data-bt-bid="${v}" ${v < min ? 'disabled' : ''}>${v}</button>`).join('')}
        <button class="bt-chip is-pass" data-bt-bid="0">Pas</button>
      </div>`;
  }
  if (s.phase === 'trump') {
    return `
      <div class="bt-strip is-trump" role="group" aria-label="Koz seç">
        ${[0, 1, 2, 3].map((suit) => `
          <button class="bt-chip is-suit ${isRed(suit) ? 'is-red' : ''}" data-bt-trump="${suit}"><i>${SUIT_SYMBOL[suit]}</i>${SUIT_NAME[suit]}</button>`).join('')}
      </div>`;
  }
  return '';
}

function summaryHtml() {
  if (!summary || summary.until < Date.now() || match.status !== 'playing') return '';
  const e = summary.entry;
  // Yeni elde ihale/koz sırası bendeyse tablo paneli kapatmasın
  if (panelHtml()) return '';
  const mine = e.bidder === match.me;
  return `
    <div class="bt-summary" data-bt-summary style="top:${L.mid}px">
      <h3 class="${e.made ? '' : 'is-bad'}">${e.made ? (mine ? 'İhaleni tutturdun!' : 'İhale tuttu') : (mine ? 'Battın!' : 'İhale battı')}</h3>
      <p>${esc(nameOf(e.bidder))} · ihale ${e.bid} · koz ${suitHtml(e.trump)}</p>
      <table>${[0, 1, 2, 3].map((seat) => `
        <tr class="${seat === match.me ? 'is-me' : ''}"><td>${avatarImg(match.players[seat], 'avatar-xs')}${esc(nameOf(seat))}</td>
          <td>${e.tricks[seat]} el</td><td class="${e.gains[seat] < 0 ? 'is-neg' : 'is-pos'}">${e.gains[seat] > 0 ? '+' : ''}${e.gains[seat]}</td>
          <td><b>${match.state.scores[seat]}</b></td></tr>`).join('')}</table>
    </div>`;
}

function statusText(m) {
  if (m.status !== 'playing') return '';
  const s = m.state;
  if (s.turn !== m.me) {
    const verb = s.phase === 'bid' ? 'ihale düşünüyor…' : s.phase === 'trump' ? 'kozu seçiyor…' : 'kart atıyor…';
    return `<b>${esc(m.players[s.turn].display_name)}</b> ${verb}`;
  }
  if (s.phase === 'bid') return '<b>Sıra sende:</b> ihale ver ya da pas de';
  if (s.phase === 'trump') return '<b>Kozu seç</b>';
  return s.trick.length ? '<b>Sıra sende:</b> kartını masaya sürükle' : '<b>Eli sen açıyorsun:</b> bir kart seç';
}

// ── Hamleler ────────────────────────────────────────────────────────────────
function send(move, key) {
  if (sentFor === key) return;
  sentFor = key;
  ctx?.send(move);
}

const boardCallbacks = {
  onLayout(layout) {
    L = layout;
    if (match) paintLayer();
  },
  legal: () => (myTurn() && match.state.phase === 'play' ? match.state.legal || [] : []),
  onCard(card) {
    unlock();
    if (!myTurn() || match.state.phase !== 'play') return;
    send({ type: 'play', card }, `p${match.state.turn_no}`);
  },
  onBlocked() {
    if (!match || match.status !== 'playing') return;
    if (!myTurn()) toast('Sıra sende değil');
    else if (match.state.phase === 'play') toast('Bu kart şu an atılamaz: rengi tut, büyük at ya da koz at');
  },
  onSettled() { /* oyuncu kartları zaten güncel */ },
};

function onClick(e) {
  unlock();
  if (!match) return;
  if (kitClick(e, { match, ctx, repaint: paintLayer })) return;
  if (e.target.closest('[data-bt-summary]')) {
    // El sonu tablosuna dokununca hemen kapanır
    summary = null;
    paintLayer();
    return;
  }
  const bid = e.target.closest('[data-bt-bid]');
  if (bid && !bid.disabled) {
    send({ type: 'bid', value: Number(bid.dataset.btBid) }, `b${match.state.turn_no}`);
    return;
  }
  const trump = e.target.closest('[data-bt-trump]');
  if (trump) send({ type: 'trump', suit: Number(trump.dataset.btTrump) }, `t${match.state.turn_no}`);
}

// ── play.js arayüzü ─────────────────────────────────────────────────────────
function render() {
  return '<div class="bt-host" id="bt-host"></div>';
}

function afterRender(container, m) {
  if (match && match.match_id !== m.match_id) {
    seenHistory = null;
    seenEvent = 0;
    summary = null;
  }
  match = m;
  const host = container.querySelector('#bt-host');
  if (!host || !tableEl) return;
  if (tableEl.parentElement !== host) host.append(tableEl);
  ensureBoard();
  board?.mount(tableEl);
  if (!L) L = batakLayout(tableEl.clientWidth || 360, tableEl.clientHeight || 640);
  paint();
}

function ensureBoard() {
  if (board || boardLoading) return;
  boardLoading = createBatakBoard(boardCallbacks).then((created) => {
    if (!tableEl) {
      created.destroy();
      return;
    }
    board = created;
    board.mount(tableEl);
    if (match) paint();
  }).catch(() => {
    boardLoading = null;
    toast('Masa yüklenemedi. İnternet bağlantını kontrol edip tekrar dene.', 'error');
  });
}

function attach(root, options) {
  ctx = options;
  useSounds('cards');
  tableEl = document.createElement('div');
  tableEl.className = 'bt-table';
  layerEl = document.createElement('div');
  layerEl.className = 'okx-layer lu-layer bt-layer';
  layerEl.innerHTML = '<div></div><div></div><div></div>';
  [mainEl, stripEl, summaryEl] = layerEl.children;
  tableEl.append(layerEl);
  tableEl.addEventListener('click', onClick);
  tableEl.addEventListener('pointerdown', unlock, { passive: true });
  tickTimer = setInterval(paintClock, 100);
  return () => {
    clearInterval(tickTimer);
    board?.destroy();
    board = null;
    boardLoading = null;
    ctx = null;
    tableEl?.remove();
    tableEl = null;
    layerEl = null;
    mainEl = null;
    stripEl = null;
    summaryEl = null;
    match = null;
    L = null;
    wasMyTurn = false;
    sentFor = null;
    seenHistory = null;
    seenEvent = 0;
    summary = null;
    clearTimeout(noticeTimer);
    notice = null;
  };
}

function onError() {
  sentFor = null;
  board?.release();
  if (match) paint();
}

function onChat(seat, text) {
  bubbles[seat] = { text, until: Date.now() + BUBBLE_MS };
  paintLayer();
  setTimeout(() => { if (match) paintLayer(); }, BUBBLE_MS + 100);
}

function resultExtra(m) {
  const r = m.state.result;
  if (!r) return '';
  const order = [0, 1, 2, 3].sort((a, b) => r.scores[b] - r.scores[a]);
  return `
    <ol class="ok-scores">${order.map((seat, i) => `
      <li class="${seat === m.me ? 'is-me' : ''}"><em>${i + 1}</em>${avatarImg(m.players[seat], 'avatar-sm')}
        <span>${esc(seat === m.me ? 'Sen' : m.players[seat].display_name)}
          <small>${(m.state.history || []).map((h) => `${h.gains[seat] > 0 ? '+' : ''}${h.gains[seat]}`).join(' · ')}</small></span>
        <b>${r.scores[seat]}</b></li>`).join('')}</ol>`;
}

export const batakView = {
  render, afterRender, attach, onError, onChat, onVoice: () => paintLayer(), statusText: () => '', resultExtra,
  ownPlayers: true, fullscreen: true, icon: '♠️',
  hint: 'İhaleli Batak, 4 kişi, herkes kendi için. İhaleyi alan kozu seçer; renge uy, büyük at, renk yoksa koz at. İhalesini tutturamayan batar.',
  lobby: { human: 'Gerçek oyuncularla masa kur', bot: '3 botla hemen başla' },
  lobbyOptions,
};

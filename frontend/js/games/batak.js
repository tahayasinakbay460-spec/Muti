// İhaleli Batak ekranı (4 kişi, tekli, dik ekran). Kuralları SUNUCU uygular (backend app/games/batak.py):
// kartları sunucu karıştırır ve dağıtır, hangi kartın atılabileceğini sunucu söyler.
//
// İKİ KAT:
//   1) Masa motoru (batak-board.js, PixiJS): çuha, elimdeki kartlar, rakiplerin kart arkaları, ortadaki el.
//   2) HTML katı (bu dosya): sol üstte el/koz/ihale bilgisi, sağ üstte Ayarlar (ses, şikâyet, oyundan çık),
//      oyuncu kartları (ihale, aldığı el, puan), benim plakamın yanında sohbet + mikrofon,
//      elin hemen üstünde ihale / koz şeridi (masanın ortasını kapatmaz), el sonu puan tablosu, durum yazısı.
// Kart atmak: karta bir kez dokun (yukarı kalkar), bir kez daha dokun ya da ortaya dokun → atılır.
import { esc, avatarImg, toast } from '../ui.js';
import { playTick, playTurn, useSounds, unlock } from './sound.js';
import { createBatakBoard, batakLayout } from './batak-board.js';
import { SUIT_NAME, SUIT_SYMBOL, isRed } from './batak-textures.js';
import { BUBBLE_MS, kitClick, seatActions, seatCard, setHtml, settingsButton } from './table-kit.js';

const LONG_KEY = 'muti_batak_long';
const SUMMARY_MS = 4200;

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
const bubbles = {};
const bidBubbles = {};          // koltuk → { text, until } (ihale sırasında "6" / "Pas")

const lobbyOptions = [
  {
    name: 'long', label: 'Uzun oyun (7 el)', desc: 'Kapalıysa 3 el oynanır', server: true,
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
    else if (e.kind === 'forced') toast(`Herkes pas dedi: ihale ${nameOf(e.seat)} oyuncusuna 5'ten kaldı`);
    else if (e.kind === 'trump') toast(`${nameOf(e.seat)} kozu seçti: ${SUIT_SYMBOL[e.suit]} ${SUIT_NAME[e.suit]}`);
  }
  setTimeout(() => { if (match) paintLayer(); }, 2700);
}

function seatTags(seat) {
  const s = match.state;
  const tags = [];
  if (s.phase === 'bid') {
    const bid = s.bids[seat];
    if (bid === 0) tags.push('<em class="bt-tag is-pass">Pas</em>');
    else if (bid) tags.push(`<em class="bt-tag is-bid">${bid}</em>`);
  } else if (s.bidder === seat) {
    tags.push(`<em class="bt-tag is-bid">İhale ${s.high_bid}</em>`);
  }
  if (s.phase === 'play' || s.phase === 'over') tags.push(`<em class="bt-tag is-tricks">El ${s.tricks[seat]}</em>`);
  tags.push(`<em class="bt-tag is-score ${s.scores[seat] < 0 ? 'is-neg' : ''}">${s.scores[seat]}</em>`);
  return tags.join('');
}

function paintLayer() {
  if (!layerEl || !L || !match) return;
  const s = match.state;
  const allBubbles = { ...bubbles };
  Object.entries(bidBubbles).forEach(([seat, b]) => { if (b.until > Date.now()) allBubbles[seat] = b; });
  const cards = [0, 1, 2, 3].map((seat) => {
    const rel = relOf(seat);
    const p = L.seats[rel];
    const style = rel === 0 ? `left:${p.x}px;top:${p.y - 22}px` : `left:${p.x - L.seatW / 2}px;top:${p.y - L.seatH / 2}px;width:${L.seatW}px`;
    return seatCard({
      match, ctx, seat, bubbles: allBubbles, style, cls: `bt-seat pos-${rel}`,
      active: match.status === 'playing' && s.turn === seat, tags: seatTags(seat),
    });
  }).join('');
  const info = `
    <div class="bt-info" style="top:12px">
      <span class="okx-chip is-small">El ${s.hand_no}/${s.hands_total}</span>
      ${s.trump !== null && s.trump !== undefined ? `<span class="okx-chip is-small bt-trump">Koz ${suitHtml(s.trump)}</span>` : ''}
      ${s.bidder !== null && s.bidder !== undefined && s.phase !== 'bid' ? `<span class="okx-chip is-small">İhale ${esc(nameOf(s.bidder))} · ${s.high_bid}</span>` : ''}
    </div>`;
  const strip = panelHtml();
  setHtml(mainEl, `
    ${info}
    ${settingsButton('position:absolute;top:10px;right:10px')}
    ${cards}
    ${seatActions(ctx, match, `right:12px;top:${L.seats[0].y - 22}px`)}
    <p class="bt-status" style="top:${strip ? stripTop() - 26 : L.seats[0].y - 50}px">${statusText(match)}</p>
    ${board ? '' : '<p class="okx-loading">Masa hazırlanıyor…</p>'}`);
  // Konum dıştaki kutuda: ekran boyutu değişince şerit yeniden yazılmaz, yalnızca kutu kayar
  stripEl.style.cssText = `position:absolute;left:0;right:0;top:${stripTop()}px`;
  setHtml(stripEl, strip);
  setHtml(summaryEl, summaryHtml());
}

// İhale ve koz seçimi: elimin hemen üstünde tek satır şerit. Masanın ortasını ve rakipleri kapatmaz;
// ihale turu her bana geldiğinde aynı yerde belirir (göz alışır). Yalnızca verilebilecek ihaleler gösterilir.
const stripTop = () => L.seats[0].y - 22 - 62;

function panelHtml() {
  const s = match.state;
  if (match.status !== 'playing' || !myTurn()) return '';
  if (s.phase === 'bid') {
    const min = s.min_bid || 5;
    const values = [];
    for (let v = min; v <= 13; v++) values.push(v);
    return `
      <div class="bt-strip" role="group" aria-label="İhale ver">
        <div class="bt-chips">${values.map((v) => `<button class="bt-chip" data-bt-bid="${v}">${v}</button>`).join('')}</div>
        <button class="bt-chip is-pass" data-bt-bid="0">Pas</button>
      </div>`;
  }
  if (s.phase === 'trump') {
    return `
      <div class="bt-strip" role="group" aria-label="Koz seç">
        <span class="bt-strip-label">Koz<small>${s.high_bid}</small></span>
        <div class="bt-chips is-suits">${[0, 1, 2, 3].map((suit) => `
          <button class="bt-chip is-suit ${isRed(suit) ? 'is-red' : ''}" data-bt-trump="${suit}" aria-label="${SUIT_NAME[suit]}">${SUIT_SYMBOL[suit]}</button>`).join('')}</div>
      </div>`;
  }
  return '';
}

function summaryHtml() {
  if (!summary || summary.until < Date.now() || match.status !== 'playing') return '';
  const e = summary.entry;
  const head = `${e.hand}. el bitti · ${esc(nameOf(e.bidder))} ${e.made ? 'ihalesini tutturdu ✅' : 'battı ❌'}`;
  // Yeni elde ihale/koz sırası bendeyse tablo panelin üstünü kapatmasın: tek satırlık şerit olur
  if (panelHtml()) return `<p class="bt-summary-strip" style="top:${L.seats[0].y - 22 - 98}px">${head}</p>`;
  return `
    <div class="bt-summary" data-bt-summary>
      <h3>${head}</h3>
      <p>İhale ${e.bid} · Koz ${suitHtml(e.trump)}</p>
      <table>${[0, 1, 2, 3].map((seat) => `
        <tr class="${seat === match.me ? 'is-me' : ''}"><td>${esc(nameOf(seat))}${seat === e.bidder ? ' 🏷️' : ''}</td>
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
  return s.trick.length ? '<b>Sıra sende:</b> kartını seç, tekrar dokununca atılır' : '<b>Eli sen açıyorsun:</b> bir kart seç';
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
  layerEl.className = 'okx-layer bt-layer';
  layerEl.innerHTML = '<div></div><div></div><div></div>';
  [mainEl, stripEl, summaryEl] = layerEl.children;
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

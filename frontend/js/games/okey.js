// 101 Okey ekranı (4 kişilik masa, hep yatay). Kuralları SUNUCU uygular (backend app/games/okey101.py);
// burası masayı çizer, ıstakayı (rack) yönetir ve hamleyi iletir.
//
// İKİ KAT:
//   1) Masa motoru (okey-board.js, PixiJS = WebGL): masa, ıstaka, taşlar, deste, gösterge, yığınlar, perler.
//      Taşlar kayarak hareket eder; sürükle-bırak orada.
//   2) Üstündeki HTML katı (bu dosya): oyuncu kartları (süre halkası, taş sayısı, mikrofon), üst şerit
//      (çık, ses, sohbet, mikrofon, pes et), sağ bölmedeki bilgi, Aç tuşu, Seri Diz / Çift Diz.
//      Yerlerini masa motorunun ölçülerinden (`okeyLayout`) alır; ekran boyu değişince yeniden yerleşir.
//
// ISTAKA: 2 sıra × 15 yuva. Taşların hangi yuvada durduğu yalnızca bu cihazda tutulur (gerçek okeydeki
// gibi oyuncu elini istediği gibi dizer; sunucu yalnızca elde hangi taşlar olduğunu bilir). Yan yana
// duran taşlar bir GRUP sayılır, araya boşluk konunca grup ayrılır. "Aç" tuşu geçerli grupları yere indirir.
//
// GÖSTERGE: Elinde göstergenin aynısı olan oyuncu ilk turunda onu kendiliğinden gösterir (-101); tuş yok.
import { esc, avatarImg, toast } from '../ui.js';
import { flagEmoji } from '../countries.js';
import { openPlayerSheet } from './player-sheet.js';
import { playChecker, playTick, playTurn, soundOn, toggleSound, unlock } from './sound.js';
import { createOkeyBoard, okeyLayout } from './okey-board.js';
import {
  ROWS, COLS, SLOTS, OPEN_MIN, PAIRS_MIN, faceOf, isFake, isJoker, canAttach, openPlan, arrange, placeInRack, placeGroupInRack,
  sortKey,
} from './okey-rules.js';

const COLOR_NAMES = ['Kırmızı', 'Sarı', 'Mavi', 'Siyah'];
const BOT_LEVEL_TEXT = { easy: 'Kolay', normal: 'Orta', hard: 'Zor' };
const ASSIST_KEY = 'muti_okey_assist';
const FOLDING_KEY = 'muti_okey_folding';
const BUBBLE_MS = 4500;

let ctx = null;              // play.js'in verdikleri: { send, voice, openChat, unread }
let tableEl = null;          // kalıcı masa öğesi (canvas + HTML katı)
let layerEl = null;          // HTML katı
let board = null;            // PixiJS masa motoru
let boardLoading = null;
let L = null;                // son ölçüler
let match = null;
let rack = [];               // yuva → taş numarası | null
let rackOwner = null;        // ıstakanın ait olduğu maç
let selected = null;         // dokunarak seçilen taş
let pendingSlot = null;      // desteden/yandan sürüklenip bırakılan yuva (taş gelince oraya konur)
let rotated = false;
let seenEvent = 0;
let assist = readAssist();
let shownFor = null;         // göstergeyi kendiliğinden gösterdiğimiz maç
let wasMyTurn = false;
let tickTimer = null;
const bubbles = {};          // koltuk → { text, until }

function readAssist() {
  try { return localStorage.getItem(ASSIST_KEY) !== 'off'; } catch { return true; }
}

// Lobide seçilen masa ayarları (play.js çizer). Yardımlı yalnızca bu cihazda geçerli; Katlamalı
// masanın kuralıdır, sunucuya gider ve aynı kuralı seçenlerle eşleşilir.
const lobbyOptions = [
  {
    name: 'assist', label: 'Yardımlı', desc: 'Perler, açma puanı ve işlenecek yerler gösterilir',
    get: () => assist,
    set: (value) => {
      assist = value;
      try { localStorage.setItem(ASSIST_KEY, value ? 'on' : 'off'); } catch { /* bu oturumluk */ }
    },
  },
  {
    name: 'folding', label: 'Katlamalı', desc: 'Senden önce açan varsa ondan en az 1 fazlasıyla açarsın', server: true,
    get: () => { try { return localStorage.getItem(FOLDING_KEY) === 'on'; } catch { return false; } },
    set: (value) => { try { localStorage.setItem(FOLDING_KEY, value ? 'on' : 'off'); } catch { /* yok say */ } },
  },
];

// ── Istaka ──────────────────────────────────────────────────────────────────
const storeKey = (id) => `muti_okey_rack_${id}`;

function syncRack(hand, matchId, okey) {
  if (rackOwner !== matchId) {
    rackOwner = matchId;
    rack = Array(SLOTS).fill(null);
    pendingSlot = null;
    try {
      const saved = JSON.parse(sessionStorage.getItem(storeKey(matchId)) || 'null');
      if (Array.isArray(saved) && saved.length === SLOTS) rack = saved;
    } catch { /* kayıt yok */ }
    seenEvent = Number.MAX_SAFE_INTEGER;     // açılışta eski olayları uyarı olarak gösterme
  }
  const inHand = new Set(hand);
  rack = rack.map((id) => (id !== null && inHand.has(id) ? id : null));
  const placed = new Set(rack.filter((id) => id !== null));
  const missing = hand.filter((id) => !placed.has(id));
  if (missing.length && placed.size === 0) {
    // İlk dağıtım: renk ve sayıya göre sırala, iki sıraya yay
    const sorted = [...missing].sort((a, b) => sortKey(a, okey) - sortKey(b, okey));
    sorted.forEach((id, i) => { rack[i] = id; });
  } else {
    for (const id of missing) {
      // Sürükleyip bıraktığı yuva boşsa oraya, değilse alt sıranın sağ ucundaki ilk boş yuvaya
      let slot = pendingSlot !== null && rack[pendingSlot] === null ? pendingSlot : -1;
      if (slot < 0) for (let i = SLOTS - 1; i >= 0; i--) if (rack[i] === null) { slot = i; break; }
      if (slot >= 0) rack[slot] = id;
    }
    if (missing.length) pendingSlot = null;
  }
  saveRack();
}

function saveRack() {
  try { sessionStorage.setItem(storeKey(rackOwner), JSON.stringify(rack)); } catch { /* bu oturumluk */ }
}

// ── Yardımcılar ─────────────────────────────────────────────────────────────
const relOf = (seat) => (seat - match.me + 4) % 4;          // 0 ben, 1 sağ, 2 üst, 3 sol
const seatAt = (rel) => (match.me + rel) % 4;
const humans = () => (match ? match.players.filter((p) => !p.is_bot).length : 0);

function flagsOf(s) {
  const me = match.me;
  const myTurn = match.status === 'playing' && s.turn === me;
  const canDraw = myTurn && s.phase === 'draw';
  const left = s.discards[seatAt(3)];
  return {
    myTurn,
    canDraw: canDraw && s.deck_count > 0,
    canTake: canDraw && left.count > 0 && !left.dead,
    canDiscard: myTurn && s.phase === 'play',
  };
}

function planOf(s) {
  return openPlan(rack, { okey: s.okey, opened: s.opened[match.me], handSize: (s.hand || []).length, need: s.need });
}

// ── Çizim ───────────────────────────────────────────────────────────────────
function paint() {
  if (!tableEl || !match) return;
  const s = match.state;
  if (s.hand) syncRack(s.hand, match.match_id, s.okey);
  if (selected !== null && !(s.hand || []).includes(selected)) selected = null;
  const flags = flagsOf(s);
  const { groups } = planOf(s);
  // İşlek taşlar: elimdeki taşlardan yerdeki herhangi bir pere işlenebilenler (okey hariç: o her yere
  // gider, ayrıca okeyi atmak zaten cezalı). Yardımlı da yardımsız da gösterilir: atılırsa +101 ceza.
  const islek = new Set((s.hand || []).filter((id) => !isJoker(id, s.okey)
    && (s.melds || []).some((meld) => canAttach(meld, id, s.okey))));
  if (board) {
    board.update({
      match, rack, faceDown: new Set(), selected, assist, groups, flags, islek,
      attachable: (id, meldId) => {
        const meld = s.melds.find((m) => m.id === meldId);
        return Boolean(meld) && canAttach(meld, id, s.okey);
      },
    });
  }
  paintLayer();
  announceEvents(s);
  autoShow(s, flags);
  if (flags.myTurn && !wasMyTurn && match.status === 'playing') playTurn();
  wasMyTurn = flags.myTurn;
}

// Gösterge: tuş yok; elinde aynısı varsa ilk turunda kendiliğinden gösterilir
function autoShow(s, flags) {
  if (!s.can_show || !flags.myTurn || shownFor === match.match_id) return;
  shownFor = match.match_id;
  send({ type: 'show' });
}

function seatHtml(rel) {
  const seat = seatAt(rel);
  const s = match.state;
  const player = match.players[seat];
  const turn = match.status === 'playing' && s.turn === seat;
  const opened = s.opened[seat];
  const penalty = s.penalties[seat];
  const away = (s.away || []).includes(seat);
  const inVoice = !player.is_bot && (ctx?.voice?.state.joined || []).includes(player.id);
  const bubble = bubbles[seat] && bubbles[seat].until > Date.now() ? bubbles[seat].text : '';
  const p = L.seats[rel];
  const name = rel === 0 ? 'Sen' : player.display_name;
  const flag = player.country ? `${flagEmoji(player.country)} ` : '';
  // Yandaki oyuncular ekranın kenarında dar, dikey şerit (isim yukarıdan aşağı okunur)
  const size = rel % 2 ? `;width:${L.strip}px` : '';
  return `
    <button class="okx-seat pos-${rel} ${turn ? 'is-turn' : ''} ${player.is_bot ? 'is-bot' : ''}" style="left:${p.x}px;top:${p.y}px${size}"
      data-ok-profile="${seat}" aria-label="${esc(player.display_name)} profili">
      <span class="okx-avatar">
        ${avatarImg(player, 'avatar-sm')}
        <span class="play-timer okx-ring" data-seat="${seat}"><i></i></span>
        ${inVoice ? '<em class="okx-mic">🎙</em>' : ''}
      </span>
      <span class="okx-seat-info">
        <b>${flag}${esc(name)}</b>
        <span class="okx-tags">
          ${player.is_bot ? '<em class="okx-bot">BOT</em>' : ''}
          ${away && !player.is_bot ? '<em class="okx-away">Uzakta</em>' : ''}
          ${rel ? `<em class="okx-count">${s.hand_counts[seat]}${rel % 2 ? '' : ' taş'}</em>` : ''}
          ${opened ? `<em class="okx-opened">${opened === 'pair' ? 'Çift' : `Açtı ${s.open_value[seat]}`}</em>` : ''}
          ${penalty ? `<em class="okx-pen ${penalty < 0 ? 'is-bonus' : ''}">${penalty > 0 ? '+' : ''}${penalty}</em>` : ''}
        </span>
      </span>
      ${bubble ? `<span class="okx-bubble">${esc(bubble)}</span>` : ''}
    </button>`;
}

function voiceButtons() {
  const v = ctx?.voice?.state;
  if (!v || humans() < 2) return '<button class="okx-icon is-off" data-ok-novoice aria-label="Mikrofon">🎤</button>';
  if (v.status === 'live') {
    return `
      <button class="okx-icon ${v.mic ? 'is-on' : 'is-muted'}" data-voice="mic" aria-label="Mikrofon">${v.mic ? '🎙️' : '🔇'}</button>
      <button class="okx-icon ${v.speaker ? '' : 'is-muted'}" data-voice="speaker" aria-label="Diğerlerinin sesi">${v.speaker ? '🔊' : '🔈'}</button>
      <button class="okx-icon is-end" data-voice="leave" aria-label="Sesli sohbetten çık">✕</button>`;
  }
  if (v.status === 'waiting' || v.status === 'connecting') {
    return '<button class="okx-icon is-wait" data-voice="leave" aria-label="Bekleniyor, vazgeç">🎤<small>…</small></button>';
  }
  return `<button class="okx-icon ${v.invited ? 'is-invite' : ''}" data-voice="join" aria-label="Sesli sohbete katıl">🎤</button>`;
}

function paintLayer() {
  if (!layerEl || !L) return;
  const s = match.state;
  const me = match.me;
  const flags = flagsOf(s);
  const playing = match.status === 'playing';
  const { perTotal, pairs, plan } = planOf(s);
  const opened = s.opened[me];
  const need = s.need || { per: OPEN_MIN, pair: PAIRS_MIN };
  let openLabel = 'Aç';
  let note = '';
  if (!opened) {
    note = `Açma: <b>${need.per}</b> · <b>${need.pair}</b> çift`;   // kısa: rozetlerin yanına sığsın
    if (plan?.mode === 'pair') openLabel = 'Çifte git';
  } else {
    openLabel = 'Yere aç';
    note = opened === 'pair' ? 'Çiftlerini indir' : 'Yeni per indir';
  }
  if (flags.canDiscard && plan && !plan.keepsOne) note = 'Atacak bir taş bırak';
  const canOpen = flags.canDiscard && plan && plan.keepsOne;
  const unread = ctx?.unread?.() || 0;
  const untake = flags.myTurn && s.taken !== null && s.taken !== undefined;
  const sortStyle = `width:${L.btnW}px;height:${L.btnH}px`;
  const pill = Math.min(130, L.W * 0.16);                  // ortadaki "Sen" kartının yarı genişliği (yaklaşık)
  layerEl.innerHTML = `
    <div class="okx-top" style="height:${L.tb}px">
      <div class="okx-top-left">
        <button class="okx-icon" data-action="back" aria-label="Çık">←</button>
        <span class="okx-chip">101 Okey</span>
      </div>
      <div class="okx-top-right">
        <button class="okx-icon" data-ok-sound aria-label="Oyun sesi">${soundOn() ? '🔔' : '🔕'}</button>
        <button class="okx-icon" data-ok-chat aria-label="Sohbet">💬${unread ? `<em>${unread}</em>` : ''}</button>
        ${voiceButtons()}
        ${playing ? '<button class="okx-icon is-red" data-action="resign" aria-label="Pes et">🏳️</button>' : ''}
      </div>
    </div>
    ${[0, 1, 2, 3].map(seatHtml).join('')}
    <div class="okx-info" style="left:${L.info.x}px;top:${L.info.y}px;width:${L.info.w}px">
      <span class="okx-chip is-small is-block">Tek el</span>
      <button class="okx-chip is-small is-block is-toggle ${assist ? 'is-on' : ''}" data-ok-assist>${assist ? 'Yardımlı' : 'Yardımsız'}</button>
      ${s.folding ? '<span class="okx-chip is-small is-block is-red">Katlamalı</span>' : ''}
    </div>
    <span class="okx-under" style="left:${L.indicator.x}px;top:${L.indicator.y - L.th * 0.5 - 15}px">Gösterge</span>
    ${flags.canTake ? `<span class="okx-under is-go" style="left:${L.piles[3].x}px;top:${L.piles[3].y + L.th * 0.46 + 4}px">Al</span>` : ''}
    ${flags.canDiscard ? `<span class="okx-under is-drop" style="left:${L.piles[0].x}px;top:${L.piles[0].y + L.th * 0.46 + 4}px">At</span>` : ''}
    <p class="okx-status" style="left:${L.board.x}px;width:${L.W / 2 - pill / 2 - L.board.x - 8}px;top:${L.seats[0].y}px">${statusText(match)}</p>
    <!-- Istakadaki perlerin TOPLAM puanı ve çift sayısı: "Sen" kartının hemen sağında (101 Plus'taki gibi).
         Açma sınırına ulaşınca yeşile döner. Açtıktan sonra gösterilmez (artık açma hesabı yok). -->
    ${playing && !opened ? `<div class="okx-totals" style="left:${L.W / 2 + pill / 2 + 6}px;top:${L.seats[0].y}px">
      <span class="okx-total ${perTotal >= need.per ? 'is-ok' : ''}" title="Perlerin toplamı">${perTotal}</span>
      ${pairs.length ? `<span class="okx-total is-pair ${pairs.length >= need.pair ? 'is-ok' : ''}" title="Çift sayısı">${pairs.length} çift</span>` : ''}
    </div>` : ''}
    <div class="okx-open" style="right:${L.board.x}px;top:${L.seats[0].y}px;max-width:${L.W / 2 - pill / 2 - L.board.x - 8 - (playing && !opened ? 110 : 0)}px">
      ${untake ? '<button class="okx-btn is-return" data-ok-untake>Yan taşı geri bırak</button>' : ''}
      ${playing ? `<small class="okx-note">${note}</small>
        <button class="okx-btn is-open ${canOpen ? 'is-ready' : ''}" data-ok-open ${canOpen ? '' : 'disabled'}>${openLabel}</button>` : ''}
    </div>
    ${assist ? `
    <!-- SERİ DİZ / ÇİFT DİZ tuşları: yalnızca "Yardımlı" açıkken görünür (yardımsızda taşlarını kendin dizersin) -->
    <!-- Sağ alt köşedeki tuş (101 Plus düzeni: Seri sağda). data-ok-sort="runs" → "seriler" önerisine göre dizer -->
    <button class="okx-sort is-right" data-ok-sort="runs" style="${sortStyle}">
      <!-- Tuşun üstündeki küçük 1-2-3 taş resmi -->
      <span class="okx-sort-tiles"><i class="c0">1</i><i class="c0">2</i><i class="c0">3</i></span>
      <!-- Tuşun yazısı. Büyüklüğü CSS'te: app.css içinde ".okx-sort b" kuralındaki font-size -->
      <b>SERİ<br>DİZ</b></button>
    <!-- Sol alt köşedeki tuş (Çift solda). data-ok-sort="pairs" → "çiftler" önerisine göre dizer -->
    <button class="okx-sort is-left" data-ok-sort="pairs" style="${sortStyle}">
      <!-- Tuşun üstündeki küçük 5-5 taş resmi -->
      <span class="okx-sort-tiles"><i class="c2">5</i><i class="c2">5</i></span>
      <!-- Tuşun yazısı (büyüklüğü yine ".okx-sort b" kuralından gelir) -->
      <b>ÇİFT<br>DİZ</b></button>` : ''}
    ${board ? '' : '<p class="okx-loading">Masa hazırlanıyor…</p>'}`;
}

function announceEvents(s) {
  const events = s.events || [];
  if (seenEvent === Number.MAX_SAFE_INTEGER) {
    seenEvent = events.length ? events[events.length - 1].no : 0;
    return;
  }
  for (const e of events) {
    if (e.no <= seenEvent) continue;
    seenEvent = e.no;
    const who = e.seat === match.me ? 'Sen' : match.players[e.seat]?.display_name || 'Oyuncu';
    if (e.kind === 'open') toast(`${who} ${e.how === 'pair' ? 'çifte gitti' : `açtı (${e.value})`}`);
    else if (e.kind === 'show') toast(`${who} göstergeyi gösterdi: -101`);
    else if (e.kind === 'penalty') toast(`${who} ${e.why === 'okey' ? 'okey attı' : 'işlenebilir taş attı'}: +101 ceza`, 'error');
  }
}

function statusText(m) {
  const s = m.state;
  if (m.status !== 'playing') return '';
  const me = m.me;
  if (s.turn !== me) {
    const p = m.players[s.turn];
    return `<b>${esc(p.display_name)}</b> oynuyor…`;
  }
  if (s.phase === 'draw') return '<b>Sıra sende!</b> Desteden çek ya da soldakinin taşını al.';
  if (s.taken !== null && s.taken !== undefined) return 'Yandan aldığın taşı bir perde kullan.';
  if (s.opened[me]) return 'İşle ya da yeni per indir, sonra <b>bir taş at</b>.';
  return 'Dizip <b>aç</b> ya da sağ alttaki yuvaya <b>bir taş at</b>.';
}

// ── Hamleler ────────────────────────────────────────────────────────────────
function send(move) {
  ctx?.send(move);
}

function myTurnIn(phase) {
  const s = match?.state;
  return Boolean(s) && match.status === 'playing' && s.turn === match.me && s.phase === phase;
}

const boardCallbacks = {
  onLayout(layout) {
    L = layout;
    if (match) paintLayer();
  },
  onSelect(id) {
    selected = id;
    paint();
  },
  onRackMove(id, slot) {
    rack = placeInRack(rack, id, slot);
    saveRack();
    selected = null;
    paint();
  },
  // Perin en sağdaki taşı sürüklendi: bütün per birlikte taşınır
  onRackMoveGroup(ids, slot) {
    rack = placeGroupInRack(rack, ids, slot);
    saveRack();
    selected = null;
    paint();
  },
  onDiscard(id) {
    selected = null;
    if (!myTurnIn('play')) {
      toast(match?.state.turn === match?.me ? 'Önce taş çek' : 'Sıra sende değil');
      paint();
      return;
    }
    playChecker();
    send({ type: 'discard', tile: id });
  },
  onAttach(id, meld) {
    selected = null;
    if (!myTurnIn('play')) {
      toast('Sıra sende değilken işleyemezsin');
      paint();
      return;
    }
    if (!match.state.opened[match.me]) {
      toast('İşlemek için önce açmalısın');
      paint();
      return;
    }
    playChecker();
    send({ type: 'attach', tile: id, meld });
  },
  // Istakadan masaya (SERİ / ÇİFT panosuna) bırakılan taş(lar):
  //  - tek taş → yerdeki uygun bir pere işlenir (işlemek)
  //  - per ya da çift (en sağdaki taşından sürüklenen grup) → açtıysan yeni per / yeni çift olarak indirilir
  //    (çiftle açan yeni çift, seri/takımla açan yeni per indirebilir; ilk açılış "Aç" tuşuyla yapılır)
  onLayDown(ids, board) {
    selected = null;
    const s = match.state;
    if (!myTurnIn('play')) {
      toast(myTurnIn('draw') ? 'Önce taş çek ya da yandan al' : 'Sıra sende değil');
      paint();
      return;
    }
    const opened = s.opened[match.me];
    if (ids.length === 1) {
      const id = ids[0];
      if (!opened) {
        toast('İşlemek için önce açmalısın');
        paint();
        return;
      }
      // Bırakılan panodaki perler önce denenir, sonra diğerleri
      const order = [...(s.melds || [])].sort((a, b) => (a.kind === 'pair') - (b.kind === 'pair'));
      const meld = order.find((m) => canAttach(m, id, s.okey));
      if (!meld) {
        toast('Bu taş yerdeki hiçbir pere işlenmiyor');
        paint();
        return;
      }
      playChecker();
      send({ type: 'attach', tile: id, meld: meld.id });
      return;
    }
    if (!opened) {
      toast('Açmak için "Aç" tuşuna bas (101 ya da 5 çift)');
      paint();
      return;
    }
    const isPair = ids.length === 2;
    if (opened === 'pair' && !isPair) {
      toast('Çiftle açtın: yalnızca çift indirebilirsin');
      paint();
      return;
    }
    if (opened === 'per' && isPair) {
      toast('Seri/takımla açtın: çift indiremezsin');
      paint();
      return;
    }
    playChecker();
    send({ type: 'open', groups: [ids] });
  },
  onDraw(slot) {
    if (!myTurnIn('draw')) return;
    pendingSlot = slot;
    playChecker();
    send({ type: 'draw' });
  },
  onTake(slot) {
    if (!myTurnIn('draw')) return;
    const left = match.state.discards[seatAt(3)];
    if (!left.count) return;
    if (left.dead) {
      toast('Atılan okey yandan alınamaz');
      return;
    }
    pendingSlot = slot;
    playChecker();
    send({ type: 'take' });
  },
  onFlip() { /* ters taş yok */ },
};

// Oyuncu kartı: profil kısa paneli (adı, ülkesi, seviyesi, takip et, profili aç)
// Oyuncu kartına dokununca profil paneli (ortak: games/player-sheet.js)
function openProfile(seat) {
  openPlayerSheet(match?.players[seat], { isMe: seat === match?.me });
}

function onClick(e) {
  unlock();
  if (!match) return;
  const s = match.state;
  if (e.target.closest('[data-ok-sound]')) {
    toggleSound();
    paintLayer();
    return;
  }
  if (e.target.closest('[data-ok-chat]')) {
    if (humans() < 2) toast('Masada başka gerçek oyuncu yok; botlara mesaj gitmez.');
    else ctx?.openChat?.();
    return;
  }
  if (e.target.closest('[data-ok-novoice]')) {
    toast('Sesli sohbet için masada başka gerçek oyuncu olmalı.');
    return;
  }
  if (e.target.closest('[data-ok-assist]')) {
    assist = !assist;
    try { localStorage.setItem(ASSIST_KEY, assist ? 'on' : 'off'); } catch { /* bu oturumluk */ }
    paint();
    return;
  }
  const profile = e.target.closest('[data-ok-profile]');
  if (profile) {
    openProfile(Number(profile.dataset.okProfile));
    return;
  }
  if (e.target.closest('[data-ok-untake]')) {
    send({ type: 'untake' });
    return;
  }
  // Tıklanan şey SERİ DİZ / ÇİFT DİZ tuşu mu? Öyleyse tuşun data-ok-sort değeri gelir: "runs" ya da "pairs"
  const sort = e.target.closest('[data-ok-sort]')?.dataset.okSort;
  // Bu iki tuştan birine basıldıysa
  if (sort) {
    // Yardımsız oyunda dizme yok (tuşlar zaten gizli; bu satır ek güvence)
    if (!assist) return;
    // Sunucu bu el için öneri göndermediyse yapacak bir şey yok
    if (!s.suggest) return;
    // Istakayı öneriye göre yeniden diz: "runs" ise seriler, "pairs" ise çiftler yan yana gelir
    rack = arrange(rack, sort === 'runs' ? s.suggest.runs : s.suggest.pairs, s.okey);
    // Yeni dizilişi tarayıcıya kaydet (sayfa yenilense de taşlar aynı yerde kalsın)
    saveRack();
    // Seçili taş varsa seçimi kaldır
    selected = null;
    // Taş sesi çal
    playChecker();
    // Seri dizildiyse toplam puanı kısa bir uyarıyla göster
    if (sort === 'runs' && s.suggest.runs_value) toast(`Seriler dizildi: ${s.suggest.runs_value}`);
    // Ekranı yeni dizilişle yeniden çiz
    paint();
    return;
  }
  if (e.target.closest('[data-ok-open]')) {
    const { plan } = planOf(s);
    if (plan && plan.keepsOne) {
      playChecker();
      send({ type: 'open', groups: plan.groups.map((g) => g.ids) });
    }
  }
}

// ── play.js arayüzü ─────────────────────────────────────────────────────────
function render() {
  return '<div class="ok-host" id="ok-host"></div>';
}

function afterRender(container, m) {
  match = m;
  const host = container.querySelector('#ok-host');
  if (!host || !tableEl) return;
  if (tableEl.parentElement !== host) host.append(tableEl);
  ensureBoard();
  board?.mount(tableEl);
  if (!L) {
    const w = tableEl.clientWidth || 640;
    const h = tableEl.clientHeight || 360;
    L = okeyLayout(w, h);
  }
  paint();
}

function ensureBoard() {
  if (board || boardLoading) return;
  boardLoading = createOkeyBoard(boardCallbacks).then((created) => {
    if (!tableEl) {
      created.destroy();
      return;
    }
    board = created;
    board.setRotated(rotated);
    board.mount(tableEl);
    if (match) paint();
  }).catch(() => {
    boardLoading = null;
    toast('Masa yüklenemedi. İnternet bağlantını kontrol edip tekrar dene.', 'error');
  });
}

function attach_(root, options) {
  ctx = options;
  tableEl = document.createElement('div');
  tableEl.className = 'ok-table okx';
  layerEl = document.createElement('div');
  layerEl.className = 'okx-layer';
  tableEl.append(layerEl);
  tableEl.addEventListener('click', onClick);
  tableEl.addEventListener('pointerdown', unlock, { passive: true });
  // Süre azalırken tik tak (yalnızca sıra bendeyken)
  tickTimer = setInterval(() => {
    if (!match || match.status !== 'playing' || !match.deadline || match.state.turn !== match.me) return;
    const left = (new Date(match.deadline) - Date.now()) / 1000;
    if (left > 0 && left < 6) playTick();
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
    selected = null;
    L = null;
    wasMyTurn = false;
  };
}

function setLandscape(mode) {
  rotated = mode === 'rotated';
  board?.setRotated(rotated);
  if (tableEl) tableEl.classList.toggle('is-rotated', rotated);
}

function onError() {
  pendingSlot = null;
  if (match) paint();
}

// Sohbet mesajı: konuşanın kartında balon
function onChat(seat, text) {
  bubbles[seat] = { text, until: Date.now() + BUBBLE_MS };
  paintLayer();
  setTimeout(() => { if (match) paintLayer(); }, BUBBLE_MS + 100);
}

function onVoice() {
  if (match) paintLayer();
}

// Sonuç kartında puan tablosu + herkesin eli
function miniTile(id, okey) {
  if (isFake(id)) return '<i class="okx-mini is-fake">✦</i>';
  const [c, n] = faceOf(id, okey);
  if (isJoker(id, okey)) return '<i class="okx-mini is-okey">M</i>';
  return `<i class="okx-mini c${c}">${n}</i>`;
}

function resultExtra(m) {
  const r = m.state.result;
  if (!r) return '';
  const how = { win: 'Bitirdi', okey: 'Okey atarak bitirdi (×2)', pairs: 'Çiftten bitirdi (×2)', elden: 'Elden bitirdi!', stock: 'Deste bitti' }[r.how] || '';
  const order = [0, 1, 2, 3].sort((a, b) => r.scores[a] - r.scores[b]);
  const hands = m.state.hands || [];
  return `
    <p class="ok-result-how">${r.finisher !== null && r.finisher !== undefined ? `${esc(r.finisher === m.me ? 'Sen' : m.players[r.finisher].display_name)}: ` : ''}${how}</p>
    <ol class="ok-scores">${order.map((seat, i) => `
      <li class="${seat === m.me ? 'is-me' : ''}"><em>${i + 1}</em>${avatarImg(m.players[seat], 'avatar-sm')}
        <span>${esc(seat === m.me ? 'Sen' : m.players[seat].display_name)}
          <small class="okx-hand">${(hands[seat] || []).map((id) => miniTile(id, m.state.okey)).join('')}</small></span><b>${r.scores[seat]}</b></li>`).join('')}</ol>`;
}

export const okeyView = {
  render, afterRender, attach: attach_, setLandscape, onError, onChat, onVoice, statusText: () => '', resultExtra,
  landscape: true, forceLandscape: true, ownPlayers: true, icon: '🀄',
  hint: '4 kişilik masa. Taşlarını seri ve takım yap, 101 ile aç ya da 5 çifte git; elini ilk bitiren kazanır. Düşük puan iyidir.',
  lobby: { human: 'Gerçek oyuncularla masa kur', bot: '3 botla hemen başla' },
  lobbyOptions,
  COLOR_NAMES, ROWS, COLS,
};

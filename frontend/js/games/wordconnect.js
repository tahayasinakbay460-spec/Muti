// Kelime Yarışı ekranı (2 kişi, aynı bulmaca, dik ekran). Kuralları SUNUCU uygular
// (backend app/games/wordconnect.py): kelimenin geçerliliği, kimin önce bulduğu, puan.
// Burası bulmacayı ve harf çarkını çizer; parmakla harflerin üstünden geçilerek kelime kurulur,
// parmak kalkınca kelime sunucuya gider.
//
// Çizim düz HTML/CSS + SVG (oyun motoru gerekmez): kutular, çark, harfleri bağlayan çizgi, manzara.
// Bulunmamış kelimelerin harfleri sunucudan gelmez; kutular boş görünür.
import { esc, avatarImg, toast } from '../ui.js';
import { useSounds, unlock, wordSounds } from './sound.js';
import { BUBBLE_MS, kitClick, seatCard, cornerTop, seatActions } from './table-kit.js';

const MY_COLOR = '#2f80ff';
const RIVAL_COLOR = '#ff8a1f';
const upper = (s) => s.toLocaleUpperCase('tr-TR');

let ctx = null;
let rootEl = null;
let match = null;
let order = null;              // çarktaki harflerin sırası (yalnızca bu cihazda karışır)
let orderFor = null;
let path = [];                 // parmağın geçtiği harflerin sırası (çarktaki indeks)
let pointer = null;            // parmağın şu anki yeri (çizgi ucu)
let seenEvent = null;
let flash = null;              // son bulunan kelimenin kutuları (parlasın) { cells:Set, until }
let clockTimer = null;
let shakeUntil = 0;
const bubbles = {};

// ── Bulmaca kutuları ────────────────────────────────────────────────────────
function cellsOf(words) {
  const cells = new Map();     // "r:c" → { ch, by }
  for (const w of words) {
    for (let k = 0; k < w.length; k++) {
      const r = w.row + (w.dir === 'v' ? k : 0);
      const c = w.col + (w.dir === 'h' ? k : 0);
      const key = `${r}:${c}`;
      const prev = cells.get(key) || { r, c, ch: null, by: null };
      // Kesişen kutu: harfi iki kelimeden biri bulunduysa görünür; rengi o kutuyu ilk açanın
      cells.set(key, {
        r, c,
        ch: prev.ch || (w.word ? w.word[k] : null),
        by: prev.by ?? (w.by ?? null),
      });
    }
  }
  return cells;
}

function gridHtml(s, width, height) {
  const cells = cellsOf(s.words);
  const rows = Math.max(...[...cells.values()].map((x) => x.r)) + 1;
  const cols = Math.max(...[...cells.values()].map((x) => x.c)) + 1;
  const size = Math.floor(Math.min(48, (width - 16) / cols, (height - 8) / rows));
  const gap = Math.max(2, Math.round(size * 0.08));
  const over = match.status !== 'playing';
  return `
    <div class="wc-grid" style="--cell:${size}px;--gap:${gap}px;width:${cols * size}px;height:${rows * size}px">
      ${[...cells.entries()].map(([key, x]) => {
        const mine = x.by === match.me;
        const color = x.by === null || x.by === undefined ? '' : mine ? MY_COLOR : RIVAL_COLOR;
        const missed = over && (x.by === null || x.by === undefined);
        const glow = flash && flash.until > Date.now() && flash.cells.has(key);
        return `<i class="wc-cell ${x.ch ? 'is-open' : ''} ${missed ? 'is-missed' : ''} ${glow ? 'is-flash' : ''}"
          style="left:${x.c * size}px;top:${x.r * size}px;${color ? `--fill:${color}` : ''}">${x.ch ? upper(x.ch) : ''}</i>`;
      }).join('')}
    </div>`;
}

// ── Harf çarkı ──────────────────────────────────────────────────────────────
function wheelGeometry(n, D) {
  const letter = Math.round(Math.min(64, D * (n > 6 ? 0.22 : 0.26)));
  const R = D / 2 - letter * 0.62;
  return Array.from({ length: n }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI * 2) / n;
    return { x: D / 2 + R * Math.cos(a), y: D / 2 + R * Math.sin(a), size: letter };
  });
}

function wheelHtml(s, D) {
  const pts = wheelGeometry(order.length, D);
  const line = path.map((i) => pts[i]).map((p) => `${p.x},${p.y}`);
  if (path.length && pointer) line.push(`${pointer.x},${pointer.y}`);
  return `
    <div class="wc-wheel" style="width:${D}px;height:${D}px" data-wc-wheel>
      <svg class="wc-line" viewBox="0 0 ${D} ${D}" width="${D}" height="${D}">
        ${line.length > 1 ? `<polyline points="${line.join(' ')}" />` : ''}
      </svg>
      ${order.map((letterIndex, i) => {
        const p = pts[i];
        const on = path.includes(i);
        return `<span class="wc-letter ${on ? 'is-on' : ''}" style="left:${p.x}px;top:${p.y}px;--size:${p.size}px">${upper(s.letters[letterIndex])}</span>`;
      }).join('')}
      <button class="wc-shuffle" data-wc-shuffle aria-label="Harfleri karıştır">🔀</button>
    </div>`;
}

const currentWord = () => path.map((i) => match.state.letters[order[i]]).join('');

// ── Çizim ───────────────────────────────────────────────────────────────────
function paint() {
  if (!rootEl || !match) return;
  const s = match.state;
  if (orderFor !== match.match_id) {
    orderFor = match.match_id;
    order = s.letters.map((_, i) => i);
    path = [];
    seenEvent = null;
  }
  announce(s);
  const W = rootEl.clientWidth || 360;
  const H = rootEl.clientHeight || 640;
  const D = Math.round(Math.min(W * 0.74, H * 0.34, 300));
  const gridH = Math.max(140, H - 44 - 70 - D - 90);
  const rival = 1 - match.me;
  const word = currentWord();
  const shaking = shakeUntil > Date.now();
  rootEl.innerHTML = `
    <div class="wc-sky"></div>
    <svg class="wc-hills" viewBox="0 0 400 200" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 110 Q 60 60 130 95 T 260 85 T 400 70 V200 H0Z" fill="#5fbf5a"/>
      <path d="M0 140 Q 90 100 170 135 T 330 120 T 400 125 V200 H0Z" fill="#3f9e45"/>
      <path d="M0 170 Q 120 150 220 168 T 400 160 V200 H0Z" fill="#2d7f37"/>
    </svg>
    <div class="okx-layer wc-layer">
      ${cornerTop({ height: 44, left: seatActions(ctx, match, 'position:static') })}
      <div class="wc-players">
        ${seatCard({ match, ctx, seat: match.me, bubbles, cls: 'wc-seat is-me', accent: MY_COLOR, tags: `<em class="wc-score">${s.scores[match.me]}</em>` })}
        <div class="wc-clock" id="wc-clock">${clockText()}</div>
        ${seatCard({ match, ctx, seat: rival, bubbles, cls: 'wc-seat is-rival', accent: RIVAL_COLOR, tags: `<em class="wc-score is-rival">${s.scores[rival]}</em>` })}
      </div>
      <div class="wc-board" style="height:${gridH}px">${gridHtml(s, W, gridH)}</div>
      <div class="wc-word ${word ? 'is-on' : ''} ${shaking ? 'is-shake' : ''}">${word ? upper(word) : '&nbsp;'}</div>
      <div class="wc-bottom">
        <span class="wc-bonus" title="Bulduğun bonus kelimeler">⭐ ${s.my_bonus.length}</span>
        ${wheelHtml(s, D)}
      </div>
    </div>`;
}

// Sadece çark ve kelime değişti: bütün ekranı yeniden çizmeye gerek yok (parmak hareketinde akıcı kalsın)
function paintWheel() {
  if (!rootEl || !match) return;
  const wheel = rootEl.querySelector('.wc-wheel');
  const wordEl = rootEl.querySelector('.wc-word');
  if (!wheel || !wordEl) return paint();
  const D = wheel.clientWidth;
  const tmp = document.createElement('div');
  tmp.innerHTML = wheelHtml(match.state, D);
  wheel.replaceWith(tmp.firstElementChild);
  const word = currentWord();
  wordEl.innerHTML = word ? upper(word) : '&nbsp;';
  wordEl.classList.toggle('is-on', Boolean(word));
  return undefined;
}

function clockText() {
  if (!match || match.status !== 'playing' || !match.deadline) return '';
  const left = Math.max(0, Math.ceil((new Date(match.deadline) - Date.now()) / 1000));
  return `<b class="${left <= 15 ? 'is-low' : ''}">${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}</b>`;
}

function announce(s) {
  const events = s.events || [];
  if (seenEvent === null) {
    seenEvent = events.length ? events[events.length - 1].no : 0;
    return;
  }
  for (const e of events) {
    if (e.no <= seenEvent) continue;
    seenEvent = e.no;
    if (e.kind === 'found') {
      const w = s.words.find((x) => x.word === e.word);
      if (w) {
        const keys = new Set(Array.from({ length: w.length }, (_, k) => `${w.row + (w.dir === 'v' ? k : 0)}:${w.col + (w.dir === 'h' ? k : 0)}`));
        flash = { cells: keys, until: Date.now() + 900 };
        setTimeout(() => { if (match) paint(); }, 950);
      }
      if (e.seat === match.me) wordSounds.good();
      else {
        wordSounds.rival();
        toast(`${match.players[e.seat].display_name} "${upper(e.word)}" buldu (+${e.points})`);
      }
    } else if (e.kind === 'bonus' && e.seat === match.me) {
      wordSounds.bonus();
      toast(`⭐ Bonus kelime: ${upper(e.word)} (+1)`);
    }
  }
}

// ── Parmakla kelime kurma ───────────────────────────────────────────────────
function letterAt(wheel, clientX, clientY, loose) {
  const rect = wheel.getBoundingClientRect();
  const x = clientX - rect.left;
  const y = clientY - rect.top;
  const pts = wheelGeometry(order.length, rect.width);
  let best = -1;
  let bestDist = Infinity;
  pts.forEach((p, i) => {
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestDist) { best = i; bestDist = d; }
  });
  const limit = pts[0].size * (loose ? 0.62 : 0.5);
  return { index: bestDist <= limit ? best : -1, x, y };
}

function onDown(e) {
  const wheel = e.target.closest('[data-wc-wheel]');
  if (!wheel || e.target.closest('[data-wc-shuffle]') || !match || match.status !== 'playing') return;
  unlock();
  const hit = letterAt(wheel, e.clientX, e.clientY, true);
  if (hit.index < 0) return;
  e.preventDefault();
  wheel.setPointerCapture?.(e.pointerId);
  path = [hit.index];
  pointer = { x: hit.x, y: hit.y };
  wordSounds.letter(0);
  paintWheel();
}

function onMove(e) {
  if (!path.length) return;
  const wheel = rootEl?.querySelector('[data-wc-wheel]');
  if (!wheel) return;
  const hit = letterAt(wheel, e.clientX, e.clientY, false);
  pointer = { x: hit.x, y: hit.y };
  if (hit.index >= 0) {
    if (path.length > 1 && hit.index === path[path.length - 2]) {
      path.pop();                              // geri dönmek: son harfi bırak
    } else if (!path.includes(hit.index)) {
      path.push(hit.index);
      wordSounds.letter(path.length - 1);
    }
  }
  paintWheel();
}

function onUp() {
  if (!path.length) return;
  const word = currentWord();
  path = [];
  pointer = null;
  if (word.length >= 3) {
    lastSent = word;
    ctx?.send({ word });
  } else if (word.length) {
    wordSounds.bad();
  }
  paintWheel();
}

let lastSent = '';

function onClick(e) {
  unlock();
  if (!match) return;
  if (kitClick(e, { match, ctx, repaint: paint })) return;
  if (e.target.closest('[data-wc-shuffle]')) {
    // Fisher-Yates: harflerin çarktaki yerini karıştırır (yalnızca görüntü; sunucu sırayı bilmez).
    // Şans tarayıcının şifreleme kaynağından (crypto), Math.random değil
    for (let i = order.length - 1; i > 0; i--) {
      const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1);
      [order[i], order[j]] = [order[j], order[i]];
    }
    wordSounds.shuffle();
    paint();
  }
}

// ── play.js arayüzü ─────────────────────────────────────────────────────────
function render() {
  return '<div class="wc-host" id="wc-host"></div>';
}

function afterRender(container, m) {
  match = m;
  const host = container.querySelector('#wc-host');
  if (!host || !rootEl) return;
  if (rootEl.parentElement !== host) host.append(rootEl);
  paint();
}

function attach(root, options) {
  ctx = options;
  useSounds('ui');
  rootEl = document.createElement('div');
  rootEl.className = 'wc-table';
  rootEl.addEventListener('click', onClick);
  rootEl.addEventListener('pointerdown', onDown);
  rootEl.addEventListener('pointermove', onMove);
  rootEl.addEventListener('pointerup', onUp);
  rootEl.addEventListener('pointercancel', onUp);
  const observer = new ResizeObserver(() => { if (match && !path.length) paint(); });
  observer.observe(rootEl);
  clockTimer = setInterval(() => {
    const el = rootEl?.querySelector('#wc-clock');
    if (el) el.innerHTML = clockText();
  }, 500);
  return () => {
    clearInterval(clockTimer);
    observer.disconnect();
    rootEl?.remove();
    rootEl = null;
    ctx = null;
    match = null;
    orderFor = null;
    path = [];
  };
}

// Sunucu kelimeyi reddetti: kelime kutusu sallanır, kısa ses + açıklama
function onPlayError(error) {
  if (!match) return false;
  shakeUntil = Date.now() + 450;
  if (error.code === 'taken') wordSounds.rival();
  else wordSounds.bad();
  const word = lastSent ? `${upper(lastSent)}: ` : '';
  toast(`${word}${error.detail}`, error.code === 'already' ? undefined : 'error');
  const el = rootEl?.querySelector('.wc-word');
  if (el) {
    el.innerHTML = lastSent ? upper(lastSent) : '&nbsp;';
    el.classList.add('is-on', 'is-shake');
    setTimeout(() => { el.classList.remove('is-shake', 'is-on'); el.innerHTML = '&nbsp;'; }, 500);
  }
  return true;
}

function onChat(seat, text) {
  bubbles[seat] = { text, until: Date.now() + BUBBLE_MS };
  paint();
  setTimeout(() => { if (match) paint(); }, BUBBLE_MS + 100);
}

function resultExtra(m) {
  const r = m.state.result;
  if (!r) return '';
  const missed = m.state.words.filter((w) => w.by === null || w.by === undefined).map((w) => upper(w.word || ''));
  return `
    <ol class="ok-scores">${[m.me, 1 - m.me].map((seat, i) => `
      <li class="${seat === m.me ? 'is-me' : ''}"><em>${i + 1}</em>${avatarImg(m.players[seat], 'avatar-sm')}
        <span>${esc(seat === m.me ? 'Sen' : m.players[seat].display_name)}
          <small>${m.state.words.filter((w) => w.by === seat).length} kelime · ⭐ ${m.state.bonus_counts[seat]} bonus</small></span>
        <b>${r.scores[seat]}</b></li>`).join('')}</ol>
    ${missed.length ? `<p class="ok-result-how">Bulunamayanlar: ${missed.map(esc).join(', ')}</p>` : ''}`;
}

export const wordView = {
  render, afterRender, attach, onPlayError, onChat, onVoice: () => paint(), statusText: () => '', resultExtra,
  ownPlayers: true, fullscreen: true, icon: '🔤',
  hint: 'İkiniz aynı bulmacayı çözersiniz. Harflerin üstünden parmağını kaydırıp kelime kur; kelimeyi ilk bulan puanı alır. Bulmacada olmayan gerçek kelimeler +1 bonus.',
  lobby: { human: 'Gerçek bir rakiple yarış', bot: 'Botla hemen başla' },
};

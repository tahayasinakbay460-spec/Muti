// Kelime Bulmaca ekranı (tek kişilik, dik ekran). Kuralları SUNUCU uygular (backend app/games/wordconnect.py):
// kelimenin geçerliliği, puan. Burası bulmacayı ve harf çarkını çizer; parmakla harflerin üstünden geçilerek
// kelime kurulur, parmak kalkınca kelime sunucuya gider.
//
// Çizim düz HTML/CSS + SVG (oyun motoru gerekmez): kutular, çark, harfleri bağlayan çizgi.
// Bulunmamış kelimelerin harfleri sunucudan gelmez; kutular boş görünür.
import { icon, toast } from '../ui.js';
import { useSounds, unlock, wordSounds } from './sound.js';
import { kitClick, cornerTop, setHtml } from './table-kit.js';

const upper = (s) => s.toLocaleUpperCase('tr-TR');

let ctx = null;
let rootEl = null;
let match = null;
let order = null;              // çarktaki harflerin sırası (yalnızca bu cihazda karışır)
let orderFor = null;
let path = [];                 // parmağın geçtiği harflerin sırası (çarktaki indeks)
let pointer = null;            // parmağın şu anki yeri (çizgi ucu)
let seenEvent = null;
let lastSent = '';
let size = { D: 0, gridH: 0, W: 0 };

// ── Bulmaca kutuları ────────────────────────────────────────────────────────
const keysOf = (w) => Array.from({ length: w.length }, (_, k) => `${w.row + (w.dir === 'v' ? k : 0)}:${w.col + (w.dir === 'h' ? k : 0)}`);

function gridHtml(s) {
  const cells = new Map();     // "satır:sütun" → harf (bulunmadıysa null)
  s.words.forEach((w) => keysOf(w).forEach((key, k) => cells.set(key, cells.get(key) || (w.word ? w.word[k] : null))));
  const at = [...cells.keys()].map((key) => key.split(':').map(Number));
  const rows = Math.max(...at.map(([r]) => r)) + 1;
  const cols = Math.max(...at.map(([, c]) => c)) + 1;
  const cell = Math.floor(Math.min(50, (size.W - 24) / cols, (size.gridH - 12) / rows));
  return `
    <div class="wc-grid" style="--cell:${cell}px;--gap:${Math.max(2, Math.round(cell * 0.09))}px;width:${cols * cell}px;height:${rows * cell}px">
      ${[...cells].map(([key, ch]) => {
        const [r, c] = key.split(':').map(Number);
        return `<i class="wc-cell ${ch ? 'is-open' : ''}" data-cell="${key}" style="left:${c * cell}px;top:${r * cell}px">${ch ? upper(ch) : ''}</i>`;
      }).join('')}
    </div>`;
}

// ── Harf çarkı ──────────────────────────────────────────────────────────────
function wheelGeometry(n, D) {
  const letter = Math.round(Math.min(64, D * (n > 6 ? 0.22 : 0.26)));
  const R = D / 2 - letter * 0.68;
  return Array.from({ length: n }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI * 2) / n;
    return { x: D / 2 + R * Math.cos(a), y: D / 2 + R * Math.sin(a), size: letter };
  });
}

function wheelHtml(s) {
  const { D } = size;
  return `
    <div class="wc-wheel" style="width:${D}px;height:${D}px" data-wc-wheel>
      <svg class="wc-line" viewBox="0 0 ${D} ${D}" width="${D}" height="${D}"><polyline points="" /></svg>
      ${wheelGeometry(order.length, D).map((p, i) => `<span class="wc-letter" style="left:${p.x}px;top:${p.y}px;--size:${p.size}px">${upper(s.letters[order[i]])}</span>`).join('')}
      <button class="wc-shuffle" data-wc-shuffle aria-label="Harfleri karıştır">${icon('shuffle', 22)}</button>
    </div>`;
}

const currentWord = () => path.map((i) => match.state.letters[order[i]]).join('');

// ── Çizim ───────────────────────────────────────────────────────────────────
// Parçalar ayrı ayrı ve yalnızca değişince yazılır: kelime bulununca çark yerinde kalır, yeni kelimeye
// parmak kaldırmadan başlanabilir
function paint() {
  if (!rootEl || !match) return;
  const s = match.state;
  if (orderFor !== match.match_id) {
    orderFor = match.match_id;
    order = s.letters.map((_, i) => i);
    path = [];
    seenEvent = null;
  }
  const W = rootEl.clientWidth || 360;
  const H = rootEl.clientHeight || 640;
  const D = Math.round(Math.min(W * 0.76, H * 0.36, 310));
  size = { W, D, gridH: Math.max(140, H - 52 - 50 - D - 34) };
  if (!rootEl.firstElementChild) {
    rootEl.innerHTML = `<div class="okx-layer wc-layer"><div data-wc="top"></div>
      <div class="wc-board" data-wc="grid"></div><div class="wc-word" data-wc="word"></div><div class="wc-bottom" data-wc="wheel"></div></div>`;
  }
  const part = (name) => rootEl.querySelector(`[data-wc="${name}"]`);
  const found = s.words.filter((w) => w.word).length;
  setHtml(part('top'), `${cornerTop({ height: 52 })}
    <p class="wc-info"><span><b>${found}</b>/${s.words.length} kelime</span><span>${icon('sparkle', 14)}<b>${s.bonus.length}</b> bonus</span><span><b>${s.score}</b> puan</span></p>`);
  part('grid').style.height = `${size.gridH}px`;
  setHtml(part('grid'), gridHtml(s));
  setHtml(part('wheel'), wheelHtml(s));
  paintWheel();
  announce(s);
}

// Parmak hareketi: yalnızca çizgi, seçili harfler ve kelime değişir (HTML yeniden yazılmaz, akıcı kalır)
function paintWheel() {
  const line = rootEl?.querySelector('.wc-line polyline');
  if (!line) return;
  const pts = wheelGeometry(order.length, size.D);
  const points = path.map((i) => `${pts[i].x},${pts[i].y}`);
  if (path.length && pointer) points.push(`${pointer.x},${pointer.y}`);
  line.setAttribute('points', points.join(' '));
  rootEl.querySelectorAll('.wc-letter').forEach((el, i) => el.classList.toggle('is-on', path.includes(i)));
  const word = currentWord();
  const wordEl = rootEl.querySelector('.wc-word');
  if (word) {
    wordEl.textContent = upper(word);
    wordEl.classList.remove('is-shake');
  }
  if (!wordEl.classList.contains('is-shake')) wordEl.classList.toggle('is-on', Boolean(word));
}

function announce(s) {
  const last = s.events[s.events.length - 1]?.no ?? 0;
  if (seenEvent !== null) {
    for (const e of s.events.filter((x) => x.no > seenEvent)) {
      if (e.kind === 'found') {
        wordSounds.good();
        // Yeni açılan kutular sırayla parlar
        keysOf(s.words.find((w) => w.word === e.word)).forEach((key, k) => {
          const el = rootEl.querySelector(`[data-cell="${key}"]`);
          el.style.animationDelay = `${k * 55}ms`;
          el.classList.add('is-flash');
        });
      } else {
        wordSounds.bonus();
        toast(`Bonus kelime: ${upper(e.word)} (+1)`);
      }
    }
  }
  seenEvent = last;
}

// ── Parmakla kelime kurma ───────────────────────────────────────────────────
function letterAt(wheel, clientX, clientY, loose) {
  const rect = wheel.getBoundingClientRect();
  const x = clientX - rect.left;
  const y = clientY - rect.top;
  const pts = wheelGeometry(order.length, size.D);
  let best = -1;
  let bestDist = Infinity;
  pts.forEach((p, i) => {
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestDist) { best = i; bestDist = d; }
  });
  return { index: bestDist <= pts[0].size * (loose ? 0.65 : 0.5) ? best : -1, x, y };
}

function onDown(e) {
  const wheel = e.target.closest('[data-wc-wheel]');
  if (!wheel || e.target.closest('[data-wc-shuffle]') || !match || match.status !== 'playing') return;
  unlock();
  const hit = letterAt(wheel, e.clientX, e.clientY, true);
  if (hit.index < 0) return;
  e.preventDefault();
  rootEl.setPointerCapture?.(e.pointerId);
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
  } else {
    wordSounds.bad();
  }
  paintWheel();
}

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
  return () => {
    observer.disconnect();
    rootEl?.remove();
    rootEl = ctx = match = orderFor = null;
    path = [];
  };
}

// Sunucu kelimeyi reddetti: kelime kutusu sallanır, kısa ses + açıklama
function onPlayError(error) {
  if (!match) return false;
  wordSounds.bad();
  toast(`${lastSent ? `${upper(lastSent)}: ` : ''}${error.detail}`, error.code === 'already' ? undefined : 'error');
  const el = rootEl?.querySelector('.wc-word');
  if (el && !path.length) {
    el.textContent = upper(lastSent);
    el.classList.add('is-on', 'is-shake');
    setTimeout(() => { if (el.classList.contains('is-shake')) el.classList.remove('is-shake', 'is-on'); }, 500);
  }
  return true;
}

export const wordView = {
  render: () => '<div class="wc-host" id="wc-host"></div>',
  afterRender, attach, onPlayError, statusText: () => '',
  resultExtra: (m) => `<p class="ok-result-how">${m.state.words.length} kelime · ${m.state.bonus.length} bonus · <b>${m.state.score}</b> puan</p>`,
  ownPlayers: true, fullscreen: true, icon: '🔤',
  hint: 'Harflerin üstünden parmağını kaydırıp kelime kur, bulmacadaki bütün kelimeleri bul.',
  lobby: { human: 'Harfleri birleştir, kelimeleri bul' },
};

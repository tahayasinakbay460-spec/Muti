// Tavla ekranı: tahtayı (PixiJS motoru, `backgammon-board.js`) sayfaya yerleştirir, altındaki
// tuşları (yardım, ses, geri al, tamam) ve zar at tuşunu çizer, durum yazısını üretir.
// Kuralları SUNUCU uygular; tahta yalnızca sunucunun "varabileceğin yerler" (`state.reach`) listesine bakar.
//
// OYNAMA: Pulu tutup sürükle ya da pula dokun → hedefe dokun.
//   - Yardımlı kip: oynanabilir pullar halkalı, tutulan pulun gidebileceği haneler parlar.
//   - Yardımsız kip: hiçbir şey parlamaz (gerçek tahtadaki gibi); kurala aykırı yere bırakılan pul
//     yerine döner. Denetim iki kipte de aynı listeyle yapılır, sunucu da ayrıca denetler.
// Zarlar bitince "Tamam" ile sıra bırakılır; o zamana kadar "Geri al" bu turun hamlelerini geri alır.
//
// NEDEN AYRI MOTOR? Oyun ekranı (play.js) her durumda kendi HTML'ini yeniden kurar. Tahta ise kalıcı bir
// <canvas>'tır: her çizimde yeni yerine taşınır (silinmez), pullar kaybolup yeniden çıkmaz, kayarak gider.
import { toast } from '../ui.js';
import { createBoard, laneCenter } from './backgammon-board.js';
import { soundOn, toggleSound, unlock } from './sound.js';

const ASSIST_KEY = 'muti_bg_assist';
let assist = readAssist();
let board = null;               // tahta motoru (ilk açılışta kurulur, ekrandan çıkınca yok edilir)
let boardLoading = null;
let latest = null;              // tahta hazır olmadan gelen son durum
let ctx = null;                 // { send, getMatch }
let landscape = 'off';          // 'off' | 'native' (ekran gerçekten yatay) | 'rotated' (ekranı CSS ile çevirdik)

function readAssist() {
  try { return localStorage.getItem(ASSIST_KEY) !== 'off'; } catch { return true; }
}

function saveAssist() {
  try { localStorage.setItem(ASSIST_KEY, assist ? 'on' : 'off'); } catch { /* bu oturumluk */ }
}

function render(match, { canMove }) {
  const s = match.state;
  const me = match.me;
  const lane = laneCenter(landscape !== 'off');
  const roll = canMove && (s.phase === 'roll' || (s.phase === 'opening' && s.opening[me] === null));
  const myControls = canMove && (s.phase === 'move' || s.phase === 'confirm');
  return `
    <div class="bg-table">
      <div class="bg-stage" id="bg-stage">
        ${board ? '' : '<div class="bg-loading">Tahta hazırlanıyor…</div>'}
        ${roll ? `<button class="bg-roll" data-bg-roll style="left:${lane.x}%;top:${lane.y}%">
          <span class="bg-roll-dice"><i></i><i></i></span>Zar at</button>` : ''}
      </div>
      <div class="bg-controls">
        <button class="bg-assist ${assist ? 'is-on' : ''}" data-bg-assist aria-pressed="${assist}">
          <span class="bg-switch"><i></i></span>${assist ? 'Yardımlı' : 'Yardımsız'}</button>
        <button class="bg-sound" data-bg-sound aria-label="Ses ${soundOn() ? 'açık' : 'kapalı'}">${soundOn() ? '🔊' : '🔇'}</button>
        <span class="bg-pips">Yol <b>${s.pips[me]}</b> · <b>${s.pips[1 - me]}</b></span>
        <button class="btn btn-sm btn-soft" data-bg-undo ${myControls && s.can_undo ? '' : 'disabled'}>↶ Geri al</button>
        <button class="btn btn-sm btn-primary bg-confirm ${canMove && s.phase === 'confirm' ? 'is-ready' : ''}" data-bg-confirm
          ${canMove && s.phase === 'confirm' ? '' : 'disabled'}>✓ Tamam</button>
      </div>
    </div>`;
}

const canMoveOf = (match) => match.status === 'playing' && match.to_move.includes(match.me);

// Çizimden sonra: kalıcı tahtayı yeni yerine taşı ve son durumu ver
function afterRender(container, match) {
  latest = match;
  const host = container.querySelector('#bg-stage');
  if (!host) return;
  if (board) {
    board.setRotated(landscape === 'rotated');
    board.mount(host);
    board.update(match, { canMove: canMoveOf(match) });
  } else {
    ensureBoard();
  }
}

function ensureBoard() {
  if (boardLoading) return;
  boardLoading = createBoard({
    onMove: (from, to) => {
      ctx?.send({ from, to });
      if (navigator.vibrate) navigator.vibrate(8);
    },
    onInvalid: (barFirst, noMoves) => {
      if (barFirst) toast('Önce kırılan pulunu oyuna sok.');
      else toast(noMoves ? 'Bu pul şu an oynanamaz.' : 'Bu hamle kurala uymuyor.');
    },
    getAssist: () => assist,
  }).then((created) => {
    if (!ctx) {
      created.destroy();          // bu arada ekrandan çıkıldı
      return;
    }
    board = created;
    board.setRotated(landscape === 'rotated');
    document.querySelector('.bg-loading')?.remove();
    const host = document.getElementById('bg-stage');
    if (host && latest) {
      board.mount(host);
      board.update(latest, { canMove: canMoveOf(latest) });
    }
  }).catch(() => {
    boardLoading = null;
    const loading = document.querySelector('.bg-loading');
    if (loading) loading.innerHTML = 'Tahta yüklenemedi. <button class="btn btn-sm btn-soft" data-bg-retry>Tekrar dene</button>';
  });
}

// Tuşlar (tahtanın kendisine dokunmayı motor dinler)
function handle(event, match, { send, rerender }) {
  unlock();
  if (event.target.closest('[data-bg-retry]')) {
    ensureBoard();
    return true;
  }
  if (event.target.closest('[data-bg-sound]')) {
    toggleSound();
    rerender();
    return true;
  }
  if (event.target.closest('[data-bg-assist]')) {
    assist = !assist;
    saveAssist();
    rerender();
    return true;
  }
  if (event.target.closest('[data-bg-roll]')) {
    event.target.closest('[data-bg-roll]').disabled = true;
    send('roll');
    return true;
  }
  if (event.target.closest('[data-bg-undo]')) {
    send('undo');
    return true;
  }
  if (event.target.closest('[data-bg-confirm]')) {
    send('confirm');
    return true;
  }
  return false;
}

function attach(root, { getMatch, send }) {
  ctx = { getMatch, send };
  // Ses ilk dokunuşta açılır (tarayıcı kuralı)
  const wake = () => unlock();
  root.addEventListener('pointerdown', wake);
  return () => {
    root.removeEventListener('pointerdown', wake);
    ctx = null;
    latest = null;
    board?.destroy();
    board = null;
    boardLoading = null;
  };
}

// Oyun ekranı yatay kipe geçti / çıktı (play.js söyler)
function setLandscape(mode) {
  landscape = mode;
  board?.setRotated(mode === 'rotated');
  board?.fit();
}

// Sunucu hamleyi reddettiyse tahta son bilinen duruma döner
function onError() {
  board?.revert();
}

function statusText(match) {
  const s = match.state;
  const me = match.me;
  if (s.phase === 'opening') {
    if (s.opening_tie && s.opening[me] === null) return `Zarlar eşit geldi (${s.opening_tie.join('-')}). <b>Tekrar at!</b>`;
    if (s.opening[me] === null) return '<b>Kim başlayacak?</b> Zarını at, büyük atan başlar.';
    return 'Rakibin zarı bekleniyor…';
  }
  const opened = !s.last && s.phase === 'roll' && s.opening[0] && s.opening[1];
  if (s.turn !== me) {
    if (opened) return `Rakip ${s.opening[1 - me]}, sen ${s.opening[me]} attın: <b>rakip başlıyor</b>.`;
    return s.phase === 'confirm' ? 'Rakip hamlesini bitiriyor…' : 'Rakip oynuyor…';
  }
  if (s.phase === 'roll') return opened ? `Sen ${s.opening[me]}, rakip ${s.opening[1 - me]} attı: <b>sen başlıyorsun!</b> Zarı at.` : '<b>Sıra sende!</b> Zarı at.';
  if (s.phase === 'confirm') return 'Hamlen bitti. <b>Tamam</b>\'a bas ya da geri al.';
  if (s.bar[me]) return 'Önce kırılan pulunu oyuna sok.';
  return assist ? '<b>Pulunu sürükle</b>, parlayan yere bırak.' : '<b>Pulunu sürükle</b> ve oynamak istediğin yere bırak.';
}

export const backgammonView = {
  render, handle, attach, afterRender, onError, statusText, setLandscape, landscape: true, icon: '🎲',
  hint: 'Pullarını evine getirip topla; 15 pulu ilk toplayan kazanır. Rakip hiç pul toplayamadan biterse mars (çift sayı)!',
};

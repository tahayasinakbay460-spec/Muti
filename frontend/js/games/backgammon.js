// Tavla ekranı: tahtayı (PixiJS motoru, `backgammon-board.js`) sayfaya yerleştirir, altındaki
// tuşları (yardım, ses, geri al, tamam) ve zar at tuşunu çizer, durum yazısını üretir.
// Kuralları SUNUCU uygular; tahta yalnızca sunucunun "varabileceğin yerler" (`state.reach`) listesine bakar.
//
// OYNAMA: Pulu tutup sürükle ya da pula dokun → hedefe dokun.
//   - Yardımlı kip: oynanabilir pullar halkalı, tutulan pulun gidebileceği haneler parlar.
//   - Yardımsız kip: hiçbir şey parlamaz (gerçek tahtadaki gibi); kurala aykırı yere bırakılan pul
//     yerine döner. Denetim iki kipte de aynı listeyle yapılır, sunucu da ayrıca denetler.
// Tur sürerken "Geri al" bu turun hamlelerini geri alır; son hamle oynanınca sıra kendiliğinden geçer.
//
// NEDEN AYRI MOTOR? Tahta kalıcı bir <canvas>'tır: durum değişince silinmez, pullar kaybolup yeniden
// çıkmaz, kayarak gider. Çevresindeki HTML'in de yalnızca değişen parçası yazılır.
import { esc, icon, openSheet, toast } from '../ui.js';
import { openReportSheet } from '../screens/report.js';
import { createBoard, laneCenter } from './backgammon-board.js';
import { setHtml } from './table-kit.js';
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

// İskelet: maç başına bir kez kurulur (play.js `keepsArena`). Değişen iki parçayı (zar at, geri al) `paintTools` yazar.
function render() {
  return `
    <div class="bg-table">
      <div class="bg-stage" id="bg-stage">
        ${board ? '' : '<div class="bg-loading">Tahta hazırlanıyor…</div>'}
        <div data-bg="roll"></div>
      </div>
      <!-- Sağ sütun: üstte rakip, altta ben (play.js çizer). Ortada tek büyük tuş (Geri al), altında
           mesaj / ses / ayarlar takımı (play.js .play-voice, ayarlar tuşu dockButtons) -->
      <div class="bg-side is-right"><div class="bg-tools" data-bg="undo"></div></div>
    </div>`;
}

function paintTools(container, match) {
  const s = match.state;
  const me = match.me;
  const canMove = canMoveOf(match);
  const lane = laneCenter(landscape !== 'off');
  const roll = canMove && (s.phase === 'roll' || (s.phase === 'opening' && s.opening[me] === null));
  const undo = canMove && s.phase === 'move' && s.can_undo;
  const part = (name) => container.querySelector(`[data-bg="${name}"]`);
  setHtml(part('roll'), roll ? `<button class="bg-roll" data-bg-roll style="left:${lane.x}%;top:${lane.y}%">
    <span class="bg-roll-dice"><i></i><i></i></span>Zar at</button>` : '');
  // Basınca kilitlenir (çift dokunma olmasın); yeni durumda hâlâ atma sırası bendeyse yeniden açılır
  const rollBtn = part('roll').querySelector('button');
  if (rollBtn) rollBtn.disabled = false;
  setHtml(part('undo'), `<button class="bg-undo ${undo ? 'is-ready' : ''}" data-bg-undo ${undo ? '' : 'disabled'}>${icon('undo', 17)}Geri al</button>`);
}

// Oyuncu kartında adın altı: pul rengi + toplamaya kalan yol (az olan önde). Benim pullarım hep açık renk çizilir.
const playerNote = (match, seat) => `<small class="bg-note"><i class="${seat === match.me ? 'is-light' : ''}"></i>Yol ${match.state.pips[seat]}</small>`;

// Mesaj ve ses tuşlarıyla aynı takımda duran tuş
const dockButtons = () => `<button class="play-voice-btn" data-bg-settings aria-label="Ayarlar"><span class="pv-ic">${icon('settings', 19)}</span></button>`;

const canMoveOf = (match) => match.status === 'playing' && match.to_move.includes(match.me);

// Çizimden sonra: kalıcı tahtayı yeni yerine taşı ve son durumu ver
function afterRender(container, match) {
  latest = match;
  const host = container.querySelector('#bg-stage');
  if (!host) return;
  paintTools(container, match);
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
  if (event.target.closest('[data-bg-settings]')) {
    openSettings(match, rerender);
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
  return false;
}

function attach(root, { getMatch, send, resign }) {
  ctx = { getMatch, send, resign };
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

// ── Ayarlar paneli ──────────────────────────────────────────────────────────
// Oyun sesi, yardımlı/yardımsız, rakibi şikâyet et, oyundan çık. Anahtarlar panel açıkken değişir,
// tahta da hemen yeni ayarla çizilir (rerender).
function openSettings(match, rerender) {
  const rival = match.players[1 - match.me];
  const html = () => `
    <h2 class="sheet-title">Ayarlar</h2>
    <div class="bg-settings-list">
      <button class="bg-setting" data-set="sound" role="switch" aria-checked="${soundOn()}">
        <span><b>Oyun sesi</b><small>Zar, pul ve sıra sesleri</small></span><i class="${soundOn() ? 'is-on' : ''}"></i></button>
      <button class="bg-setting" data-set="assist" role="switch" aria-checked="${assist}">
        <span><b>Yardımlı</b><small>Oynanabilir pullar ve gidebileceği yerler parlar</small></span><i class="${assist ? 'is-on' : ''}"></i></button>
      ${rival && !rival.is_bot ? `<button class="bg-setting is-action" data-set="report">
        <span><b>Şikâyet et</b><small>${esc(rival.display_name)} kurallara uymuyorsa bildir</small></span><em>›</em></button>` : ''}
      <button class="bg-setting is-danger" data-set="leave">
        <span><b>Oyundan çık</b><small>Maçı pes etmiş sayılırsın</small></span><em>›</em></button>
    </div>`;
  const sheet = openSheet(html(), { className: 'sheet-dark bg-settings-sheet' });
  sheet.el.addEventListener('click', (event) => {
    const what = event.target.closest('[data-set]')?.dataset.set;
    if (!what) return;
    unlock();
    if (what === 'sound') toggleSound();
    if (what === 'assist') {
      assist = !assist;
      saveAssist();
    }
    if (what === 'report') {
      sheet.close();
      openReportSheet('user', rival.id, rival.display_name);
      return;
    }
    if (what === 'leave') {
      sheet.close();
      ctx?.resign?.();
      return;
    }
    // Anahtar değişti: paneli ve tahtayı yeniden çiz
    sheet.el.querySelector('.bg-settings-list').outerHTML = html().split('</h2>')[1];
    rerender();
  });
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
    return 'Rakip oynuyor…';
  }
  if (s.phase === 'roll') return opened ? `Sen ${s.opening[me]}, rakip ${s.opening[1 - me]} attı: <b>sen başlıyorsun!</b> Zarı at.` : '<b>Sıra sende!</b> Zarı at.';
  if (s.bar[me]) return 'Önce kırılan pulunu oyuna sok.';
  return assist ? '<b>Pulunu sürükle</b>, parlayan yere bırak.' : '<b>Pulunu sürükle</b> ve oynamak istediğin yere bırak.';
}

export const backgammonView = {
  render, handle, attach, afterRender, onError, statusText, setLandscape, keepsArena: true, clockOnAvatar: true, playerNote, dockButtons, landscape: true, forceLandscape: true, icon: '🎲',
  hint: 'Pullarını evine getirip topla; 15 pulu ilk toplayan kazanır. Rakip hiç pul toplayamadan biterse mars (çift sayı)!',
};

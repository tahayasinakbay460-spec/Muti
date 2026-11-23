// Oda ve canlı yayın müziği: çalar (her cihaz şarkıyı kendisi çalar) ve müzik paneli.
// Sunucu yalnızca "hangi şarkı, hangi saniye, çalıyor mu" bilgisini yollar (`room:music_updated`);
// hesap music-sync.js'te. Ses yayına karışmadığı için herkes müziği kendi için kapatabilir.
import { api } from './api.js';
import { API_BASE_URL, STORAGE_KEYS } from './config.js';
import { esc, icon, toast, openSheet } from './ui.js';
import { clockOffset, musicPosition, needsResync } from './music-sync.js';
import { runOnNextTap } from './voice/playback.js';
import { duration as formatDuration } from './chat-format.js';

const API_ORIGIN = new URL(API_BASE_URL, location.href).origin;
const MUTE_KEY = STORAGE_KEYS.musicMuted || 'muti_music_muted';
const SYNC_EVERY_MS = 5000;

// "Arka plan sesi kapalı" tercihi cihazda saklanır (her odada geçerli)
function readMuted() {
  try { return localStorage.getItem(MUTE_KEY) === '1'; } catch { return false; }
}
function writeMuted(muted) {
  try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch { /* gizli sekme: yalnızca bu oturumda */ }
}

// Odaya/yayına bağlanan çalar. channel: oda WebSocket'i. chipEl (isteğe bağlı): "♪ şarkı adı" şeridi.
export function createMusicPlayer({ roomId, channel, chipEl, onChipClick }) {
  const audio = new Audio();
  audio.preload = 'auto';
  let music = null;
  let offset = 0;
  let muted = readMuted();
  let disposed = false;
  const listeners = new Set();

  function expected() { return music ? musicPosition(music, offset) : 0; }

  function paintChip() {
    if (!chipEl) return;
    chipEl.hidden = !music;
    if (!music) return;
    chipEl.innerHTML = `<span class="music-chip-note ${music.paused || muted ? '' : 'is-playing'}">♪</span>
      <span class="music-chip-title">${esc(music.track.title)}</span>${muted ? '<span class="music-chip-muted">sessiz</span>' : ''}`;
  }

  // Çalınması gerekeni çal / durdur, saniyeyi düzelt
  function sync() {
    if (disposed) return;
    if (!music || music.paused || muted) {
      if (!audio.paused) audio.pause();
      return;
    }
    const src = API_ORIGIN + music.track.url;
    if (audio.dataset.src !== src) {
      audio.dataset.src = src;
      audio.src = src;
      audio.currentTime = expected();
    } else if (needsResync(audio.currentTime, expected())) {
      audio.currentTime = expected();
    }
    if (audio.paused) {
      // Tarayıcı dokunmadan çalmaya izin vermezse ilk dokunuşta başlar
      audio.play().catch(() => runOnNextTap(sync));
    }
  }

  function update(next) {
    music = next;
    if (music) offset = clockOffset(music.server_time);
    if (!music) {
      audio.pause();
      audio.removeAttribute('src');
      delete audio.dataset.src;
    }
    sync();
    paintChip();
    listeners.forEach((fn) => fn(music));
  }

  // Şarkı yüklenince (metadata) doğru saniyeye git
  audio.addEventListener('loadedmetadata', () => { if (music) audio.currentTime = expected(); });
  const timer = setInterval(sync, SYNC_EVERY_MS);
  const onVisible = () => { if (document.visibilityState === 'visible') sync(); };
  document.addEventListener('visibilitychange', onVisible);
  const onMusic = ({ music: next }) => update(next);
  channel.on('room:music_updated', onMusic);
  chipEl?.addEventListener('click', () => onChipClick?.());

  // Odaya girişte çalan bir şey var mı? (bağlantı kopup gelince de)
  const load = () => api.getActivities(roomId).then((a) => { if (!disposed) update(a.music || null); }).catch(() => {});
  channel.on('connection:reopened', load);
  load();

  return {
    roomId,
    get music() { return music; },
    get muted() { return muted; },
    setMuted(value) {
      muted = value;
      writeMuted(muted);
      sync();
      paintChip();
      listeners.forEach((fn) => fn(music));
    },
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    dispose() {
      disposed = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      channel.off?.('room:music_updated', onMusic);
      channel.off?.('connection:reopened', load);
      audio.pause();
      audio.removeAttribute('src');
      listeners.clear();
    },
  };
}

// "♪ şarkı" şeridine dokununca: yönetici müzik panelini açar, diğerleri müziği kendi için kapatır/açar
export function onMusicChip(player, canManage) {
  if (canManage) {
    openMusicSheet({ roomId: player.roomId, player, canManage });
    return;
  }
  player.setMuted(!player.muted);
  toast(player.muted ? 'Müzik kapalı (yalnızca sende)' : 'Müzik açık');
}

// Dosyanın süresini tarayıcıya ölçtür (sunucuda ses çözücü yok)
function measureDuration(file) {
  return new Promise((resolve, reject) => {
    const probe = new Audio();
    const url = URL.createObjectURL(file);
    const done = (fn) => (value) => { URL.revokeObjectURL(url); fn(value); };
    probe.preload = 'metadata';
    probe.onloadedmetadata = done(() => resolve(Math.round(probe.duration)));
    probe.onerror = done(() => reject(new Error('Bu dosya çalınamıyor. MP3, M4A ya da OGG seç.')));
    probe.src = url;
  });
}

// Müzik paneli. canManage: oda sahibi / yönetici (şarkı seçer, çalar, duraklatır).
// Herkes: "arka plan sesi" (müziği yalnızca kendisi için kapat).
export function openMusicSheet({ roomId, player, canManage }) {
  let tracks = [];
  let busy = false;
  const sheet = openSheet('<div class="sheet-body music-sheet"></div>', {
    className: 'sheet-dark',
    onClose: () => stop(),
  });
  const body = sheet.el.querySelector('.music-sheet');
  const stop = player.onChange(() => paint());

  function paint() {
    const { music, muted } = player;
    body.innerHTML = `
      <h2 class="sheet-title">${icon('play', 18)} Müzik</h2>
      <div class="music-now">
        ${music ? `<b>${esc(music.track.title)}</b><small>${music.paused ? 'Duraklatıldı' : 'Çalıyor'} · ${music.index + 1}/${music.playlist.length}</small>`
          : '<b>Şu an müzik çalmıyor</b>'}
      </div>
      ${music && canManage ? `
        <div class="music-controls">
          <button class="icon-btn icon-btn-glass" data-music="previous" aria-label="Önceki">${icon('chevron-left', 22)}</button>
          <button class="icon-btn icon-btn-gift" data-music="${music.paused ? 'play' : 'pause'}" aria-label="Çal/Duraklat">${icon(music.paused ? 'play' : 'pause', 22)}</button>
          <button class="icon-btn icon-btn-glass" data-music="next" aria-label="Sonraki">${icon('chevron-right', 22)}</button>
          <button class="icon-btn icon-btn-glass" data-music="stop" aria-label="Müziği kapat">${icon('stop', 20)}</button>
        </div>` : ''}
      <label class="music-toggle">
        <span><b>Arka plan sesi</b><small>Müziği yalnızca kendin için aç/kapat</small></span>
        <input type="checkbox" data-music-mute ${muted ? '' : 'checked'} />
      </label>
      ${canManage ? `
        <div class="music-list-head"><b>Şarkılarım</b>
          <label class="btn btn-sm btn-primary">${icon('plus', 14)} Şarkı ekle<input type="file" accept="audio/mpeg,audio/mp4,audio/x-m4a,audio/ogg,.mp3,.m4a,.ogg" data-music-file hidden /></label>
        </div>
        <ul class="music-list">
          ${tracks.length ? tracks.map((t) => `
            <li class="${music?.track.id === t.id ? 'is-playing' : ''}">
              <button class="music-track" data-play="${t.id}"><span>${esc(t.title)}</span><small>${formatDuration(t.duration_seconds)}</small></button>
              <button class="icon-btn" data-delete="${t.id}" aria-label="Sil">${icon('trash', 16)}</button>
            </li>`).join('') : '<li class="muted">Henüz şarkın yok. Telefonundan bir şarkı ekle.</li>'}
        </ul>
        <p class="demo-note">Dokunduğun şarkıdan başlayarak bütün şarkıların sırayla çalar. Herkes aynı anda duyar.</p>` : ''}`;
  }

  async function act(fn) {
    if (busy) return;
    busy = true;
    try { await fn(); } catch (error) { toast(error.message, 'error'); } finally { busy = false; }
  }

  body.addEventListener('click', (event) => {
    const control = event.target.closest('[data-music]');
    const playBtn = event.target.closest('[data-play]');
    const deleteBtn = event.target.closest('[data-delete]');
    if (control) {
      const action = control.dataset.music;
      act(() => (action === 'stop' ? api.stopRoomMusic(roomId) : api.controlRoomMusic(roomId, action)));
    } else if (playBtn) {
      // Seçilen şarkıdan başla, liste sırayla devam etsin
      const ids = tracks.map((t) => t.id);
      const start = ids.indexOf(Number(playBtn.dataset.play));
      act(() => api.setRoomMusic(roomId, [...ids.slice(start), ...ids.slice(0, start)]));
    } else if (deleteBtn) {
      act(async () => {
        await api.deleteTrack(Number(deleteBtn.dataset.delete));
        tracks = tracks.filter((t) => t.id !== Number(deleteBtn.dataset.delete));
        paint();
      });
    }
  });

  body.addEventListener('change', (event) => {
    if (event.target.matches('[data-music-mute]')) player.setMuted(!event.target.checked);
    if (event.target.matches('[data-music-file]')) {
      const [file] = event.target.files;
      if (!file) return;
      act(async () => {
        toast('Şarkı yükleniyor…');
        const seconds = await measureDuration(file);
        const track = await api.uploadTrack(file, file.name, seconds);
        tracks = [track, ...tracks];
        toast('Şarkı eklendi.', 'success');
        paint();
      });
    }
  });

  paint();
  if (canManage) api.listMyTracks().then((list) => { tracks = list; paint(); }).catch((e) => toast(e.message, 'error'));
  return sheet;
}

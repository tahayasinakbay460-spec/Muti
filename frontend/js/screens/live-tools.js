// "Özelleştir" paneli (canlı yayın ve sesli oda): yayının ÜSTÜNDE alttan açılan simge ızgarası (ayrı sayfa değil,
// yayın arkada akmaya devam eder). İçerik role göre değişir:
//   yayıncı   → müzik, arka plan sesi, mikrofon, kamerayı çevir, izleyiciler (yönetici yap/al, sustur, at), paylaş, bitir
//   yönetici  → müzik, arka plan sesi, yayın sesi, izleyiciler (sustur, at), paylaş, şikâyet
//   izleyici  → arka plan sesi, yayın sesi, paylaş, şikâyet
// Yetki her zaman sunucuda; burada yalnızca gösterilecek simgeler seçilir.
import { api } from '../api.js';
import { esc, avatarImg, toast, openSheet } from '../ui.js';

// state: { isOwner, isModerator, isLive, micOn, liveMuted, musicMuted, isGuest, stageCount, pkRunning }
export function liveToolItems(state) {
  const items = [];
  if (state.isModerator) items.push({ id: 'music', emoji: '🎵', label: 'Müzik' });
  items.push({ id: 'music-sound', emoji: state.musicMuted ? '🔇' : '🎶', label: state.musicMuted ? 'Müzik kapalı' : 'Müziği kapat', active: !state.musicMuted });
  if (!state.isOwner) {
    items.push({ id: 'live-sound', emoji: state.liveMuted ? '🔇' : '🔊', label: state.liveMuted ? 'Yayın sesi kapalı' : 'Yayın sesi açık', active: !state.liveMuted });
  }
  if (state.isOwner && state.isLive) {
    items.push({ id: 'guests', emoji: '➕', label: 'Konuk ekle' });
    items.push({ id: 'pk', emoji: '⚔️', label: state.pkRunning ? 'PK bitir' : 'PK başlat', active: state.pkRunning });
  }
  if ((state.isOwner && state.isLive) || state.isGuest) {
    items.push({ id: 'mic', emoji: state.micOn ? '🎤' : '🎙️', label: state.micOn ? 'Mikrofon açık' : 'Mikrofon kapalı', active: state.micOn });
    items.push({ id: 'flip', emoji: '🔄', label: 'Kamerayı çevir' });
  }
  if (state.isGuest) items.push({ id: 'leave-stage', emoji: '👋', label: 'Yayından in', danger: true });
  if (state.isModerator) items.push({ id: 'members', emoji: '👥', label: state.isOwner ? 'İzleyiciler ve yöneticiler' : 'İzleyiciler' });
  items.push({ id: 'red-packet', emoji: '🧧', label: 'Kırmızı zarf' });
  items.push({ id: 'wheel', emoji: '🎡', label: 'Şans çarkı' });
  items.push({ id: 'share', emoji: '🔗', label: 'Paylaş' });
  if (!state.isOwner) items.push({ id: 'report', emoji: '🚩', label: 'Şikâyet et' });
  if (state.isOwner && state.isLive) items.push({ id: 'end', emoji: '⏹', label: 'Yayını bitir', danger: true });
  return items;
}

// Sesli odanın simgeleri. state: { role: 'host'|'admin'|..., onSeat, micOn, musicMuted }
export function roomToolItems(state) {
  const isModerator = state.role === 'host' || state.role === 'admin';
  // Müzik eklemek/çalmak yalnızca oda sahibi ve yöneticilerin işi; diğerleri yalnızca kendi cihazında kapatır
  const items = isModerator ? [{ id: 'music', emoji: '🎵', label: 'Müzik' }] : [];
  items.push({ id: 'music-sound', emoji: state.musicMuted ? '🔇' : '🎶', label: state.musicMuted ? 'Müzik kapalı' : 'Müziği kapat', active: !state.musicMuted });
  if (state.onSeat) items.push({ id: 'mic', emoji: state.micOn ? '🎤' : '🎙️', label: state.micOn ? 'Mikrofon açık' : 'Mikrofon kapalı', active: state.micOn });
  items.push({ id: 'members', emoji: '👥', label: isModerator ? 'Odadakiler ve yöneticiler' : 'Odadakiler' });
  items.push({ id: 'activities', emoji: '🎉', label: isModerator ? 'PK · Video · Karaoke' : 'Etkinlikler' });
  items.push({ id: 'red-packet', emoji: '🧧', label: 'Kırmızı zarf' });
  items.push({ id: 'wheel', emoji: '🎡', label: 'Şans çarkı' });
  items.push({ id: 'game', emoji: '🎮', label: 'Oyunlar' });
  items.push({ id: 'share', emoji: '🔗', label: 'Paylaş' });
  if (isModerator) items.push({ id: 'settings', emoji: '⚙️', label: 'Oda ayarları' });
  if (state.role === 'host') items.push({ id: 'close-room', emoji: '🔒', label: 'Odayı kapat', danger: true });
  else items.push({ id: 'report', emoji: '🚩', label: 'Şikâyet et' });
  return items;
}

export function openLiveTools(state, onAction) {
  return openToolGrid(liveToolItems(state), onAction);
}

export function openToolGrid(items, onAction) {
  const sheet = openSheet(`
    <div class="sheet-body">
      <h2 class="sheet-title">Özelleştir</h2>
      <div class="tool-grid">
        ${items.map((item) => `
          <button class="tool ${item.active ? 'is-active' : ''} ${item.danger ? 'is-danger' : ''}" data-tool="${item.id}">
            <span class="tool-icon">${item.emoji}</span><small>${esc(item.label)}</small>
          </button>`).join('')}
      </div>
    </div>`, { className: 'sheet-dark' });
  sheet.el.addEventListener('click', (event) => {
    const tool = event.target.closest('[data-tool]');
    if (!tool) return;
    sheet.close();
    onAction(tool.dataset.tool);
  });
  return sheet;
}

// İzleyici listesi: yayıncı yönetici yapar/alır; yayıncı ve yöneticiler sohbette susturur ya da atar.
export function openLiveMembersSheet({ room, me, isOwner }) {
  const sheet = openSheet('<div class="sheet-body"><h2 class="sheet-title">İzleyiciler</h2><ul class="live-members"><li class="muted">Yükleniyor…</li></ul></div>',
    { className: 'sheet-dark' });
  const list = sheet.el.querySelector('.live-members');

  async function load() {
    const members = (await api.listRoomMembers(room.id)).filter((m) => m.user.id !== me.id && m.user.id !== room.host_id);
    list.innerHTML = members.length ? members.map(({ user, role, chat_muted_seconds: muted }) => `
      <li data-user="${user.id}">
        ${avatarImg(user, 'avatar-sm')}
        <span class="live-member-name"><b>${esc(user.display_name)}</b>${role === 'admin' ? '<small>Yönetici</small>' : ''}${muted ? '<small>Susturuldu</small>' : ''}</span>
        <span class="live-member-actions">
          ${isOwner ? `<button class="btn btn-sm btn-soft" data-member="${role === 'admin' ? 'unadmin' : 'admin'}">${role === 'admin' ? 'Yöneticiliği al' : 'Yönetici yap'}</button>` : ''}
          <button class="btn btn-sm btn-soft" data-member="${muted ? 'unmute' : 'mute'}">${muted ? 'Sesini aç' : 'Sustur'}</button>
          <button class="btn btn-sm btn-danger" data-member="kick">At</button>
        </span>
      </li>`).join('') : '<li class="muted">Şu an başka izleyici yok.</li>';
  }

  list.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-member]');
    if (!button) return;
    const userId = Number(button.closest('[data-user]').dataset.user);
    const action = button.dataset.member;
    button.disabled = true;
    try {
      if (action === 'admin' || action === 'unadmin') await api.setRoomRole(room.id, userId, action === 'admin' ? 'admin' : 'listener');
      else if (action === 'mute') await api.setChatMute(room.id, userId, 30);
      else if (action === 'unmute') await api.setChatMute(room.id, userId, null);
      else await api.kickFromRoom(room.id, userId);
      toast({ admin: 'Yönetici yapıldı', unadmin: 'Yöneticiliği alındı', mute: 'Sohbette 30 dk susturuldu', unmute: 'Susturma kaldırıldı', kick: 'Yayından atıldı' }[action], 'success');
      await load();
    } catch (error) {
      button.disabled = false;
      toast(error.message, 'error');
    }
  });

  load().catch((error) => { list.innerHTML = `<li class="muted">${esc(error.message)}</li>`; });
  return sheet;
}


// Yayıncının konuk paneli: sahnedekiler (indir) ve izleyiciler (davet et). En fazla 6 kişi (sunucu da denetler).
export function openLiveGuestsSheet({ room, me, getStage, people }) {
  const sheet = openSheet('<div class="sheet-body"><h2 class="sheet-title">Konuklar</h2><p class="muted live-guests-note">Yayına en fazla 6 kişi çıkabilir. PK için 2, 4 ya da 6 kişi gerekir.</p><ul class="live-members"><li class="muted">Yükleniyor…</li></ul></div>',
    { className: 'sheet-dark' });
  const list = sheet.el.querySelector('.live-members');
  const invited = new Set();

  async function load() {
    const stage = getStage();
    const guests = stage.filter((id) => id !== me.id);
    const viewers = (await api.listRoomMembers(room.id)).filter((m) => !stage.includes(m.user.id));
    viewers.forEach((m) => people.set(m.user.id, m.user));
    list.innerHTML = `
      ${guests.map((id) => `
        <li data-user="${id}">
          ${avatarImg(people.get(id) || {}, 'avatar-sm')}
          <span class="live-member-name"><b>${esc(people.get(id)?.display_name || '')}</b><small>Yayında</small></span>
          <button class="btn btn-sm btn-danger" data-guest="remove">İndir</button>
        </li>`).join('')}
      ${viewers.map(({ user }) => `
        <li data-user="${user.id}">
          ${avatarImg(user, 'avatar-sm')}
          <span class="live-member-name"><b>${esc(user.display_name)}</b></span>
          <button class="btn btn-sm ${invited.has(user.id) ? 'btn-soft' : 'btn-primary'}" data-guest="invite" ${invited.has(user.id) ? 'disabled' : ''}>${invited.has(user.id) ? 'Davet edildi' : 'Davet et'}</button>
        </li>`).join('')}
      ${!guests.length && !viewers.length ? '<li class="muted">Şu an yayında izleyici yok.</li>' : ''}`;
  }

  list.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-guest]');
    if (!button) return;
    const userId = Number(button.closest('[data-user]').dataset.user);
    button.disabled = true;
    try {
      if (button.dataset.guest === 'invite') {
        await api.inviteLiveGuest(room.id, userId);
        invited.add(userId);
        toast('Davet gönderildi. Kabul edince yayına çıkar.', 'success');
      } else {
        await api.removeLiveGuest(room.id, userId);
        toast('Konuk yayından indirildi.');
      }
      await load();
    } catch (error) {
      button.disabled = false;
      toast(error.message, 'error');
    }
  });

  load().catch((error) => { list.innerHTML = `<li class="muted">${esc(error.message)}</li>`; });
  return sheet;
}

// PK: başlat (süre seç) ya da süren PK'yi bitir. Takımlar sahne sırasına göre: ilk yarı kırmızı, ikinci yarı mavi.
export function openPkSheet({ room, stageCount, running }) {
  if (running) {
    const sheet = openSheet(`
      <div class="sheet-body">
        <h2>PK'yi bitir?</h2>
        <p class="muted">Sonuç şu anki puanlara göre belirlenir.</p>
        <button class="btn btn-danger btn-block" data-stop>PK'yi bitir</button>
        <button class="btn btn-soft btn-block" data-close>Devam etsin</button>
      </div>`, { className: 'sheet-dark' });
    sheet.el.querySelector('[data-stop]').addEventListener('click', () => {
      sheet.close();
      api.stopPk(room.id).catch((error) => toast(error.message, 'error'));
    });
    return sheet;
  }
  if (stageCount < 2 || stageCount % 2) {
    toast(stageCount < 2 ? 'PK için önce yayına konuk ekle (2, 4 ya da 6 kişi).' : 'PK için yayında çift sayıda kişi olmalı (2, 4 ya da 6).');
    return null;
  }
  const half = stageCount / 2;
  const sheet = openSheet(`
    <div class="sheet-body">
      <h2>PK başlat · ${half} vs ${half}</h2>
      <p class="muted">Yayındakilerin ilk yarısı kırmızı, ikinci yarısı mavi takım. Süre sonunda en çok hediye alan takım kazanır.</p>
      <div class="pk-minutes">
        ${[1, 3, 5, 10].map((m) => `<button class="btn btn-soft" data-minutes="${m}">${m} dk</button>`).join('')}
      </div>
    </div>`, { className: 'sheet-dark' });
  sheet.el.addEventListener('click', (event) => {
    const button = event.target.closest('[data-minutes]');
    if (!button) return;
    sheet.close();
    api.startPk(room.id, Number(button.dataset.minutes)).catch((error) => toast(error.message, 'error'));
  });
  return sheet;
}

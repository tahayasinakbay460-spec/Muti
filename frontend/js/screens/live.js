// Tam ekran kameralı canlı yayın (#/live/:id) — Bigo / TikTok canlısı gibi.
// Yayıncının yüzü bütün ekranı kaplar; üstte yayıncı + izleyici sayısı, altta yarı saydam sohbet,
// mesaj kutusu ve hediye tuşu. Koltuk yok.
//
// Sohbet, hediye ve izleyici sayısı oda kanalından (WebSocket) gelir; ses + görüntü ayrı bir
// bağlantıdır (js/voice/live-video.js). "Şu an yayında mı?" bilgisinin sahibi sunucu
// (`room:camera_updated`); ekran yalnızca ona göre bağlanıp kopar.
import { api } from '../api.js';
import { connectRoom } from '../realtime.js';
import { connectLiveVideo, startPreview } from '../voice/live-video.js';
import { openGiftSheet } from './gift-sheet.js';
import { openReportSheet } from './report.js';
import { esc, icon, avatarImg, formatCoins, formatCount, toast, openSheet, goBack, userName } from '../ui.js';
import { createMusicPlayer, openMusicSheet, onMusicChip } from '../music.js';
import { openShareSheet } from '../share-sheet.js';
import { openLiveTools, openLiveMembersSheet, openLiveGuestsSheet, openPkSheet } from './live-tools.js';
import { onInbox } from '../inbox.js';
import { mountRedPackets, openRedPacketSheet } from '../red-packets.js';
import { openWheelSheet } from '../wheel.js';
import { createFxPlayer, preloadAnimations, FX_PRIORITY } from '../fx/player.js';

const MAX_CHAT_LINES = 40;
const END_REASONS = {
  stopped: 'Yayın bitti.',
  left: 'Yayıncı yayından ayrıldı.',
  moderator: 'Yayın kapatıldı.',
  staff: 'Yayın kurallara aykırı bulunduğu için kapatıldı.',
};

// Arka planda açık kalan yayının app.js ile bağı (sesli odadaki roomSession gibi).
// exit: yayından tamamen çık (app.js doldurur); getRoom: sağ alttaki kısayolun fotoğrafı/adı için.
export const liveSession = { exit: () => {}, getRoom: () => null };

export async function renderLive(root, { params }) {
  const [room, me, gifts] = await Promise.all([api.getRoom(params[0]), api.getMe(), api.listGifts()]);
  // Sesli oda bağlantısıyla gelindiyse doğru ekrana geç
  if (room.kind !== 'live') {
    location.replace(`#/room/${room.id}`);
    return () => {};
  }
  liveSession.getRoom = () => room;
  const isOwner = room.host_id === me.id;
  const host = room.host;
  let liveUserId = room.camera_user_id ?? null;
  let joined = false;          // sunucu bizi yayın odasına ekledi mi (bağlanmadan önce şart)
  let media = null;            // ses + görüntü bağlantısı
  let connecting = null;
  let preview = null;          // yayıncının yayın öncesi önizlemesi
  let micOn = true;
  let liveMuted = false;       // izleyici yayının sesini kendi cihazında kapattı mı
  let adminIds = room.admin_ids || [];
  const isModerator = () => isOwner || adminIds.includes(me.id);
  // Çok kişilik yayın: sahnede yayıncı + konuklar (sunucu söyler). PK'de ilk yarı kırmızı, ikinci yarı mavi.
  let guests = [];
  let pk = null;
  let pkTimer = null;
  const people = new Map([[host.id, host], [me.id, me]]);   // id → kullanıcı (kutu adları, hediye alıcıları)
  const stage = () => (liveUserId ? [liveUserId, ...guests] : []);
  const onStage = () => stage().includes(me.id);
  let disposed = false;
  let startedAt = null;
  let giftCoins = 0;           // bu yayında yayıncıya gelen hediyelerin coin değeri (özet için)
  const seenMessages = new Set();
  const channel = connectRoom(room);

  root.innerHTML = `
    <div class="live">
      <div class="live-screen" id="live-screen"></div>
      <div class="live-shade"></div>

      <header class="live-top">
        <div class="live-host">
          ${avatarImg(host, 'avatar-sm')}
          <span><b>${esc(host.display_name)}</b><small id="live-title">${esc(room.title)}</small></span>
          ${isOwner ? '' : `<button class="btn btn-sm ${host.is_following ? 'btn-glass' : 'btn-primary'}" data-action="follow">${host.is_following ? 'Takipte' : 'Takip et'}</button>`}
        </div>
        <span class="live-viewers">${icon('users', 14)} <b id="viewer-count">${formatCount(room.listener_count)}</b></span>
        <button class="icon-btn icon-btn-glass" data-action="minimize" aria-label="Küçült">${icon('chevron-down', 20)}</button>
        <button class="icon-btn icon-btn-glass" data-action="close" aria-label="Çık">${icon('close', 20)}</button>
      </header>
      <span class="live-badge" id="live-badge" hidden>● CANLI</span>
      <div class="live-pk" id="live-pk" hidden></div>
      <div class="red-packet-stack live-red-packets" id="red-packets" hidden></div>
      <button type="button" class="music-chip live-music-chip" id="music-chip" hidden></button>

      <div class="live-overlay" id="live-overlay" hidden></div>
      <button class="btn btn-sm btn-glass live-unmute" id="unmute" hidden>🔊 Sesi aç</button>
      <div class="live-gift-stage" id="gift-stage"></div>
      <div class="fx-stage" id="fx-stage"></div>

      <div class="live-bottom">
        <div class="live-chat" id="chat"></div>
        <form class="live-bar" id="live-bar">
          <input name="text" placeholder="Bir şey yaz..." autocomplete="off" maxlength="200" />
          <button type="button" class="icon-btn icon-btn-glass" data-action="tools" aria-label="Özelleştir">${icon('grid', 20)}</button>
          ${isOwner
            ? '<button type="button" class="btn btn-sm btn-danger" data-action="end" id="end-btn" hidden>Bitir</button>'
            : `<button type="button" class="icon-btn icon-btn-gift" data-action="gift" aria-label="Hediye gönder">${icon('gift', 20)}</button>`}
        </form>
      </div>
    </div>`;

  const screenEl = root.querySelector('#live-screen');
  const overlayEl = root.querySelector('#live-overlay');
  const chatEl = root.querySelector('#chat');
  const giftStageEl = root.querySelector('#gift-stage');
  // Panelden bağlanan hediye / giriş animasyonları (bkz. js/fx/player.js)
  const fx = createFxPlayer(root.querySelector('#fx-stage'));
  preloadAnimations(gifts.map((g) => g.animation));
  const unmuteBtn = root.querySelector('#unmute');

  // ─── SOHBET ────────────────────────────────────────────────────────────────
  function addLine(html) {
    chatEl.insertAdjacentHTML('beforeend', `<div class="live-line">${html}</div>`);
    while (chatEl.children.length > MAX_CHAT_LINES) chatEl.firstElementChild.remove();
    chatEl.scrollTop = chatEl.scrollHeight;
  }

  function addMessage({ id, user, text }) {
    if (seenMessages.has(id)) return;
    seenMessages.add(id);
    addLine(`<b>${userName(user)}${user.id === host.id ? ' <span class="mini-role mini-role-host">Yayıncı</span>' : ''}</b> ${esc(text)}`);
  }

  // ─── HEDİYE ────────────────────────────────────────────────────────────────
  function showGift({ sender, receiver, gift, quantity }) {
    if (receiver.id === host.id) giftCoins += gift.price * quantity;
    addLine(`🎁 <b>${esc(sender.display_name)}</b> ${gift.emoji} ${esc(gift.name)} x${quantity} gönderdi`);
    const el = document.createElement('div');
    el.className = `live-gift ${gift.price * quantity >= 1000 ? 'is-big' : ''}`;
    el.innerHTML = `<i>${gift.emoji}</i><span><b>${esc(sender.display_name)}</b><small>${esc(gift.name)} x${quantity}</small></span>`;
    giftStageEl.append(el);
    setTimeout(() => el.remove(), 3200);
    if (gift.animation) {
      fx.enqueue({
        priority: gift.price * quantity >= 1000 ? FX_PRIORITY.big : FX_PRIORITY.medium,
        mine: sender.id === me.id,
        animation: gift.animation,
        caption: `<b>${esc(sender.display_name)}</b> → <b>${esc(receiver.display_name)}</b> ${gift.emoji} ${esc(gift.name)} x${quantity}`,
      });
    }
  }

  // Giriş efektine animasyon bağlıysa yayında da oynar (CSS şeridi yayında yok, yalnızca sohbet satırı)
  function onUserJoined({ user }) {
    addLine(`<span class="live-join">${esc(user.display_name)} yayına katıldı</span>`);
    const animation = user.entry_effect?.animation;
    if (animation) {
      fx.enqueue({
        priority: FX_PRIORITY.entry, mine: user.id === me.id, animation,
        caption: `<span class="fx-entry">${avatarImg(user, 'avatar-sm')}<b>${userName(user)}</b> geldi!</span>`,
      });
    }
  }

  function sendGiftSheet() {
    if (!liveUserId) return toast('Yayın şu an kapalı.');
    openGiftSheet({
      gifts, balance: me.coin_balance,
      // Çok kişilik yayında hediye sahnedeki herkese gönderilebilir (PK'de puan alıcının takımına yazılır)
      receivers: stage().filter((id) => id !== me.id).map((id) => people.get(id)).filter(Boolean),
      preselectedReceiverId: host.id === me.id ? undefined : host.id,
      async send({ giftId, quantity, receiverId }) {
        const result = await api.sendGift({ room_id: room.id, receiver_id: receiverId || host.id, gift_id: giftId, quantity });
        me.coin_balance = result.coin_balance;
        // Animasyonu odaya sunucu yayınlar (`gift:sent`); büyük hediyede panel kapansın ki görünsün
        return { ...result, closeSheet: result.gift.price * quantity >= 1000 };
      },
    });
  }

  // ─── SES + GÖRÜNTÜ ─────────────────────────────────────────────────────────
  function closeMedia() {
    media?.close();
    media = null;
    screenEl.replaceChildren();
  }

  function stopPreview() {
    preview?.stop();
    preview = null;
  }

  async function connect() {
    if (!joined || !liveUserId || media || connecting) return;
    stopPreview();
    const forUser = liveUserId;
    connecting = (async () => {
      try {
        const info = await api.getCameraJoin(room.id);
        if (disposed || forUser !== liveUserId) return;
        const next = await connectLiveVideo({
          info, me, stageEl: screenEl, channel, stageIds: stage(),
          refreshInfo: () => api.getCameraJoin(room.id),
          onError: (message) => toast(message, 'error'),
          onNeedsTap: (resume) => {
            unmuteBtn.hidden = false;
            unmuteBtn.onclick = () => { unmuteBtn.hidden = true; resume?.(); };
          },
        });
        if (disposed || forUser !== liveUserId) return next.close();
        media = next;
        if (liveMuted) media.setOutputMuted?.(true);
        await media.setStage?.(stage());   // bağlanırken sahne değişmiş olabilir
        paintTiles();
      } catch (error) {
        if (disposed) return;
        toast(error.message, 'error');
        // Yayıncının kamerası açılamadıysa yayını kapat: izleyiciler boş ekrana bakmasın
        if (isOwner) api.stopCamera(room.id).catch(() => {});
        // Konuğun kamerası açılamadıysa sahneden insin (boş kutu kalmasın)
        else if (onStage()) api.removeLiveGuest(room.id, me.id).catch(() => {});
      } finally {
        connecting = null;
      }
    })();
    await connecting;
  }

  // ─── EKRAN DURUMU ──────────────────────────────────────────────────────────
  function renderState(reason = '') {
    const live = Boolean(liveUserId);
    root.querySelector('#live-badge').hidden = !live;
    if (isOwner) {
      root.querySelector('#end-btn').hidden = !live;
    }
    if (live) {
      overlayEl.hidden = true;
      return;
    }
    overlayEl.hidden = false;
    if (isOwner) {
      // Yayın öncesi: kendini önizle, başlığı yaz, yayına çık
      overlayEl.innerHTML = `
        <div class="live-start">
          ${reason ? `<p class="live-end-note">${esc(END_REASONS[reason] || 'Yayın bitti.')}</p>` : ''}
          <input class="live-title-input" id="title-input" maxlength="60" value="${esc(room.title)}" placeholder="Yayın başlığı" />
          <button class="btn btn-primary btn-block" data-action="go-live">🎥 Yayını başlat</button>
          <small>Yüzün ve sesin bu odadaki herkese gider. Kurallara aykırı yayın anında kapatılır.</small>
        </div>`;
      if (!preview) {
        startPreview(screenEl).then((p) => {
          if (disposed || liveUserId) return p.stop();
          preview = p;
        }).catch((error) => toast(error.message, 'error'));
      }
    } else {
      overlayEl.innerHTML = `
        <div class="live-offline">
          ${avatarImg(host, 'avatar-xl')}
          <b>${esc(host.display_name)}</b>
          <p>${esc(reason ? END_REASONS[reason] || 'Yayın bitti.' : 'Şu an yayında değil.')}</p>
          <p class="demo-note">Takip edersen yayına başlayınca bildirim gelir.</p>
          <a class="btn btn-soft" href="#/rooms?tab=live">Diğer yayınlar</a>
        </div>`;
    }
  }

  function apply(nextUserId, reason = '', nextGuests = []) {
    const wasLive = Boolean(liveUserId);
    const wasOnStage = onStage();
    liveUserId = nextUserId;
    guests = nextUserId ? nextGuests : [];
    loadPeople(guests);
    // Sahneye çıktım ya da indim: görüntü kanalına farklı izinle (gönderen / izleyen) yeniden bağlan
    if (media && wasOnStage !== onStage()) {
      closeMedia();
      if (onStage() && !isOwner) toast('Yayına katıldın. Kameran ve mikrofonun açık.', 'success');
      else if (wasOnStage && !isOwner) toast('Yayından indin.');
    } else {
      media?.setStage?.(stage()).then(paintTiles);
    }
    if (liveUserId && !startedAt) startedAt = Date.now();
    if (!liveUserId) {
      closeMedia();
      if (wasLive && isOwner && reason) showSummary(reason);
    }
    renderState(reason);
    if (liveUserId) connect();
  }

  // Sahnedekilerin adı (kutunun altında) ve PK takım rengi
  function loadPeople(ids) {
    ids.filter((id) => !people.has(id)).forEach((id) => {
      api.getUser(id).then((user) => { people.set(id, user); paintTiles(); }).catch(() => {});
    });
  }

  function paintTiles() {
    const multi = stage().length > 1;
    screenEl.querySelectorAll('.live-tile').forEach((tile) => {
      const uid = Number(tile.dataset.uid);
      tile.classList.toggle('team-red', Boolean(pk?.status === 'running' && pk.red_users.includes(uid)));
      tile.classList.toggle('team-blue', Boolean(pk?.status === 'running' && pk.blue_users.includes(uid)));
      let label = tile.querySelector('.live-tile-name');
      if (!multi) {
        label?.remove();
        return;
      }
      if (!label) {
        label = document.createElement('span');
        label.className = 'live-tile-name';
        tile.append(label);
      }
      label.textContent = people.get(uid)?.display_name || '';
    });
  }

  // PK çubuğu: kırmızı / mavi puan, kalan süre; bitince kazanan birkaç saniye görünür
  function paintPk() {
    const el = root.querySelector('#live-pk');
    clearInterval(pkTimer);
    if (!pk || !pk.red_users?.length) {
      el.hidden = true;
      paintTiles();
      return;
    }
    const total = pk.red + pk.blue;
    const redShare = total ? Math.round((pk.red / total) * 100) : 50;
    const paint = () => {
      const left = Math.max(0, Math.round((new Date(pk.ends_at) - Date.now()) / 1000));
      const status = pk.status === 'running'
        ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`
        : { red: '🏆 Kırmızı kazandı', blue: '🏆 Mavi kazandı', draw: 'Berabere' }[pk.winner];
      el.innerHTML = `
        <div class="live-pk-bar"><i style="width:${redShare}%"></i></div>
        <div class="live-pk-scores"><b class="pk-red">${formatCoins(pk.red)}</b><span>PK ${esc(status)}</span><b class="pk-blue">${formatCoins(pk.blue)}</b></div>`;
    };
    el.hidden = false;
    paint();
    if (pk.status === 'running') pkTimer = setInterval(paint, 1000);
    else {
      const ended = pk;
      setTimeout(() => {
        if (pk === ended) {
          pk = null;
          paintPk();
        }
      }, 8000);
    }
    paintTiles();
  }

  // Sunucudaki güncel durum (girişte ve bağlantı koptu-geldi): yayın, konuklar, PK
  async function refreshFromServer() {
    const activities = await api.getActivities(room.id).catch(() => null);
    if (!activities || disposed) return;
    pk = activities.pk;
    paintPk();
    apply(activities.camera?.user_id ?? null, activities.camera ? '' : 'stopped', activities.camera?.guests || []);
  }

  // Yayıncı yayını bitirince kısa özet
  function showSummary(reason) {
    const minutes = startedAt ? Math.max(1, Math.round((Date.now() - startedAt) / 60000)) : 0;
    startedAt = null;
    const sheet = openSheet(`
      <div class="sheet-body live-summary">
        <h2>${esc(END_REASONS[reason] || 'Yayın bitti.')}</h2>
        <div class="income-stats">
          <div><b>${minutes} dk</b><small>Süre</small></div>
          <div><b>${formatCoins(giftCoins)}</b><small>Hediye (coin)</small></div>
        </div>
        <a class="btn btn-primary btn-block" href="#/wallet?tab=income" data-close>Kazancıma bak</a>
        <button class="btn btn-soft btn-block" data-close>Kapat</button>
      </div>`, { className: 'sheet-dark' });
    giftCoins = 0;
    return sheet;
  }

  async function goLive() {
    const title = root.querySelector('#title-input')?.value.trim();
    const button = overlayEl.querySelector('[data-action="go-live"]');
    if (button) button.disabled = true;
    try {
      if (title && title !== room.title) {
        room.title = (await api.openMyStream(title)).title;
        root.querySelector('#live-title').textContent = room.title;
      }
      if (!joined) throw new Error('Bağlanıyor, birkaç saniye sonra tekrar dene.');
      apply((await api.startCamera(room.id)).user_id);
    } catch (error) {
      toast(error.message, 'error');
      if (button) button.disabled = false;
    }
  }

  function confirmEnd() {
    const sheet = openSheet(`
      <div class="sheet-body">
        <h2>Yayını bitir?</h2>
        <button class="btn btn-danger btn-block" data-confirm>Bitir</button>
        <button class="btn btn-soft btn-block" data-close>Devam et</button>
      </div>`, { className: 'sheet-dark' });
    sheet.el.querySelector('[data-confirm]').addEventListener('click', async () => {
      sheet.close();
      try {
        await api.stopCamera(room.id);
        apply(null, 'stopped');
      } catch (error) {
        toast(error.message, 'error');
      }
    });
  }

  // ─── ÖZELLEŞTİR PANELİ ───────────────────────────────────────────────────────
  function openTools() {
    openLiveTools({
      isOwner, isModerator: isModerator(), isLive: Boolean(liveUserId), micOn, liveMuted, musicMuted: music.muted,
      isGuest: onStage() && !isOwner, stageCount: stage().length, pkRunning: pk?.status === 'running',
    }, async (tool) => {
      if (tool === 'music') openMusicSheet({ roomId: room.id, player: music, canManage: isModerator() });
      else if (tool === 'music-sound') {
        music.setMuted(!music.muted);
        toast(music.muted ? 'Arka plan sesi kapalı' : 'Arka plan sesi açık');
      } else if (tool === 'live-sound') {
        liveMuted = !liveMuted;
        media?.setOutputMuted?.(liveMuted);
        toast(liveMuted ? 'Yayının sesi kapalı' : 'Yayının sesi açık');
      } else if (tool === 'mic') {
        micOn = !micOn;
        await media?.setMicEnabled?.(micOn);
        toast(micOn ? 'Mikrofon açık' : 'Mikrofon kapalı');
      } else if (tool === 'flip') media?.switchCamera?.();
      else if (tool === 'members') openLiveMembersSheet({ room, me, isOwner });
      else if (tool === 'guests') openLiveGuestsSheet({ room, me, getStage: stage, people });
      else if (tool === 'pk') openPkSheet({ room, stageCount: stage().length, running: pk?.status === 'running' });
      else if (tool === 'leave-stage') {
        api.removeLiveGuest(room.id, me.id).catch((error) => toast(error.message, 'error'));
      }
      else if (tool === 'share') openShareSheet({ kind: 'live', room });
      else if (tool === 'red-packet') openRedPacketSheet({ roomId: room.id, me });
      else if (tool === 'wheel') openWheelSheet({ me });
      else if (tool === 'report') openReportSheet('room', room.id, room.title);
      else if (tool === 'end') confirmEnd();
    });
  }

  function leave() {
    if (isOwner && liveUserId) return confirmEnd();
    liveSession.exit();
  }

  // ─── OLAYLAR ───────────────────────────────────────────────────────────────
  root.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const { action } = button.dataset;
    if (action === 'close') leave();
    else if (action === 'tools') openTools();
    // Küçült: yayın arka planda sürer (izleyici izler, yayıncı yayında kalır), önceki sayfaya dönülür
    else if (action === 'minimize') goBack('#/rooms?tab=live');
    else if (action === 'gift') sendGiftSheet();
    else if (action === 'go-live') goLive();
    else if (action === 'end') confirmEnd();
    else if (action === 'follow') {
      button.disabled = true;
      try {
        const { is_following: following } = await api.toggleFollow(host.id);
        button.textContent = following ? 'Takipte' : 'Takip et';
        button.classList.toggle('btn-primary', !following);
        button.classList.toggle('btn-glass', following);
      } catch (error) {
        toast(error.message, 'error');
      } finally {
        button.disabled = false;
      }
    }
  });

  root.querySelector('#live-bar').addEventListener('submit', (event) => {
    event.preventDefault();
    const input = event.target.elements.text;
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    channel.send('chat:message', { text });
  });

  let closedByServer = false;
  function exit(message) {
    if (closedByServer) return;
    closedByServer = true;
    if (message) toast(message, 'error');
    liveSession.exit();
  }

  channel
    .on('chat:history', ({ messages }) => {
      messages.forEach(addMessage);
      // Sunucu bizi odaya ekledikten sonra bunu gönderir; görüntü izni de odada olmayı şart koşuyor
      if (!joined) {
        joined = true;
        refreshFromServer();
      }
    })
    .on('chat:message', addMessage)
    .on('gift:sent', showGift)
    .on('room:user_joined', onUserJoined)
    .on('room:listener_count', ({ listener_count: count }) => {
      root.querySelector('#viewer-count').textContent = formatCount(count);
    })
    .on('room:roles_updated', ({ admin_ids: ids }) => { adminIds = ids; })
    .on('room:camera_updated', ({ camera, reason }) => apply(camera?.user_id ?? null, camera ? '' : reason, camera?.guests || []))
    .on('room:pk_updated', ({ pk: next }) => {
      pk = next;
      paintPk();
    })
    .on('room:closed', () => exit('Yayın kapatıldı.'))
    .on('connection:reopened', async () => {
      // Bağlantı koptu-geldi: arada yayın başlamış ya da bitmiş olabilir
      await refreshFromServer();
    })
    .on('error', ({ code, detail }) => {
      if (code === 'room_banned' || code === 'session_replaced') exit(detail);
      else toast(detail, 'error');
    });

  // Yayıncının daveti (kişiye özel kanaldan): kabul edince sahneye çıkılır
  const stopInvites = onInbox('live:guest_invite', ({ room_id: roomId, from }) => {
    if (roomId !== room.id || disposed) return;
    const sheet = openSheet(`
      <div class="sheet-body live-invite">
        ${avatarImg(from, 'avatar-xl')}
        <h2>${esc(from.display_name)} seni yayına davet ediyor</h2>
        <p class="muted">Katılırsan kameran ve mikrofonun açılır, yayındaki herkes seni görür.</p>
        <button class="btn btn-primary btn-block" data-accept>🎥 Yayına katıl</button>
        <button class="btn btn-soft btn-block" data-close>Şimdi değil</button>
      </div>`, { className: 'sheet-dark' });
    sheet.el.querySelector('[data-accept]').addEventListener('click', async () => {
      sheet.close();
      try {
        await api.acceptLiveInvite(room.id);   // sahne değişikliği `room:camera_updated` ile gelir
      } catch (error) {
        toast(error.message, 'error');
      }
    });
  });

  // Yayın müziği: her cihaz kendisi çalar, sunucu saniyeyi söyler (bkz. music.js)
  const music = createMusicPlayer({
    roomId: room.id, channel, chipEl: root.querySelector('#music-chip'),
    onChipClick: () => onMusicChip(music, isModerator()),
  });

  const redPackets = mountRedPackets({
    roomId: room.id, channel, stackEl: root.querySelector('#red-packets'), me,
    addLine: (html) => addLine(`<span class="live-join">${html}</span>`),
  });

  renderState();

  return () => {
    disposed = true;
    fx.destroy();
    music.dispose();
    redPackets.dispose();
    stopInvites();
    clearInterval(pkTimer);
    stopPreview();
    closeMedia();
    channel.close();
  };
}

// Sesli oda: koltuklar, canlı sohbet, hediye paneli ve oda içi oyun
import { api } from '../api.js';
import { connectRoom } from '../realtime.js';
import { joinVoice } from '../voice/index.js';
import { openReportSheet } from './report.js';
import { mountRoomActivities } from './room-activities.js';
import { openGiftSheet as openGiftPicker } from './gift-sheet.js';
import { CATEGORY_LABELS } from '../config.js';
import { esc, icon, avatarImg, framedAvatar, formatCoins, vipBadge, levelBadge, levelChip, vipChip, toast, openSheet, joinParts, goBack, userName } from '../ui.js';
import { photoUploadField, uploadPhoto } from '../photo-upload.js';
import { createMusicPlayer, openMusicSheet, onMusicChip } from '../music.js';
import { openShareSheet } from '../share-sheet.js';
import { openToolGrid, roomToolItems } from './live-tools.js';
import { mountRedPackets, openRedPacketSheet } from '../red-packets.js';
import { openWheelSheet } from '../wheel.js';
import { createFxPlayer, preloadAnimations, FX_PRIORITY } from '../fx/player.js';

const MAX_CHAT_LINES = 60;
const DICE_FACES = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
const DICE_SPIN_MS = 900;
const DICE_COOLDOWN_MS = 1600;
const ROULETTE_COLORS = [
  { id: 'red', label: 'Kırmızı', hint: '18 sayı' },
  { id: 'black', label: 'Siyah', hint: '18 sayı' },
  { id: 'green', label: 'Yeşil', hint: 'yalnızca 0' },
];
const COLOR_LABELS = { red: 'Kırmızı', black: 'Siyah', green: 'Yeşil' };
// Hediyenin toplam değerine (fiyat × adet) göre animasyon büyüklüğü
const GIFT_MEDIUM_FROM = 99;
const GIFT_BIG_FROM = 999;
const GIFT_COMBO_MS = 4000;
const CONFETTI_COLORS = ['#ff4d9d', '#ffc53d', '#8b5cff', '#2ee6a6', '#3d8bff'];
// Şanslı hediyede bu çarpan ve üstü odada büyük duyuruyla gösterilir
const LUCKY_BIG_MULTIPLIER = 10;
const ENTRY_EFFECT_MS = 3200;
const ROLE_RANK = { host: 4, admin: 3, vip: 2, listener: 1 };
const ROLE_LABELS = { host: 'Oda Sahibi', admin: 'Yönetici', vip: 'VIP' };
const CHAT_MUTE_OPTIONS = [
  { minutes: 5, label: '5 dakika' },
  { minutes: 30, label: '30 dakika' },
  { minutes: 60, label: '1 saat' },
  { minutes: 1440, label: '24 saat' },
];

// Oda ekranı ile app.js arasındaki bağlantı. Oda başka sayfaya geçince kapanmaz; gerçekten
// çıkmak için exit çağrılır (app.js doldurur). getRoom arka plan düğmesine güncel odayı verir.
// Hazır oda temaları (backend room_service.ROOM_THEMES ile aynı kimlikler). Hareketsizler VIP 2+, hareketliler VIP 3+.
// Fotoğraf temaları herkese açık (vip: 0; Poly Haven CC0, assets/room-themes/CREDITS.md); teması olmayan oda Samanyolu'nu gösterir.
const ROOM_THEMES = [
  { id: 'milkyway', name: 'Samanyolu', vip: 0, photo: true },
  { id: 'sunset', name: 'Kızıl Gün Batımı', vip: 0, photo: true },
  { id: 'dawn', name: 'Şafak', vip: 0, photo: true },
  { id: 'sea', name: 'Deniz Kıyısı', vip: 0, photo: true },
  { id: 'aurora', name: 'Kuzey Işıkları', vip: 2 },
  { id: 'city', name: 'Gece Şehri', vip: 2 },
  { id: 'beach', name: 'Gün Batımı Sahili', vip: 2 },
  { id: 'galaxy', name: 'Galaksi', vip: 3, animated: true },
  { id: 'neon', name: 'Neon Kulüp', vip: 3, animated: true },
  { id: 'rain', name: 'Yağmurlu Gece', vip: 3, animated: true },
];

// Odanın arka planı: yüklenen görsel (VIP 4+) varsa o, yoksa seçilen tema, yoksa Samanyolu.
// 2026-12-07: eskiden temasız odada kapak 22 px bulanıklaştırılıyordu; kullanıcı "bulanıklık olmasın" dedi.
const DEFAULT_THEME = 'milkyway';
const themePhoto = (id) => `assets/room-themes/${id}.webp`;
function backdropHtml(room) {
  if (room.background_url) return `<div class="room-backdrop room-backdrop-photo"><img src="${esc(room.background_url)}" alt="" /></div>`;
  const theme = ROOM_THEMES.find((t) => t.id === room.theme) || ROOM_THEMES.find((t) => t.id === DEFAULT_THEME);
  if (theme.photo) return `<div class="room-backdrop room-backdrop-photo"><img src="${themePhoto(theme.id)}" alt="" /></div>`;
  return `<div class="room-backdrop room-theme-${esc(theme.id)}"><i></i><i></i><i></i></div>`;
}

export const roomSession = { exit: () => {}, getRoom: () => null };

export async function renderRoom(root, { params }) {
  let [room, me, gifts] = await Promise.all([api.getRoom(params[0]), api.getMe(), api.listGifts()]);
  // Kameralı yayın odası bağlantısıyla gelindiyse tam ekran yayına geç
  if (room.kind === 'live') {
    location.replace(`#/live/${room.id}`);
    return () => {};
  }
  // Şifreli oda: şifre çözülmeden bağlantı açılmaz (sunucu da reddeder)
  if (room.needs_password) {
    const unlocked = await askRoomPassword(root, room);
    if (!unlocked) return () => {};
    room = await api.getRoom(room.id);
  }
  roomSession.getRoom = () => room;
  let speakingIndexes = [];
  // Zar atıp sonucunu bekliyorsak, sonuç gelince çağrılacak fonksiyon
  let pendingDiceRoll = null;
  // Odadaki rulet turunun durumu (panel kapalıyken de güncel tutulur; panel açılınca buradan çizilir)
  const roulette = { roundId: null, endsAt: 0, bets: new Map(), last: null };
  let rouletteView = null;   // rulet paneli açıkken { render } nesnesi
  const channel = connectRoom(room);
  // Sesli görüşme (WebRTC). Bağlanırken hata olursa oda yine çalışır, yalnızca ses olmaz.
  let voice = null;
  let voiceStarted = false;
  let isDisposed = false;
  let justReconnected = false;

  const mySeat = () => room.seats.find((s) => s.user?.id === me.id);

  // Roller: oda sahibi > yönetici > VIP > dinleyici. Asıl yetki kontrolü sunucuda; burada yalnızca
  // hangi düğmelerin gösterileceğine karar veriyoruz.
  const roleOf = (userId) => (
    userId === room.host_id ? 'host'
      : room.admin_ids.includes(userId) ? 'admin'
        : room.vip_ids.includes(userId) ? 'vip' : 'listener');
  const isModerator = () => ROLE_RANK[roleOf(me.id)] >= ROLE_RANK.admin;
  const canModerate = (userId) => userId !== me.id && ROLE_RANK[roleOf(me.id)] > ROLE_RANK[roleOf(userId)];
  const audience = room.seats.filter((s) => s.user).slice(0, 3);
  // Sohbette susturulanlar: kullanıcı id → susturmanın bittiği an (ms). Menüde doğru düğmeyi göstermek için.
  const chatMutedUntil = new Map();
  const isChatMuted = (userId) => (chatMutedUntil.get(userId) || 0) > Date.now();
  // Ekrandaki sohbet mesajları: id → mesaj (silme menüsü için)
  const chatMessages = new Map();

  root.innerHTML = `
    <div class="room">
      <img class="room-bg" src="${esc(room.cover_url)}" alt="" />
      <div id="room-backdrop">${backdropHtml(room)}</div>
      <!-- 2026-12-07: kullanıcının gösterdiği örneğe göre sade üst bölüm: solda oda kartı + kalp (takip),
           sağda ince ikonlar; altında kupa (saatlik sıra) ve dinleyiciler. Etkinlik/sandık sağ kenarda. -->
      <header class="room-header">
        <div class="room-card">
          <img class="room-thumb" src="${esc(room.cover_url)}" alt="" />
          <div class="room-title">
            <h1 id="room-name">${esc(room.title)}</h1>
            <p>ID ${room.id}${room.is_locked ? ' 🔒' : ''} · <span id="room-category">${CATEGORY_LABELS[room.category]}</span></p>
          </div>
          <button class="room-follow ${room.is_following ? 'is-on' : ''}" data-action="follow-room" aria-label="${room.is_following ? 'Takipten çık' : 'Odayı takip et'}">${icon('heart', 18)}</button>
        </div>
        <div class="room-head-actions">
          <button data-action="more" aria-label="Menü">${icon('more', 20)}</button>
          <button data-action="share" aria-label="Paylaş">${icon('share', 20)}</button>
          <button data-action="minimize" aria-label="Küçült">${icon('chevron-down', 22)}</button>
          <button data-action="leave" aria-label="Odadan çık">${icon('logout', 20)}</button>
        </div>
      </header>

      <div class="red-packet-stack" id="red-packets" hidden></div>
      <div class="room-subbar">
        <span class="room-rank"><img src="assets/icons3d/trophy.webp" alt="" /><b>Lv.${room.level}</b><small>Saatlik ${room.hourly_rank}.</small></span>
        <button type="button" class="music-chip" id="music-chip" hidden></button>
        <button class="room-audience" data-action="members" aria-label="Odadakiler">
          <span class="avatar-stack">${audience.map((s) => avatarImg(s.user, 'avatar-xs')).join('')}</span>
          <span class="room-count">${icon('user', 14)}<b id="listener-count">${room.listener_count}</b></span>
          <span id="audience-more" hidden></span>
        </button>
      </div>

      <aside class="room-side">
        <button data-action="activities"><img src="assets/icons3d/magic-trick.webp" alt="" /><small>Etkinlik</small></button>
        <button class="chest-pill" id="chest" data-action="chest" aria-label="Hazine sandığı" hidden></button>
        <button data-action="game"><img src="assets/icons3d/puzzle.webp" alt="" /><small>Oyunlar</small></button>
      </aside>

      <div class="voice-lost" id="voice-lost" hidden>
        <span>Ses bağlantısı koptu</span>
        <button class="btn btn-sm btn-primary" data-action="voice-reconnect">Yeniden bağlan</button>
      </div>
      <div class="pk-bar" id="pk-bar" hidden></div>
      <div class="seat-grid" id="seats"></div>
      <div class="media-slot" id="media-slot" hidden></div>

      <div class="room-stream">
        <div class="room-chat" id="chat"></div>
        <div class="gift-feed" id="gift-feed"></div>
      </div>

      <form class="room-bar" id="room-bar">
        <div class="room-input">
          <input name="text" placeholder="Mesaj yaz..." autocomplete="off" maxlength="200" />
          <button type="button" data-action="emoji" aria-label="Emoji">${icon('smile', 20)}</button>
        </div>
        <button type="button" class="icon-btn icon-btn-glass" id="mic-btn" data-action="toggle-mic" aria-label="Mikrofon" hidden></button>
        <button type="button" class="icon-btn icon-btn-gift" data-action="gift" aria-label="Hediye gönder">${icon('gift', 20)}</button>
        <button type="button" class="icon-btn icon-btn-game" data-action="game" aria-label="Oyun">${icon('gamepad', 20)}</button>
        <button type="button" class="icon-btn icon-btn-glass" data-action="tools" aria-label="Özelleştir">${icon('grid', 20)}</button>
      </form>

      <div class="gift-stage" id="gift-stage"></div>
      <div class="fx-stage" id="fx-stage"></div>
    </div>`;

  const seatsEl = root.querySelector('#seats');
  const chatEl = root.querySelector('#chat');
  const giftFeedEl = root.querySelector('#gift-feed');
  const giftStageEl = root.querySelector('#gift-stage');
  // Tam ekran / şerit animasyonları (Lottie, SVGA, büyük CSS) tek sırada oynar, üst üste binmez
  const fx = createFxPlayer(root.querySelector('#fx-stage'));
  preloadAnimations(gifts.map((g) => g.animation));
  const micBtn = root.querySelector('#mic-btn');
  // Oda içi etkinlikler (PK, birlikte izleme, karaoke, iki kişilik oyunlar); aşağıda bağlanır
  let activities = null;

  // ─── KOLTUKLAR ─────────────────────────────────────────────────────────────
  function renderSeats() {
    // 16 koltuk: 1. koltuk (oda sahibinin yeri) tepede tek başına, kalan 15 koltuk 5'li üç sıra
    seatsEl.classList.toggle('is-stage', room.seats.length === 16);
    seatsEl.innerHTML = room.seats.map((seat) => {
      const no = `<b class="seat-no">${seat.index + 1}</b>`;
      if (seat.is_locked) {
        return `<button class="seat is-locked" data-seat="${seat.index}" aria-label="${seat.index + 1}. koltuk kilitli"><span class="seat-circle">${icon('lock', 20)}</span>${no}</button>`;
      }
      if (!seat.user) {
        return `<button class="seat is-empty" data-seat="${seat.index}" aria-label="${seat.index + 1}. koltuğa otur"><span class="seat-circle">${icon('plus', 22)}</span>${no}</button>`;
      }
      const role = roleOf(seat.user.id);
      const isHost = role === 'host';
      const isSpeaking = speakingIndexes.includes(seat.index) && !seat.is_muted;
      // Mikrofon işareti yalnızca kapalıyken görünür (açık olması normal durum, ekranı kalabalıklaştırmasın)
      const micOff = seat.is_mic_blocked || seat.is_muted;
      return `
        <button class="seat ${isSpeaking ? 'is-speaking' : ''} ${isHost ? 'is-host' : ''} ${role !== 'listener' ? `is-${role}` : ''}" data-seat="${seat.index}">
          <span class="seat-circle ${seat.user.frame ? `has-frame ${esc(seat.user.frame)}` : ''} ${isSpeaking && seat.user.mic_wave ? `has-wave ${esc(seat.user.mic_wave)}` : ''}">
            <i class="seat-wave" aria-hidden="true"></i>
            ${avatarImg(seat.user)}
            ${micOff ? `<i class="seat-mic ${seat.is_mic_blocked ? 'is-blocked' : ''}" title="${seat.is_mic_blocked ? 'Mikrofonu yönetici kapattı' : 'Mikrofon kapalı'}">${icon(seat.is_mic_blocked ? 'lock' : 'mic-off', 11)}</i>` : ''}
            ${ROLE_LABELS[role] ? `<small class="seat-role seat-role-${role}">${isHost ? icon('crown', 10) : ''}${ROLE_LABELS[role]}</small>` : ''}
          </span>
          <span class="seat-name">${levelChip(seat.user.level)}${vipChip(seat.user.vip_level)}${userName(seat.user)}</span>
        </button>`;
    }).join('');

    // PK sürüyorsa koltuklar takım rengini alır
    activities?.decorateSeats();

    const seat = mySeat();
    micBtn.hidden = !seat;
    if (seat) {
      micBtn.innerHTML = icon(seat.is_muted ? 'mic-off' : 'mic', 20);
      micBtn.classList.toggle('is-muted', seat.is_muted);
    }
  }

  function updateRoom(nextRoom) {
    room = nextRoom;
    renderSeats();
    voice?.update(room.seats);
  }

  // Konuşan kişilerin koltuğunda halka yanar (ses şiddetini tarayıcı ölçer, bkz. js/voice/speaking.js)
  function setSpeaking(seatIndexes) {
    speakingIndexes = seatIndexes;
    seatsEl.querySelectorAll('.seat').forEach((el) => {
      const seat = room.seats[Number(el.dataset.seat)];
      el.classList.toggle('is-speaking', Boolean(seat.user) && !seat.is_muted && seatIndexes.includes(seat.index));
    });
  }

  function setVoiceLost(isLost) {
    root.querySelector('#voice-lost').hidden = !isLost;
  }

  async function startVoice() {
    setVoiceLost(false);
    try {
      const client = await joinVoice({
        room, me, channel,
        onSpeaking: (userIds) => setSpeaking(room.seats.filter((s) => userIds.has(s.user_id)).map((s) => s.index)),
        onError: (message) => toast(message, 'error'),
        onConnectionLost: setVoiceLost,
        isCancelled: () => isDisposed,
      });
      if (isDisposed) return client?.close();
      voice = client;
      voice?.update(room.seats);
    } catch {
      if (!isDisposed) setVoiceLost(true);
    }
  }

  // ─── SOHBET ────────────────────────────────────────────────────────────────
  function addChatLine(html) {
    // Kullanıcı yukarı kaydırıp eski mesajları okuyorsa akışı zorla aşağı çekme
    const nearBottom = chatEl.scrollHeight - chatEl.scrollTop - chatEl.clientHeight < 80;
    chatEl.insertAdjacentHTML('beforeend', html);
    while (chatEl.children.length > MAX_CHAT_LINES) {
      chatMessages.delete(chatEl.firstElementChild.dataset.messageId);
      chatEl.firstElementChild.remove();
    }
    if (nearBottom) chatEl.scrollTop = chatEl.scrollHeight;
  }

  function addMessage(message) {
    const { id, user, text } = message;
    // Yeniden bağlanınca gelen `chat:history` zaten ekrandaki mesajları da içerir
    if (chatMessages.has(id)) return;
    chatMessages.set(id, message);
    const role = roleOf(user.id);
    addChatLine(`
      <div class="chat-line" data-message-id="${esc(id)}">
        ${framedAvatar(user, 'avatar-sm')}
        <div><b>${userName(user)}${ROLE_LABELS[role] ? ` <span class="mini-role mini-role-${role}">${ROLE_LABELS[role]}</span>` : ''}${user.vip_level ? ` <span class="mini-vip">VIP${user.vip_level}</span>` : ''}</b><p class="${user.chat_bubble ? `chat-bubble ${esc(user.chat_bubble)}` : ''}">${esc(text)}</p></div>
      </div>`);
  }

  function removeMessage(messageId) {
    chatMessages.delete(messageId);
    chatEl.querySelector(`[data-message-id="${CSS.escape(messageId)}"]`)?.remove();
  }

  const addSystemLine = (html) => addChatLine(`<div class="chat-line chat-system">${html}</div>`);

  const addDiceLine = ({ user, values }) => addSystemLine(`🎲 <b>${esc(user.display_name)}</b> zar attı: ${values.map((v) => DICE_FACES[v - 1]).join(' ')} (toplam ${values[0] + values[1]})`);

  // ─── HEDİYE ────────────────────────────────────────────────────────────────
  // Aynı kişi aynı hediyeyi aynı kişiye art arda gönderirse tek satırda "kombo" olarak sayılır
  let combo = null;
  function showGift({ sender, receiver, gift, quantity, lucky_win: luckyWin = 0, lucky_multiplier: luckyMultiplier = 0 }) {
    addSystemLine(`<b>${esc(sender.display_name)}</b>, <b>${esc(receiver.display_name)}</b> kişisine ${gift.emoji} ${esc(gift.name)} x${quantity} gönderdi`);
    if (luckyWin) {
      addSystemLine(`🍀 <b>${esc(sender.display_name)}</b> şanslı hediyeden <b>x${luckyMultiplier}</b> yakaladı: <b>+${formatCoins(luckyWin)}</b> coin`);
      if (luckyMultiplier >= LUCKY_BIG_MULTIPLIER) playLuckyBanner(sender, luckyMultiplier, luckyWin);
    }

    const total = gift.price * quantity;
    addToGiftFeed({ sender, receiver, gift, quantity });
    const item = { sender, receiver, gift, quantity };
    if (gift.animation) {
      // Panelden animasyon bağlanmış hediye: dosya oynar, açılamazsa boyuna göre CSS
      fx.enqueue({
        priority: total >= GIFT_BIG_FROM ? FX_PRIORITY.big : FX_PRIORITY.medium,
        mine: sender.id === me.id,
        animation: gift.animation,
        caption: giftCaption(item),
        css: () => (total >= GIFT_BIG_FROM ? drawBigGift(item) : (playMediumGift(item), 0)),
      });
    } else if (total >= GIFT_BIG_FROM) {
      fx.enqueue({ priority: FX_PRIORITY.big, mine: sender.id === me.id, css: () => drawBigGift(item) });
    } else if (total >= GIFT_MEDIUM_FROM) {
      playMediumGift({ sender, receiver, gift, quantity });
    } else {
      playSmallGift(gift);
    }
  }

  function addToGiftFeed({ sender, receiver, gift, quantity }) {
    const key = `${sender.id}:${receiver.id}:${gift.id}`;
    if (combo && combo.key === key && combo.el.isConnected) {
      combo.count += quantity;
      combo.el.querySelector('b').textContent = `x${combo.count}`;
      combo.el.classList.remove('is-combo');
      void combo.el.offsetWidth;   // animasyonu baştan oynatmak için tarayıcıya yeniden hesaplatıyoruz
      combo.el.classList.add('is-combo');
    } else {
      const el = document.createElement('div');
      el.className = 'gift-feed-item';
      el.innerHTML = `<i>${gift.emoji}</i><b>x${quantity}</b>`;
      giftFeedEl.prepend(el);
      while (giftFeedEl.children.length > 4) giftFeedEl.lastElementChild.remove();
      combo = { key, count: quantity, el };
    }
    clearTimeout(combo.timer);
    combo.timer = setTimeout(() => { combo = null; }, GIFT_COMBO_MS);
  }

  // Küçük hediye: sağ alttan yukarı süzülen birkaç emoji
  function playSmallGift(gift) {
    for (let i = 0; i < 3; i += 1) {
      const el = document.createElement('i');
      el.className = 'gift-float';
      el.textContent = gift.emoji;
      el.style.setProperty('--drift', `${Math.round(Math.random() * 60 - 30)}px`);
      el.style.animationDelay = `${i * 140}ms`;
      giftStageEl.appendChild(el);
      setTimeout(() => el.remove(), 2200 + i * 140);
    }
  }

  // Orta hediye: ekranın ortasında patlayan emoji ve isim şeridi
  function playMediumGift({ sender, receiver, gift, quantity }) {
    const burst = document.createElement('div');
    burst.className = 'gift-burst';
    burst.innerHTML = `<i>${gift.emoji}</i><span>${esc(sender.display_name)} → ${esc(receiver.display_name)} <b>x${quantity}</b></span>`;
    giftStageEl.appendChild(burst);
    setTimeout(() => burst.remove(), 2400);
  }

  const giftCaption = ({ sender, receiver, gift, quantity }) =>
    `<b>${esc(sender.display_name)}</b> → <b>${esc(receiver.display_name)}</b> ${gift.emoji} ${esc(gift.name)} x${quantity}`;

  // Büyük hediye (CSS): tam ekran parıltı, konfeti ve üstten kayan duyuru şeridi. Süresini döner.
  function drawBigGift({ sender, receiver, gift, quantity }) {

    const confetti = Array.from({ length: 28 }, () => {
      const color = CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)];
      return `<span style="left:${Math.round(Math.random() * 100)}%;background:${color};animation-delay:${Math.round(Math.random() * 600)}ms;--spin:${Math.round(Math.random() * 720 - 360)}deg"></span>`;
    }).join('');
    const show = document.createElement('div');
    show.className = 'gift-fullscreen';
    show.innerHTML = `
      <div class="gift-fullscreen-glow"></div>
      <div class="gift-confetti">${confetti}</div>
      <div class="gift-banner">🎉 <b>${esc(sender.display_name)}</b> → <b>${esc(receiver.display_name)}</b> ${esc(gift.name)} x${quantity}</div>
      <i class="gift-fullscreen-emoji">${gift.emoji}</i>`;
    giftStageEl.appendChild(show);
    setTimeout(() => show.remove(), 3400);
    return 3400;
  }

  // Şanslı hediyede büyük çarpan: odadaki herkese üstten kayan altın duyuru
  function playLuckyBanner(sender, multiplier, coins) {
    const banner = document.createElement('div');
    banner.className = 'lucky-banner';
    banner.innerHTML = `🍀 <b>${esc(sender.display_name)}</b> x${multiplier} kazandı! <b>+${formatCoins(coins)}</b>`;
    giftStageEl.appendChild(banner);
    setTimeout(() => banner.remove(), 3600);
  }

  // ─── GİRİŞ EFEKTİ ──────────────────────────────────────────────────────────
  // Mağazadan ya da VIP'ten giriş efekti olan kişi odaya girince ekranın ortasından süzülen şerit
  const entryQueue = [];
  let isPlayingEntry = false;

  function playNextEntry() {
    if (isPlayingEntry || !entryQueue.length) return;
    isPlayingEntry = true;
    const user = entryQueue.shift();
    const effect = user.entry_effect;
    const el = document.createElement('div');
    // "entry-full-" ile başlayan efektler tam ekran (büyük emoji ekranı boydan boya geçer)
    const full = effect.style.startsWith('entry-full-');
    el.className = full ? `entry-full ${esc(effect.style)}` : `entry-effect ${esc(effect.style)}`;
    el.innerHTML = full
      ? `<i class="entry-full-emoji">${effect.emoji}</i><span class="entry-full-name">${framedAvatar(user, 'avatar-md')}<b>${userName(user)}</b> geldi!</span>`
      : `<i>${effect.emoji}</i>${framedAvatar(user, 'avatar-sm')}<span><b>${userName(user)}</b> odaya giriş yaptı</span>`;
    (full ? root.querySelector('.room') : giftStageEl).appendChild(el);
    setTimeout(() => {
      el.remove();
      isPlayingEntry = false;
      playNextEntry();
    }, ENTRY_EFFECT_MS);
  }

  // Tam ekran CSS giriş (entry-full-*): hediyelerle aynı sırada oynar ki üst üste binmesin
  function drawFullEntry(user) {
    const effect = user.entry_effect;
    const el = document.createElement('div');
    el.className = `entry-full ${esc(effect.style)}`;
    el.innerHTML = `<i class="entry-full-emoji">${effect.emoji}</i><span class="entry-full-name">${framedAvatar(user, 'avatar-md')}<b>${userName(user)}</b> geldi!</span>`;
    root.querySelector('.room').appendChild(el);
    setTimeout(() => el.remove(), ENTRY_EFFECT_MS);
    return ENTRY_EFFECT_MS;
  }

  function onUserJoined({ user }) {
    // VIP 3+: odaya girişte herkese duyurulur
    if (user.vip_level >= 3) addSystemLine(`<span class="vip-join">👑 VIP ${user.vip_level} <b>${userName(user)}</b> odaya giriş yaptı!</span>`);
    else addSystemLine(`<b>${esc(user.display_name)}</b> odaya katıldı 👋`);
    const effect = user.entry_effect;
    if (!effect) return;
    if (effect.animation || effect.style.startsWith('entry-full-')) {
      fx.enqueue({
        priority: FX_PRIORITY.entry,
        mine: user.id === me.id,
        animation: effect.animation,
        caption: `<span class="fx-entry">${framedAvatar(user, 'avatar-sm')}<b>${userName(user)}</b> geldi!</span>`,
        // Dosya açılamazsa: tam ekran CSS ya da bildiğimiz şerit
        css: () => (effect.style.startsWith('entry-full-') ? drawFullEntry(user) : (entryQueue.push(user), playNextEntry(), 0)),
      });
    } else {
      entryQueue.push(user);
      playNextEntry();
    }
  }

  // ─── HAZİNE SANDIĞI ────────────────────────────────────────────────────────
  // Odadaki hediyeler sandığı doldurur; dolunca herkes bir kez kapar. Miktarı sunucu belirler.
  const chestEl = root.querySelector('#chest');
  let chest = null;
  let chestTimer = null;
  // Bu sandıktan aldık mı? (yayın herkese aynı gider; kişiye özel bilgiyi burada tutuyoruz)
  let claimedChestId = null;

  function renderChest() {
    if (!chest) return;
    chestEl.hidden = false;
    clearInterval(chestTimer);
    const isOpen = chest.status === 'open';
    chestEl.classList.toggle('is-open', isOpen && claimedChestId !== chest.chest_id);
    if (!isOpen) {
      const percent = Math.min(100, Math.floor((chest.progress / chest.target) * 100));
      chestEl.innerHTML = `<img src="assets/icons3d/gift.webp" alt="" /><span class="chest-bar"><i style="width:${percent}%"></i></span><small>%${percent}</small>`;
      return;
    }
    const tick = () => {
      const seconds = Math.max(0, Math.ceil((new Date(chest.ends_at) - Date.now()) / 1000));
      chestEl.innerHTML = claimedChestId === chest.chest_id
        ? `<img src="assets/icons3d/gift.webp" alt="" /><small>Aldın ${seconds} sn</small>`
        : `<img src="assets/icons3d/gift.webp" alt="" /><small><b>Kap!</b> ${seconds} sn</small>`;
    };
    tick();
    chestTimer = setInterval(tick, 1000);
  }

  function updateChest(next) {
    // Sandık bilgisi ekrandan çıktıktan sonra gelirse zamanlayıcı başlatma
    if (isDisposed) return;
    if (next.status === 'open' && chest?.status !== 'open') {
      addSystemLine(`🎁 Hazine sandığı açıldı! İçinde <b>${formatCoins(next.coins_left)}</b> coin var, hemen kap!`);
    }
    if (next.claimed_by_me) claimedChestId = next.chest_id;
    chest = next;
    renderChest();
  }

  async function claimChest() {
    if (!chest) return;
    if (chest.status !== 'open') {
      return toast(`Odada hediye gönderildikçe sandık dolar: ${formatCoins(chest.progress)} / ${formatCoins(chest.target)} coin`);
    }
    if (claimedChestId === chest.chest_id) return toast('Bu sandıktan zaten aldın.');
    try {
      const result = await api.claimChest(room.id);
      claimedChestId = chest.chest_id;
      me.coin_balance = result.coin_balance;
      renderChest();
      toast(`🎁 Sandıktan ${formatCoins(result.coins)} coin kaptın!`, 'success');
    } catch (error) {
      if (error.code === 'chest_already_claimed') claimedChestId = chest.chest_id;
      renderChest();
      toast(error.message, 'error');
    }
  }

  api.getChest(room.id).then(updateChest).catch(() => {});

  function openGiftSheet(preselectedReceiverId) {
    const receivers = room.seats.filter((s) => s.user && s.user.id !== me.id).map((s) => s.user);
    if (!receivers.length) return toast('Koltukta hediye gönderebileceğin kimse yok.');
    openGiftPicker({
      gifts, balance: me.coin_balance, receivers, preselectedReceiverId,
      async send({ receiverId, giftId, quantity }) {
        const result = await api.sendGift({ room_id: room.id, receiver_id: receiverId, gift_id: giftId, quantity });
        me.coin_balance = result.coin_balance;
        // Hediye animasyonunu odaya sunucu yayınlar (`gift:sent`), burada tetiklenmez.
        // Büyük hediyede panel kapanır ki tam ekran animasyon görünsün.
        return { ...result, closeSheet: result.gift.price * quantity >= GIFT_BIG_FROM };
      },
    });
  }

  // ─── OYUN ──────────────────────────────────────────────────────────────────
  function openGameSheet() {
    const sheet = openSheet(`
      <h2 class="sheet-title">Oda Oyunları</h2>
      <div class="segmented game-tabs">
        <button class="is-active" data-game-tab="roulette">🎡 Rulet</button>
        <button data-game-tab="dice">🎲 Zar</button>
        <button data-game-tab="connect4">🔴 Dört Bağla</button>
        <button data-game-tab="rps">✊ TKM</button>
      </div>
      <div id="game-panel"></div>`, { className: 'sheet-dark' });

    const panel = sheet.el.querySelector('#game-panel');
    let unmount = null;
    const showTab = (tab) => {
      unmount?.();
      sheet.el.querySelectorAll('[data-game-tab]').forEach((b) => b.classList.toggle('is-active', b.dataset.gameTab === tab));
      if (tab === 'roulette') unmount = mountRoulette(panel);
      else if (tab === 'dice') unmount = mountDice(panel);
      else unmount = activities.mountDuel(panel, tab);
    };
    sheet.el.querySelector('.game-tabs').addEventListener('click', (event) => {
      const tab = event.target.closest('[data-game-tab]');
      if (tab) showTab(tab.dataset.gameTab);
    });
    showTab('roulette');

    // Panel kapanınca (arka plana dokunma) zamanlayıcıları durdur
    const observer = new MutationObserver(() => {
      if (!sheet.el.isConnected) {
        unmount?.();
        observer.disconnect();
      }
    });
    observer.observe(document.getElementById('overlay-root'), { childList: true });
  }

  // Rulet: turu sunucu yönetir; biz yalnızca "başlat" ve "renk seç" gönderip gelen olayları çizeriz
  function mountRoulette(panel) {
    function render() {
      const active = roulette.roundId !== null;
      const secondsLeft = Math.max(0, Math.ceil((roulette.endsAt - Date.now()) / 1000));
      const myBet = roulette.bets.get(me.id)?.color;
      const last = roulette.last;
      const status = active
        ? (secondsLeft > 0 ? `Renk seç: <b>${secondsLeft} sn</b>` : 'Top dönüyor...')
        : last
          ? `Son tur: <b class="roulette-text-${last.color}">${last.number} ${COLOR_LABELS[last.color]}</b> · ${last.winners.length ? `${last.winners.length} kişi kazandı` : 'kimse bilemedi'}`
          : 'Turu başlat, odadaki herkes 10 saniye içinde renk seçsin.';

      panel.innerHTML = `
        <div class="roulette">
          <div class="roulette-wheel ${active ? 'is-spinning' : ''}">
            <span class="roulette-number ${last && !active ? `roulette-bg-${last.color}` : ''}">${active ? '?' : last ? last.number : '🎡'}</span>
          </div>
          <p class="roulette-status">${status}</p>
          ${active ? `
            <div class="roulette-colors">
              ${ROULETTE_COLORS.map((c) => `
                <button class="roulette-color roulette-bg-${c.id} ${myBet === c.id ? 'is-active' : ''}" data-color="${c.id}" ${secondsLeft > 0 ? '' : 'disabled'}>
                  <b>${c.label}</b><small>${c.hint}</small>
                </button>`).join('')}
            </div>
            <div class="roulette-bets">
              ${[...roulette.bets.values()].map(({ user, color }) => `<span class="roulette-bet roulette-ring-${color}" title="${esc(user.display_name)}">${avatarImg(user, 'avatar-xs')}</span>`).join('')
                || '<small>Henüz kimse seçmedi</small>'}
            </div>`
          : '<button class="btn btn-primary btn-block" data-roulette="start">Turu Başlat</button>'}
        </div>`;
    }

    const onClick = (event) => {
      if (event.target.closest('[data-roulette="start"]')) channel.send('game:roulette_start', {});
      const color = event.target.closest('[data-color]')?.dataset.color;
      if (color) channel.send('game:roulette_bet', { color });
    };
    panel.addEventListener('click', onClick);
    rouletteView = { render };
    render();
    const ticker = setInterval(() => { if (roulette.roundId !== null) render(); }, 500);

    return () => {
      clearInterval(ticker);
      panel.removeEventListener('click', onClick);
      rouletteView = null;
    };
  }

  function mountDice(panel) {
    panel.innerHTML = `
      <div class="dice-game">
        <div class="dice" id="dice"><span>🎲</span><span>🎲</span></div>
        <p id="dice-result">Zarı at, sonucu tüm oda görsün.</p>
        <button class="btn btn-primary btn-block" id="dice-roll">Zar At</button>
      </div>`;

    const diceEl = panel.querySelector('#dice');
    const resultEl = panel.querySelector('#dice-result');
    const rollBtn = panel.querySelector('#dice-roll');

    // Zarı sunucu atar (istemci atsaydı hile yapılabilirdi). Biz yalnızca istek
    // gönderir, sonucu `game:dice_rolled` event'i gelince gösteririz.
    rollBtn.addEventListener('click', () => {
      const startedAt = Date.now();
      rollBtn.disabled = true;
      diceEl.classList.add('is-rolling');

      const finish = () => {
        pendingDiceRoll = null;
        clearTimeout(giveUpTimer);
        diceEl.classList.remove('is-rolling');
        // Sunucu 1.5 saniyede bir zara izin verir; buton o süre dolunca açılır
        setTimeout(() => { rollBtn.disabled = false; }, Math.max(0, DICE_COOLDOWN_MS - (Date.now() - startedAt)));
      };
      const giveUpTimer = setTimeout(() => {
        finish();
        resultEl.textContent = 'Sonuç gelmedi, tekrar dene.';
      }, 4000);

      pendingDiceRoll = (roll) => {
        // Sonuç hemen gelse bile dönme animasyonu bitene kadar bekle
        pendingDiceRoll = null;
        setTimeout(() => {
          finish();
          const [a, b] = roll.values;
          diceEl.innerHTML = roll.values.map((v) => `<span>${DICE_FACES[v - 1]}</span>`).join('');
          resultEl.textContent = `Toplam ${a + b}${a === b ? ' — çift attın!' : ''}`;
          addDiceLine(roll);
        }, Math.max(0, DICE_SPIN_MS - (Date.now() - startedAt)));
      };
      channel.send('game:dice_rolled', {});
    });
    return () => { pendingDiceRoll = null; };
  }

  // ─── KOLTUK / KULLANICI PANELLERİ ──────────────────────────────────────────
  // Kişi paneli. Koltuktan, dinleyici listesinden ya da sohbetten açılır.
  // Yönetim düğmeleri yalnızca yetkimiz olan işlemler için görünür (asıl kontrol sunucuda).
  function openUserSheet(user) {
    const role = roleOf(user.id);
    const amHost = roleOf(me.id) === 'host';
    const seat = room.seats.find((s) => s.user?.id === user.id);
    const seatIndex = seat ? seat.index : null;
    const canAct = canModerate(user.id);
    const actions = [
      isModerator() && user.id !== me.id && seatIndex == null && ['invite', 'mic', 'Koltuğa davet et'],
      canAct && seatIndex != null && ['remove-seat', 'chevron-down', 'Koltuktan indir'],
      canAct && (seat?.is_mic_blocked
        ? ['mic-unblock', 'mic', 'Mikrofon engelini kaldır']
        : ['mic-block', 'mic-off', 'Mikrofonunu kapat']),
      canAct && (isChatMuted(user.id)
        ? ['chat-unmute', 'chat', 'Sohbet susturmasını kaldır']
        : ['chat-mute', 'chat', 'Sohbette sustur']),
      canAct && role !== 'admin' && (role === 'vip' ? ['vip-off', 'crown', "VIP'liğini al"] : ['vip-on', 'crown', 'VIP yap']),
      canAct && amHost && (role === 'admin' ? ['admin-off', 'crown', 'Yöneticilikten al'] : ['admin-on', 'crown', 'Yönetici yap']),
      canAct && ['kick', 'logout', 'Odadan at', 'is-danger'],
    ].filter(Boolean);
    const moderation = actions.length ? `
        <div class="menu-list mod-list">
          ${actions.map(([id, iconName, label, cls = '']) => `<button data-mod="${id}" class="${cls}">${icon(iconName, 20)} ${label}</button>`).join('')}
        </div>` : '';
    const sheet = openSheet(`
      <div class="user-sheet">
        ${avatarImg(user, 'avatar-xl')}
        <h2>${esc(user.display_name)}</h2>
        <div class="profile-badges">${ROLE_LABELS[role] ? `<span class="badge badge-role">${ROLE_LABELS[role]}</span>` : ''}${vipBadge(user.vip_level)}${levelBadge(user.level)}</div>
        <p>${esc(user.bio)}</p>
        ${user.id === me.id ? '' : `
        <div class="user-sheet-actions">
          <a class="btn btn-soft" href="#/profile/${user.id}">Profil</a>
          <button class="btn btn-soft" data-user-action="follow">${user.is_following ? 'Takiptesin' : 'Takip Et'}</button>
          <button class="btn btn-primary" data-user-action="gift">${icon('gift', 16)} Hediye</button>
        </div>`}
      </div>
      ${moderation}`, { className: 'sheet-dark' });

    // Her işlem: sunucuya isteği at, gelen oda durumunu uygula, başarı mesajı göster
    const MOD_ACTIONS = {
      invite: [() => api.inviteToSeat(room.id, user.id), 'Koltuğa davet gönderildi'],
      'remove-seat': [() => api.removeFromSeat(room.id, seatIndex), 'Koltuktan indirildi'],
      'mic-block': [() => api.setMicBlocked(room.id, user.id, true), 'Mikrofonu kapatıldı'],
      'mic-unblock': [() => api.setMicBlocked(room.id, user.id, false), 'Mikrofon engeli kaldırıldı'],
      'chat-unmute': [() => api.setChatMute(room.id, user.id, null), 'Susturma kaldırıldı'],
      'vip-on': [() => api.setRoomRole(room.id, user.id, 'vip'), 'VIP yapıldı'],
      'vip-off': [() => api.setRoomRole(room.id, user.id, 'listener'), "VIP'lik alındı"],
      'admin-on': [() => api.setRoomRole(room.id, user.id, 'admin'), 'Yönetici yapıldı'],
      'admin-off': [() => api.setRoomRole(room.id, user.id, 'listener'), 'Yöneticilik alındı'],
      kick: [() => api.kickFromRoom(room.id, user.id), 'Odadan çıkarıldı'],
    };
    sheet.el.addEventListener('click', async (event) => {
      const mod = event.target.closest('[data-mod]')?.dataset.mod;
      if (mod) {
        sheet.close();
        if (mod === 'chat-mute') return openChatMuteSheet(user);
        const [run, done] = MOD_ACTIONS[mod];
        try {
          const result = await run();
          if (result?.seats) updateRoom(result);
          toast(done, 'success');
        } catch (error) {
          toast(error.message, 'error');
        }
        return;
      }
      const action = event.target.closest('[data-user-action]')?.dataset.userAction;
      if (action === 'gift') {
        sheet.close();
        openGiftSheet(user.id);
      } else if (action === 'follow') {
        const { is_following } = await api.toggleFollow(user.id);
        user.is_following = is_following;
        event.target.closest('button').textContent = is_following ? 'Takiptesin' : 'Takip Et';
      }
    });
  }

  function openChatMuteSheet(user) {
    const sheet = openSheet(`
      <h2 class="sheet-title">${esc(user.display_name)} ne kadar sussun?</h2>
      <div class="menu-list">
        ${CHAT_MUTE_OPTIONS.map((o) => `<button data-minutes="${o.minutes}">${icon('chat', 20)} ${o.label}</button>`).join('')}
      </div>`, { className: 'sheet-dark' });
    sheet.el.addEventListener('click', async (event) => {
      const minutes = Number(event.target.closest('[data-minutes]')?.dataset.minutes);
      if (!minutes) return;
      sheet.close();
      try {
        await api.setChatMute(room.id, user.id, minutes);
        toast('Sohbette susturuldu', 'success');
      } catch (error) {
        toast(error.message, 'error');
      }
    });
  }

  // Dinleyici listesi: odada şu an bulunan herkes. Birine dokununca kişi paneli açılır.
  async function openMembersSheet() {
    const sheet = openSheet(`
      <h2 class="sheet-title">Odadakiler</h2>
      <div class="member-list" id="member-list"><p class="member-empty">Yükleniyor...</p></div>`, { className: 'sheet-dark' });
    const listEl = sheet.el.querySelector('#member-list');
    let members;
    try {
      members = await api.listRoomMembers(room.id);
    } catch (error) {
      listEl.innerHTML = `<p class="member-empty">${esc(error.message)}</p>`;
      return;
    }
    members.forEach((m) => {
      if (m.chat_muted_seconds) chatMutedUntil.set(m.user.id, Date.now() + m.chat_muted_seconds * 1000);
    });
    listEl.innerHTML = members.length ? members.map((m) => `
      <button class="member-row" data-member="${m.user.id}">
        ${avatarImg(m.user, 'avatar-md')}
        <span class="member-info">
          <b>${esc(m.user.display_name)}${m.user.id === me.id ? ' (sen)' : ''}</b>
          <small>${joinParts([
            m.seat_index != null ? `${m.seat_index + 1}. koltuk` : 'Dinleyici',
            m.is_mic_blocked && '🔇 mikrofonu kapalı',
            m.chat_muted_seconds && '💬 susturuldu',
          ])}</small>
        </span>
        ${ROLE_LABELS[m.role] ? `<span class="seat-role seat-role-${m.role}">${ROLE_LABELS[m.role]}</span>` : ''}
      </button>`).join('')
      : '<p class="member-empty">Odada şu an kimse yok.</p>';
    listEl.addEventListener('click', (event) => {
      const id = Number(event.target.closest('[data-member]')?.dataset.member);
      const member = members.find((m) => m.user.id === id);
      if (!member) return;
      sheet.close();
      openUserSheet(member.user);
    });
  }

  // Sohbetteki bir mesaja dokununca: kendi mesajını ya da (yöneticiysek) başkasınınkini silme
  function openMessageSheet(message) {
    const isMine = message.user.id === me.id;
    const canDelete = isMine || canModerate(message.user.id);
    if (!canDelete) return openUserSheet(message.user);
    const sheet = openSheet(`
      <p class="message-preview"><b>${esc(message.user.display_name)}:</b> ${esc(message.text)}</p>
      <div class="menu-list">
        ${canDelete ? `<button data-menu="delete" class="is-danger">${icon('close', 20)} Mesajı sil</button>` : ''}
        ${isMine ? '' : `<button data-menu="user">${icon('user', 20)} ${esc(message.user.display_name)}</button>`}
      </div>`, { className: 'sheet-dark' });
    sheet.el.addEventListener('click', async (event) => {
      const item = event.target.closest('[data-menu]')?.dataset.menu;
      if (!item) return;
      sheet.close();
      if (item === 'user') return openUserSheet(message.user);
      try {
        await api.deleteChatMessage(room.id, message.id);
        // Sunucu silmeyi `chat:message_deleted` ile herkese yayınlar; kendi ekranımızda beklemeden kaldırıyoruz
        removeMessage(message.id);
      } catch (error) {
        toast(error.message, 'error');
      }
    });
  }

  // Yönetici koltuğa davet etti: ilk boş koltuğa oturmayı teklif et
  function openSeatInviteSheet({ by, expires_in: expiresIn }) {
    const sheet = openSheet(`
      <div class="user-sheet">
        ${avatarImg(by, 'avatar-xl')}
        <h2>Koltuğa davet</h2>
        <p><b>${esc(by.display_name)}</b> seni mikrofona davet ediyor.</p>
        <div class="invite-actions">
          <button class="btn btn-soft" data-close>Şimdi değil</button>
          <button class="btn btn-primary" data-invite="accept">${icon('mic', 16)} Koltuğa otur</button>
        </div>
      </div>`, { className: 'sheet-dark' });
    const expireTimer = setTimeout(() => sheet.close(), expiresIn * 1000);
    sheet.el.addEventListener('click', async (event) => {
      if (!event.target.closest('[data-invite]')) return;
      clearTimeout(expireTimer);
      sheet.close();
      const seat = room.seats.find((s) => !s.user && !s.is_locked);
      if (!seat) return toast('Boş koltuk kalmadı.', 'error');
      try {
        updateRoom(await api.takeSeat(room.id, seat.index));
        toast('Koltuğa oturdun.', 'success');
      } catch (error) {
        toast(error.message, 'error');
      }
    });
  }

  // Oda ayarları (oda sahibi ve yöneticiler): ad, kategori, duyuru, kapak, koltuk kuralı
  async function openRoomSettingsSheet() {
    let coverUrl = room.cover_url;
    const sheet = openSheet(`
      <h2 class="sheet-title">Oda Ayarları</h2>
      <form id="room-settings-form">
        <label class="field">
          <span>Oda adı</span>
          <input name="title" maxlength="60" value="${esc(room.title)}" required />
        </label>
        <label class="field">
          <span>Duyuru</span>
          <textarea name="announcement" maxlength="300" rows="3">${esc(room.announcement)}</textarea>
        </label>
        <div class="field">
          <span>Kategori</span>
          <div class="chips chips-wrap" data-picker="category">
            ${Object.entries(CATEGORY_LABELS).map(([id, label]) => `<button type="button" class="chip ${id === room.category ? 'is-active' : ''}" data-category="${id}">${label}</button>`).join('')}
          </div>
        </div>
        <div class="field">
          <span>Kapak</span>
          ${photoUploadField({ kind: 'room_cover', url: coverUrl, shape: 'cover' })}
        </div>
        <div class="field">
          <span>Oda teması <small>Fotoğraflar herkese açık, diğerleri VIP ile</small></span>
          <div class="theme-grid" data-picker="theme">
            ${ROOM_THEMES.map((t) => `
              <button type="button" class="theme-option ${(room.theme || DEFAULT_THEME) === t.id ? 'is-active' : ''} ${me.vip_level < t.vip ? 'is-locked' : ''}" data-theme="${t.id}" data-vip="${t.vip}">
                <span class="theme-swatch ${t.photo ? '' : `room-theme-${t.id}`}" ${t.photo ? `style="background-image:url(${themePhoto(t.id)})"` : ''}>${me.vip_level < t.vip ? `<b>${icon('lock', 12)} VIP ${t.vip}</b>` : ''}</span><small>${esc(t.name)}${t.animated ? ' ✨' : ''}</small>
              </button>`).join('')}
          </div>
        </div>
        <div class="field">
          <span>Kendi arka planın <small>${me.vip_level >= 4 ? 'Fotoğraf; GIF için VIP 6' : 'VIP 4 ile açılır'}</small></span>
          ${me.vip_level >= 4
            ? `${photoUploadField({ kind: 'room_background', url: room.background_url, shape: 'cover' })}
               ${room.background_url ? '<label class="switch-row"><span><small>Yüklenen arka planı kaldır</small></span><input type="checkbox" name="remove_background" /></label>' : ''}`
            : `<a class="vip-lock-note" href="#/vip">${icon('lock', 14)} VIP 4 ol, odana kendi fotoğrafını koy</a>`}
        </div>
        <div class="field">
          <span>Koltuk sayısı <small>Azaltınca fazladaki koltuklardakiler dinleyiciye iner</small></span>
          <div class="chips" data-picker="seats">
            ${[8, 12, 16].map((n) => `<button type="button" class="chip ${room.seats.length === n ? 'is-active' : ''}" data-seats="${n}">${n} koltuk</button>`).join('')}
          </div>
        </div>
        <label class="field"><span>Hoş geldin mesajı</span>
          <input name="welcome_message" maxlength="200" value="${esc(room.welcome_message || '')}" placeholder="Odaya girene gösterilir" />
        </label>
        <label class="field"><span>Oda şifresi ${room.is_locked ? '(şu an şifreli)' : ''}</span>
          <input name="password" inputmode="numeric" pattern="\\d{4,6}" maxlength="6" placeholder="${room.is_locked ? 'Değiştirmek için yeni şifre' : '4-6 rakam (boş: şifresiz)'}" />
          ${room.is_locked ? '<label class="switch-row"><span><small>Şifreyi kaldır</small></span><input type="checkbox" name="remove_password" /></label>' : ''}
        </label>
        <label class="switch-row">
          <span><b>Koltuklar herkese açık</b><small>Kapalıysa yalnızca yönetici, VIP ve davet edilenler oturur.</small></span>
          <input type="checkbox" name="free_seating" ${room.free_seating ? 'checked' : ''} />
        </label>
        <button class="btn btn-primary btn-block" type="submit">Kaydet</button>
      </form>`, { className: 'sheet-dark' });

    let category = room.category;
    let theme = room.theme || '';
    let seatCount = room.seats.length;
    sheet.el.querySelector('[data-picker="seats"]').addEventListener('click', (event) => {
      const chip = event.target.closest('[data-seats]');
      if (!chip) return;
      seatCount = Number(chip.dataset.seats);
      chip.parentElement.querySelectorAll('.chip').forEach((el) => el.classList.toggle('is-active', el === chip));
    });
    let backgroundUrl = room.background_url || '';
    sheet.el.querySelector('[data-picker="theme"]').addEventListener('click', (event) => {
      const option = event.target.closest('[data-theme]');
      if (!option) return;
      if (option.classList.contains('is-locked')) {
        toast(`Bu tema VIP ${option.dataset.vip} ve üstüne özel.`);
        return;
      }
      theme = option.dataset.theme;
      option.parentElement.querySelectorAll('.theme-option').forEach((el) => el.classList.toggle('is-active', el === option));
    });
    const backgroundField = sheet.el.querySelector('[data-photo-upload="room_background"]');
    backgroundField?.addEventListener('click', async () => {
      const url = await uploadPhoto(backgroundField);
      if (url) backgroundUrl = url;
    });
    sheet.el.querySelector('[data-picker="category"]').addEventListener('click', (event) => {
      const chip = event.target.closest('[data-category]');
      if (!chip) return;
      category = chip.dataset.category;
      chip.parentElement.querySelectorAll('.chip').forEach((el) => el.classList.toggle('is-active', el === chip));
    });
    // Kapak: kendi fotoğrafı (izin → seç → küçült → yükle); "Kaydet"e basınca odaya yazılır
    const coverField = sheet.el.querySelector('[data-photo-upload="room_cover"]');
    coverField.addEventListener('click', async () => {
      const url = await uploadPhoto(coverField);
      if (url) coverUrl = url;
    });

    const form = sheet.el.querySelector('#room-settings-form');
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const data = new FormData(form);
      const next = {
        title: data.get('title').trim(),
        announcement: data.get('announcement').trim(),
        category,
        cover_url: coverUrl,
        free_seating: data.get('free_seating') === 'on',
        welcome_message: (data.get('welcome_message') || '').trim(),
        theme,
        background_url: data.get('remove_background') === 'on' ? '' : backgroundUrl,
      };
      if (seatCount !== room.seats.length) next.seat_count = seatCount;
      // Karşılaştırma için: odada boş değer null tutuluyor
      if ((room.theme || '') === next.theme) delete next.theme;
      if ((room.background_url || '') === next.background_url) delete next.background_url;
      // Şifre: yeni şifre yazıldıysa koy, "kaldır" işaretliyse kaldır, ikisi de yoksa dokunma
      const password = (data.get('password') || '').trim();
      if (password) next.password = password;
      else if (data.get('remove_password') === 'on') next.password = '';
      // Yalnızca değişen alanları gönder (PATCH)
      const changes = Object.fromEntries(Object.entries(next).filter(([key, value]) => value !== room[key]));
      if (!Object.keys(changes).length) return sheet.close();
      try {
        applyRoomSettings(await api.updateRoom(room.id, changes));
        sheet.close();
        toast('Oda ayarları kaydedildi', 'success');
      } catch (error) {
        toast(error.message, 'error');
      }
    });
  }

  function applyRoomSettings({ title, category, cover_url: coverUrl, announcement, free_seating: freeSeating, welcome_message: welcome, is_locked: isLocked }) {
    const announcementChanged = announcement !== room.announcement;
    Object.assign(room, { title, category, cover_url: coverUrl, announcement, free_seating: freeSeating });
    if (welcome !== undefined) room.welcome_message = welcome;
    if (arguments[0].theme !== undefined || arguments[0].background_url !== undefined) {
      room.theme = arguments[0].theme;
      room.background_url = arguments[0].background_url;
      root.querySelector('#room-backdrop').innerHTML = backdropHtml(room);
    }
    if (isLocked !== undefined) room.is_locked = isLocked;
    root.querySelector('#room-name').textContent = title;
    root.querySelector('#room-category').textContent = CATEGORY_LABELS[category];
    root.querySelectorAll('.room-bg, .room-thumb').forEach((img) => { img.src = coverUrl; });
    if (announcementChanged) addSystemLine(`📢 ${esc(announcement)}`);
    const card = root.querySelector('#chat-announce p');
    if (card) card.textContent = announcement;
  }

  function openCloseRoomSheet() {
    const sheet = openSheet(`
      <h2 class="sheet-title">Oda kapatılsın mı?</h2>
      <p class="sheet-text">İçerideki herkes odadan çıkarılır ve oda listelerden kalkar. Bu işlem geri alınamaz.</p>
      <div class="invite-actions">
        <button class="btn btn-soft" data-close>Vazgeç</button>
        <button class="btn btn-danger" data-confirm>Odayı kapat</button>
      </div>`, { className: 'sheet-dark' });
    sheet.el.addEventListener('click', async (event) => {
      if (!event.target.closest('[data-confirm]')) return;
      sheet.close();
      try {
        await api.closeRoom(room.id);
        leaveBecauseClosed();
      } catch (error) {
        toast(error.message, 'error');
      }
    });
  }

  function openSeatAdminSheet(seat) {
    const sheet = openSheet(`
      <h2 class="sheet-title">${seat.index + 1}. Koltuk</h2>
      <div class="menu-list">
        ${seat.is_locked
          ? `<button data-menu="unlock">${icon('lock', 20)} Kilidi aç</button>`
          : `<button data-menu="sit">${icon('mic', 20)} Koltuğa otur</button>
             <button data-menu="lock">${icon('lock', 20)} Koltuğu kilitle</button>`}
      </div>`, { className: 'sheet-dark' });
    sheet.el.addEventListener('click', async (event) => {
      const item = event.target.closest('[data-menu]');
      if (!item) return;
      sheet.close();
      try {
        if (item.dataset.menu === 'sit') updateRoom(await api.takeSeat(room.id, seat.index));
        else updateRoom(await api.setSeatLock(room.id, seat.index, item.dataset.menu === 'lock'));
      } catch (error) {
        toast(error.message, 'error');
      }
    });
  }

  function openMySeatSheet() {
    const seat = mySeat();
    const sheet = openSheet(`
      <div class="menu-list">
        <button data-menu="mute">${icon(seat.is_muted ? 'mic' : 'mic-off', 20)} ${seat.is_muted ? 'Mikrofonu aç' : 'Mikrofonu kapat'}</button>
        <button data-menu="leave-seat" class="is-danger">${icon('chevron-down', 20)} Koltuktan kalk</button>
      </div>`, { className: 'sheet-dark' });
    sheet.el.addEventListener('click', async (event) => {
      const item = event.target.closest('[data-menu]');
      if (!item) return;
      sheet.close();
      updateRoom(item.dataset.menu === 'mute' ? await api.toggleMute(room.id) : await api.leaveSeat(room.id));
    });
  }

  // Özelleştir paneli: odanın bütün özellikleri tek ızgarada, odanın üstünde açılır (role göre)
  function openRoomTools() {
    const seat = mySeat();
    openToolGrid(roomToolItems({
      role: roleOf(me.id), onSeat: Boolean(seat), micOn: Boolean(seat && !seat.is_muted), musicMuted: music.muted,
    }), async (tool) => {
      try {
        if (tool === 'music') openMusicSheet({ roomId: room.id, player: music, canManage: isModerator() });
        else if (tool === 'music-sound') {
          music.setMuted(!music.muted);
          toast(music.muted ? 'Arka plan sesi kapalı' : 'Arka plan sesi açık');
        } else if (tool === 'mic') updateRoom(await api.toggleMute(room.id));
        else if (tool === 'members') openMembersSheet();
        else if (tool === 'activities') activities.openActivitiesSheet();
        else if (tool === 'game') openGameSheet();
        else if (tool === 'share') openShareSheet({ kind: 'room', room });
        else if (tool === 'red-packet') openRedPacketSheet({ roomId: room.id, me });
        else if (tool === 'wheel') openWheelSheet({ me });
        else if (tool === 'settings') openRoomSettingsSheet();
        else if (tool === 'close-room') openCloseRoomSheet();
        else if (tool === 'report') openReportSheet('room', room.id, room.title);
      } catch (error) {
        toast(error.message, 'error');
      }
    });
  }

  function openMoreSheet() {
    const sheet = openSheet(`
      <div class="menu-list">
        <button data-menu="share">${icon('share', 20)} Odayı paylaş</button>
        ${isModerator() ? `<button data-menu="music">${icon('play', 20)} Müzik</button>` : ''}
        <button data-menu="music-sound">${music.muted ? '🔇 Müziği aç' : '🎶 Müziği kapat'}</button>
        <button data-menu="announcement">${icon('bell', 20)} Oda duyurusu</button>
        <button data-menu="members">${icon('users', 20)} Odadakiler</button>
        ${isModerator() ? `<button data-menu="settings">${icon('edit', 20)} Oda ayarları</button>` : ''}
        ${roleOf(me.id) === 'host'
          ? `<button data-menu="close-room" class="is-danger">${icon('lock', 20)} Odayı kapat</button>`
          : `<button data-menu="report">${icon('close', 20)} Odayı şikâyet et</button>`}
        <button data-menu="leave" class="is-danger">${icon('logout', 20)} Odadan çık</button>
      </div>`, { className: 'sheet-dark' });
    sheet.el.addEventListener('click', (event) => {
      const item = event.target.closest('[data-menu]');
      if (!item) return;
      sheet.close();
      const { menu } = item.dataset;
      if (menu === 'leave') roomSession.exit();
      else if (menu === 'announcement') toast(room.announcement);
      else if (menu === 'members') openMembersSheet();
      else if (menu === 'settings') openRoomSettingsSheet();
      else if (menu === 'close-room') openCloseRoomSheet();
      else if (menu === 'report') openReportSheet('room', room.id, room.title);
      else if (menu === 'music') openMusicSheet({ roomId: room.id, player: music, canManage: isModerator() });
      else if (menu === 'music-sound') {
        music.setMuted(!music.muted);
        toast(music.muted ? 'Arka plan sesi kapalı' : 'Arka plan sesi açık');
      } else if (menu === 'share') openShareSheet({ kind: 'room', room });
    });
  }

  // ─── OLAYLAR ───────────────────────────────────────────────────────────────
  root.addEventListener('click', async (event) => {
    const seatBtn = event.target.closest('[data-seat]');
    if (seatBtn) {
      const seat = room.seats[Number(seatBtn.dataset.seat)];
      if (!seat.user && isModerator()) return openSeatAdminSheet(seat);
      if (seat.is_locked) return toast('Bu koltuk yönetici tarafından kilitlendi.');
      if (!seat.user) {
        try {
          updateRoom(await api.takeSeat(room.id, seat.index));
          toast('Koltuğa oturdun. Mikrofonun açık.', 'success');
        } catch (error) {
          toast(error.message, 'error');
        }
        return;
      }
      return seat.user.id === me.id ? openMySeatSheet() : openUserSheet(seat.user);
    }

    const chatLine = event.target.closest('[data-message-id]');
    if (chatLine) {
      const message = chatMessages.get(chatLine.dataset.messageId);
      if (message) openMessageSheet(message);
      return;
    }

    const button = event.target.closest('[data-action]');
    if (!button) return;
    const { action } = button.dataset;

    if (action === 'leave') roomSession.exit();
    // Küçült: oda arka planda açık kalır, önceki sayfaya dönülür
    else if (action === 'minimize') goBack('#/rooms');
    else if (action === 'more') openMoreSheet();
    else if (action === 'share') openShareSheet({ kind: 'room', room });
    else if (action === 'tools') openRoomTools();
    else if (action === 'gift') openGiftSheet();
    else if (action === 'game') openGameSheet();
    else if (action === 'members') openMembersSheet();
    else if (action === 'announcement') toast(room.announcement);
    else if (action === 'chest') claimChest();
    else if (action === 'activities') activities.openActivitiesSheet();
    else if (action === 'voice-reconnect') voice?.reconnect ? voice.reconnect() : startVoice();
    else if (action === 'toggle-mic') updateRoom(await api.toggleMute(room.id));
    else if (action === 'emoji') {
      const input = root.querySelector('#room-bar input');
      input.value += '😊';
      input.focus();
    } else if (action === 'follow-room') {
      button.disabled = true;
      try {
        const { is_following } = await api.toggleRoomFollow(room.id);
        room.is_following = is_following;
        button.classList.toggle('is-on', is_following);
        button.setAttribute('aria-label', is_following ? 'Takipten çık' : 'Odayı takip et');
        toast(is_following ? 'Oda takip edildi' : 'Oda takipten çıkarıldı');
      } catch (error) {
        toast(error.message, 'error');
      } finally {
        button.disabled = false;
      }
    }
  });

  root.querySelector('#room-bar').addEventListener('submit', (event) => {
    event.preventDefault();
    const input = event.target.elements.text;
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    channel.send('chat:message', { text });
  });

  channel
    .on('chat:message', addMessage)
    .on('gift:sent', showGift)
    .on('room:user_joined', onUserJoined)
    .on('room:chest_updated', ({ chest: next }) => updateChest(next))
    .on('room:chest_claimed', ({ user, coins }) => {
      if (user.id !== me.id) addSystemLine(`🎁 <b>${esc(user.display_name)}</b> sandıktan ${formatCoins(coins)} coin kaptı`);
    })
    .on('game:dice_rolled', (roll) => {
      if (roll.user.id === me.id && pendingDiceRoll) pendingDiceRoll(roll);
      else addDiceLine(roll);
    })
    .on('room:seats_updated', ({ seats }) => {
      // Yayın herkese aynı gider, kişiye özel `is_following` içermez; bildiğimizi koruyoruz
      const known = new Map(room.seats.filter((s) => s.user).map((s) => [s.user.id, s.user]));
      const hadSeat = Boolean(mySeat());
      updateRoom({
        ...room,
        seats: seats.map((s) => (s.user ? { ...s, user: { ...s.user, is_following: Boolean(known.get(s.user.id)?.is_following) } } : s)),
      });
      if (justReconnected && hadSeat && !mySeat()) toast('Bağlantın uzun süre koptuğu için koltuktan kalktın.', 'error');
      justReconnected = false;
    })
    .on('game:roulette_started', ({ round_id: roundId, started_by: startedBy, betting_seconds: seconds }) => {
      Object.assign(roulette, { roundId, endsAt: Date.now() + seconds * 1000, last: null });
      roulette.bets.clear();
      addSystemLine(`🎡 <b>${esc(startedBy.display_name)}</b> rulet turu başlattı, ${Math.round(seconds)} sn içinde renk seç! <button class="chat-join" data-action="game">Katıl</button>`);
      rouletteView?.render();
    })
    .on('game:roulette_bet_placed', ({ round_id: roundId, user, color }) => {
      if (roundId !== roulette.roundId) return;
      roulette.bets.set(user.id, { user, color });
      rouletteView?.render();
    })
    .on('game:roulette_result', (result) => {
      Object.assign(roulette, { roundId: null, last: result });
      const names = result.winners.map((w) => esc(w.display_name)).join(', ');
      addSystemLine(`🎡 Rulet: <b>${result.number} ${COLOR_LABELS[result.color]}</b> · ${names ? `Kazananlar: <b>${names}</b>` : 'kimse bilemedi'}`);
      if (result.winners.some((w) => w.id === me.id)) toast(`🎉 Rulette kazandın! ${result.number} ${COLOR_LABELS[result.color]}`, 'success');
      rouletteView?.render();
    })
    .on('room:roles_updated', ({ admin_ids, vip_ids }) => {
      updateRoom({ ...room, admin_ids, vip_ids });
    })
    .on('room:user_kicked', ({ user }) => {
      if (user.id === me.id) return leaveBecauseKicked();
      voice?.removePeer(user.id);
      addSystemLine(`<b>${esc(user.display_name)}</b> odadan çıkarıldı`);
    })
    .on('chat:history', ({ messages }) => {
      messages.forEach(addMessage);
      // Sunucu bizi odaya ekledikten sonra bunu gönderir; ses izni de odada olmayı şart koşuyor.
      // Yeniden bağlanınca tekrar gelir, ses o zaman kendi bağlantısını zaten koruyor.
      if (!voiceStarted) {
        voiceStarted = true;
        startVoice();
      }
    })
    .on('chat:message_deleted', ({ message_id: messageId }) => removeMessage(messageId))
    .on('room:chat_muted', ({ user, seconds }) => {
      if (seconds) chatMutedUntil.set(user.id, Date.now() + seconds * 1000);
      else chatMutedUntil.delete(user.id);
      if (user.id === me.id) toast(seconds ? `Sohbette ${Math.round(seconds / 60)} dakika susturuldun.` : 'Artık yazabilirsin.', seconds ? 'error' : 'success');
      else if (seconds) addSystemLine(`<b>${esc(user.display_name)}</b> sohbette susturuldu`);
    })
    .on('room:seat_invite', openSeatInviteSheet)
    .on('room:updated', applyRoomSettings)
    .on('room:closed', leaveBecauseClosed)
    .on('error', ({ code, detail }) => {
      if (code === 'room_banned') leaveBecauseKicked();
      else if (code === 'session_replaced') leaveBecauseReplaced(detail);
      else if (code === 'password_required') {
        toast(detail, 'error');
        roomSession.exit();
      }
      else toast(detail, 'error');
    })
    .on('room:listener_count', ({ listener_count }) => {
      root.querySelector('#listener-count').textContent = listener_count;
      root.querySelector('#audience-more').textContent = `+${Math.max(0, listener_count - audience.length)}`;
    })
    .on('room:user_left', ({ user_id: userId }) => voice?.removePeer(userId))
    .on('connection:reopened', () => {
      justReconnected = true;
      voice?.report('socket_reconnected');
    });

  // Hem `room:user_kicked` hem bağlantının 4403 ile kapanması buraya gelir; bir kez çalışsın
  let kicked = false;
  function leaveBecauseKicked() {
    if (kicked) return;
    kicked = true;
    toast('Bu odadan çıkarıldın.', 'error');
    roomSession.exit();
  }

  function leaveBecauseReplaced(detail) {
    toast(detail, 'error');
    roomSession.exit();
  }

  // Oda sahibi odayı kapattı (ya da kapatan biziz)
  let closed = false;
  function leaveBecauseClosed() {
    if (closed) return;
    closed = true;
    toast('Oda kapatıldı.');
    roomSession.exit();
  }

  activities = mountRoomActivities({ root, getRoom: () => room, me, channel, isModerator, addSystemLine });
  // Oda müziği: her cihaz kendisi çalar, sunucu saniyeyi söyler (bkz. music.js)
  const music = createMusicPlayer({
    roomId: room.id, channel, chipEl: root.querySelector('#music-chip'),
    onChipClick: () => onMusicChip(music, isModerator()),
  });
  renderSeats();
  // Duyuru sohbetin başında kart olarak durur (eskiden üstte "Duyuru" düğmesiydi)
  if (room.announcement) {
    chatEl.insertAdjacentHTML('beforeend', `<div class="chat-announce" id="chat-announce"><b>Duyuru</b><p>${esc(room.announcement)}</p></div>`);
  }
  if (room.welcome_message) addSystemLine(`👋 ${esc(room.welcome_message)}`);
  // Kırmızı zarflar: sağ kenarda, açılınca dokunup kap
  const redPackets = mountRedPackets({ roomId: room.id, channel, stackEl: root.querySelector('#red-packets'), me, addLine: addSystemLine });

  return () => {
    isDisposed = true;
    fx.destroy();
    clearInterval(chestTimer);
    activities.dispose();
    music.dispose();
    redPackets.dispose();
    voice?.close();
    channel.close();
  };
}


// Şifreli oda kapısı: şifre doğru girilene kadar odaya bağlanılmaz. true = açıldı, false = vazgeçti.
function askRoomPassword(root, room) {
  return new Promise((resolve) => {
    root.innerHTML = `
      <div class="room-lock">
        <a class="icon-btn icon-btn-plain" href="#/rooms" data-back aria-label="Geri">${icon('chevron-left', 22)}</a>
        <img class="room-lock-cover" src="${esc(room.cover_url || '')}" alt="" />
        <h1>🔒 ${esc(room.title)}</h1>
        <p class="muted">Bu oda şifreli. Oda sahibinden aldığın şifreyi yaz.</p>
        <form id="room-lock-form">
          <input class="input room-lock-input" name="password" inputmode="numeric" maxlength="6" autocomplete="off" placeholder="••••" required />
          <button class="btn btn-primary btn-block">Odaya gir</button>
        </form>
      </div>`;
    const form = root.querySelector('#room-lock-form');
    form.elements.password.focus();
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const button = form.querySelector('button');
      button.disabled = true;
      try {
        await api.unlockRoom(room.id, form.elements.password.value.trim());
        root.innerHTML = '<div class="loading"><div class="spinner"></div></div>';
        resolve(true);
      } catch (error) {
        button.disabled = false;
        form.elements.password.value = '';
        toast(error.message, 'error');
      }
    });
    root.querySelector('[data-back]').addEventListener('click', () => resolve(false));
  });
}

// Ana sayfa (alt çubukta "Muti"). Yukarıdan aşağı (2026-12-07 yeni düzen, turkuaz tema):
//   üst çubuk: avatarım, bakiye (+), mağaza · görevler, arama
//   → günlük giriş şeridi (bugünkü ödül alınmadıysa "Al")
//   → Klasik oyunlar: üç sütun; 8 oyun + "Diğer oyunlar" (hepsi alttan açılan panelde).
//     Kart görselleri kodla çizilir (`GAME_ART`), emoji yalnızca çizimi olmayan "yakında" oyunlarda.
//   → Arkadaş bul: Çevrimiçi / Yeni gelenler / Yakınımda + Tanışma odası (kategori "new_people")
//     + kişi mozaiği; "Tümü" → #/friends
//   → Etkinlikler: süren ve yaklaşan etkinlikler, yana kayan kartlar.
// Odaların tamamı, Yayın odam, Ajans ve Popüler ayrı "Odalar" sekmesinde (rooms.js).
import { api } from '../api.js';
import { esc, icon, avatarImg, formatCoins, toast, openSheet } from '../ui.js';
import { coinPill } from './components.js';
import { openCreateRoomSheet } from './create-room.js';
import { maybeShowCheckin } from './tasks.js';
import { DISCOVER_TABS, discoverEmpty, friendMosaic, waveAt } from './friend-cards.js';
import { metricLabel, timeLabel } from './events.js';

// Oyun vitrini. `inRoom`: bugün oda içinden oynanabilenler; diğerleri yalnızca görsel ("Yakında").
// DEMO: oyun görselleri renk + emoji; kendi oyun görsellerimiz gelince `art-*` sınıfları görsel olur.
const GAMES = [
  { id: 'okey101', name: '101 Okey', emoji: '🀄', quick: true },
  { id: 'backgammon', name: 'Tavla', emoji: '🎲', quick: true },
  { id: 'batak', name: 'Batak', emoji: '♠️', quick: true },
  { id: 'billiards', name: 'Bilardo', emoji: '🎱', quick: true },
  { id: 'ludo', name: 'Ludo', emoji: '🎲', quick: true },
  { id: 'wordconnect', name: 'Kelime Yarışı', emoji: '🔤', quick: true },
  { id: 'connect4', name: 'Dört Bağla', emoji: '🔴', quick: true },
  { id: 'rps', name: 'Taş Kağıt Makas', emoji: '✂️', quick: true },
  { id: 'roulette', name: 'Rulet', emoji: '🎡', inRoom: true },
  { id: 'domino', name: 'Domino', emoji: '🁣' },
  { id: 'uno', name: 'UNO', emoji: '🃏' },
  { id: 'chess', name: 'Satranç', emoji: '♟️' },
  { id: 'carrom', name: 'Carrom', emoji: '🥏' },
  { id: 'draw', name: 'Çiz Tahmin Et', emoji: '🎨' },
  { id: 'werewolf', name: 'Kurt Adam', emoji: '🐺' },
  { id: 'mines', name: 'Mayın Tarlası', emoji: '💣' },
  { id: 'song', name: 'Şarkı Tahmini', emoji: '🎵' },
  { id: 'match', name: 'Eşleştirme', emoji: '🧩' },
];
const FRONT_GAMES = 8;      // ana sayfada görünen; kalanı "Diğer oyunlar"
const ICON3D = 'assets/icons3d';   // CC0 3D ikonlar (bkz. assets/icons3d/CREDITS.md)

// Oyun kartı çizimleri: hepsi HTML + CSS (app.css "Oyun kartı çizimleri"); lisans derdi olmayan kendi çizimimiz
const tile = (n, color, cls = '') => `<span class="ga-tile ${cls}" style="color:${color}">${n}</span>`;
const pips = (cells) => cells.map(([r, c]) => `<i style="grid-area:${r}/${c}"></i>`).join('');
const GAME_ART = {
  okey101: `<span class="ga-tiles">${tile(7, '#d7262e')}${tile(8, '#1f55d8', 'is-up')}${tile(9, '#15151f')}</span>`,
  backgammon: `<span class="ga-dice"><span class="ga-die">${pips([[1, 1], [2, 2], [3, 3], [1, 3], [3, 1]])}</span><span class="ga-die is-b">${pips([[1, 1], [3, 3]])}</span></span>`,
  batak: '<span class="ga-cards"><span class="ga-card">A<br>♠</span><span class="ga-card is-red">K<br>♥</span><span class="ga-card">Q<br>♣</span></span>',
  billiards: '<span class="ga-balls"><span class="ga-ball"></span><span class="ga-ball is-1"></span></span>',
  ludo: '<span class="ga-pawns"><i style="--p:#ff4d4d"></i><i style="--p:#ffd23f" class="is-up"></i><i style="--p:#2fcb8a"></i><i style="--p:#3b82f6"></i></span>',
  wordconnect: '<span class="ga-letters"><b>K</b><b class="is-up">E</b><b>L</b></span>',
  connect4: `<span class="ga-c4">${'..y..r.y.yrr'.split('').map((c) => `<i class="${c === '.' ? '' : `is-${c}`}"></i>`).join('')}</span>`,
  rps: `<img class="ga-3d" src="${ICON3D}/magic-trick.webp" alt="" />`,
};

// Üç sütunlu büyük oyun kartı: çizim üstte, adı altta
const gameCard = (g) => `
  <button class="game-card art-${g.id}" data-game="${g.id}">
    ${g.inRoom || g.quick ? '' : '<em class="game-tag game-tag-soon">Yakında</em>'}
    <span class="game-art">${GAME_ART[g.id] || `<i>${g.emoji}</i>`}</span>
    <b>${esc(g.name)}</b>
  </button>`;

// Oyuna dokununca: hızlı oyunsa oyun ekranı (rakip eşleşmesi), odada oynanıyorsa oyun odaları, değilse "yakında"
function openGame(gameId) {
  const item = GAMES.find((g) => g.id === gameId);
  if (!item) return;
  if (item.quick) {
    location.hash = `#/play/${item.id}`;
  } else if (item.inRoom) {
    location.hash = '#/rooms?filter=game&jump=1';
    toast(`${item.name} odada oynanır: bir odaya gir, alttaki oyun düğmesine dokun`);
  } else {
    toast(`${item.name} yakında geliyor`);
  }
}

function openAllGames() {
  const sheet = openSheet(`
    <h2 class="sheet-title">Bütün oyunlar</h2>
    <div class="game-grid game-grid-sheet">${GAMES.map(gameCard).join('')}</div>`, { className: 'sheet-tall' });
  sheet.el.addEventListener('click', (event) => {
    const game = event.target.closest('[data-game]');
    if (!game) return;
    sheet.close();
    openGame(game.dataset.game);
  });
}

// Tanışma odası: "Yeni İnsanlar" kategorisindeki en kalabalık açık oda
function meetCard(room) {
  const count = room ? room.listener_count : 0;
  return `
    <button class="meet-card" data-action="meet">
      <img src="${ICON3D}/chat-bubble.webp" alt="" />
      <span class="meet-text">
        <b>Tanışma odası</b>
        <small>Herkes yeni, herkes konuşmaya açık</small>
        <small class="meet-count">${count ? `${count} kişi sohbette` : 'Odayı ilk sen aç'}</small>
      </span>
      <span class="meet-join">Katıl</span>
    </button>`;
}

// Etkinlik kartı: renkli üst (başlık + 3D ikon + kalan süre), altta tür ve 1. ödül
const EVENT_ICONS = ['crown', 'trophy', 'medal', 'star'];
function eventTile(event, index) {
  const first = event.prizes?.[0];
  return `
    <a class="event-tile tone-${index % 4}" href="#/event/${event.id}">
      <span class="event-tile-cover">
        <b>${esc(event.title)}</b>
        <img src="${ICON3D}/${EVENT_ICONS[index % EVENT_ICONS.length]}.webp" alt="" />
        <em>${timeLabel(event)}</em>
      </span>
      <span class="event-tile-body">
        <small>${esc(metricLabel(event) || event.description || '')}</small>
        ${first?.coins ? `<strong><img src="${ICON3D}/3d-coin.webp" alt="" />${formatCoins(first.coins)}</strong>` : ''}
      </span>
    </a>`;
}

// Günlük giriş şeridi: alınmadıysa ödülü söyler ve "Al" düğmesi; alındıysa görevlere götürür
function checkinBanner(status) {
  if (!status) return '';
  const coins = status.rewards[status.day - 1] || 0;
  return status.claimed_today
    ? `<a class="promo-banner is-done" href="#/tasks">
         <span class="promo-banner-icon">${icon('target', 22)}</span>
         <span class="promo-banner-text"><b>Günlük ödülünü aldın</b><small>Görevleri tamamla, daha çok coin kazan</small></span>
         <span class="btn btn-sm btn-soft">Görevler</span>
       </a>`
    : `<div class="promo-banner">
         <span class="promo-banner-icon">🎁</span>
         <span class="promo-banner-text"><b>${status.day}. gün giriş ödülün hazır</b><small>Bugün al: +${formatCoins(coins)} coin · art arda gel, ödül büyüsün</small></span>
         <button class="btn btn-sm btn-primary" data-action="checkin">Al</button>
       </div>`;
}

export async function renderHome(root) {
  const [me, checkin] = await Promise.all([
    api.getMe(),
    api.getCheckin().catch(() => null),
  ]);
  let friendTab = 'online';
  let meetRoom = null;

  root.innerHTML = `
    <header class="home-head">
      <a class="home-me" href="#/profile" aria-label="Profilim">${avatarImg(me, 'avatar-sm')}</a>
      ${coinPill(me.coin_balance)}
      <a class="icon-btn icon-btn-plain" href="#/store" aria-label="Mağaza"><img class="icon-3d" src="${ICON3D}/gift.webp" alt="" /></a>
      <div class="topbar-actions">
        <a class="icon-btn icon-btn-plain" href="#/tasks" aria-label="Görevler"><img class="icon-3d" src="${ICON3D}/target.webp" alt="" /></a>
        <a class="icon-btn icon-btn-plain" href="#/explore?focus=1" aria-label="Ara">${icon('search', 22)}</a>
      </div>
    </header>

    <div id="checkin-slot">${checkinBanner(checkin)}</div>

    <section class="home-section">
      <div class="section-head"><h2>Klasik oyunlar</h2><button class="btn btn-sm btn-soft" data-action="create-room">Özel oda ${icon('plus', 14)}</button></div>
      <div class="game-grid">
        ${GAMES.slice(0, FRONT_GAMES).map(gameCard).join('')}
        <button class="game-card game-card-more" data-action="all-games"><span class="game-art"><img class="ga-3d" src="${ICON3D}/puzzle.webp" alt="" /></span><b>Diğer oyunlar</b></button>
      </div>
    </section>

    <section class="home-section">
      <div class="section-head"><h2>Arkadaş bul</h2><a href="#/friends">Tümü ${icon('chevron-right', 13)}</a></div>
      <div class="seg-tabs" role="tablist">
        ${DISCOVER_TABS.map((t) => `<button class="seg-tab ${t.id === friendTab ? 'is-active' : ''}" data-friend-tab="${t.id}" role="tab">${t.label}</button>`).join('')}
      </div>
      <div id="meet-slot">${meetCard(null)}</div>
      <div id="friends-slot" class="friends-slot"><div class="friend-mosaic is-loading"><span></span><span></span><span></span></div></div>
    </section>

    <section class="home-section" id="events-section" hidden>
      <div class="section-head"><h2>Etkinlikler</h2><a href="#/events">Tümü ${icon('chevron-right', 13)}</a></div>
      <div class="event-tiles" id="events-slot"></div>
    </section>`;

  const friendsSlot = root.querySelector('#friends-slot');
  async function loadFriends(tab) {
    friendTab = tab;
    root.querySelectorAll('[data-friend-tab]').forEach((b) => b.classList.toggle('is-active', b.dataset.friendTab === tab));
    try {
      const users = await api.discoverUsers(tab, 6);
      if (friendTab !== tab) return;      // bu arada başka sekmeye geçildi
      friendsSlot.innerHTML = friendMosaic(users) || discoverEmpty(tab);
    } catch {
      friendsSlot.innerHTML = '<p class="friend-empty">Liste yüklenemedi. Sayfayı yenileyip tekrar dene.</p>';
    }
  }
  loadFriends(friendTab);

  // Tanışma odası ve etkinlikler sayfayı bekletmez; gelince yerine oturur
  api.listRooms({ category: 'new_people', limit: 20 }).then((rooms) => {
    meetRoom = [...rooms].sort((a, b) => b.listener_count - a.listener_count)[0] || null;
    root.querySelector('#meet-slot').innerHTML = meetCard(meetRoom);
  }).catch(() => {});
  api.listEvents().then((events) => {
    const live = events.filter((e) => e.status !== 'ended').slice(0, 6);
    if (!live.length) return;
    root.querySelector('#events-slot').innerHTML = live.map(eventTile).join('');
    root.querySelector('#events-section').hidden = false;
  }).catch(() => {});

  root.addEventListener('click', async (event) => {
    const action = event.target.closest('[data-action]')?.dataset.action;
    if (action === 'create-room') return openCreateRoomSheet();
    if (action === 'all-games') return openAllGames();
    if (action === 'meet') {
      if (meetRoom) location.hash = `#/room/${meetRoom.id}`;
      else openCreateRoomSheet();
      return;
    }
    const tab = event.target.closest('[data-friend-tab]')?.dataset.friendTab;
    if (tab) return loadFriends(tab);
    if (await waveAt(event)) return;
    if (action === 'checkin') {
      const button = event.target.closest('[data-action]');
      button.disabled = true;
      try {
        const result = await api.claimCheckin();
        toast(`🎉 ${result.day}. gün ödülü: +${formatCoins(result.coins)} coin`, 'success');
        root.querySelector('.coin-pill b').textContent = formatCoins(result.coin_balance);
        root.querySelector('#checkin-slot').innerHTML = checkinBanner({ ...checkin, claimed_today: true });
      } catch (error) {
        toast(error.message, 'error');
        button.disabled = false;
      }
      return;
    }
    const game = event.target.closest('[data-game]');
    if (game) openGame(game.dataset.game);
  });

  // Bugünkü giriş ödülü alınmadıysa günde bir kez hatırlat
  maybeShowCheckin();
}

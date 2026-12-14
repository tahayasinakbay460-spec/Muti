// Ana sayfa (alt çubukta "Muti"). Yukarıdan aşağı (2026-12-07 yeni düzen, turkuaz tema):
//   üst çubuk: avatarım, bakiye (+), mağaza · görevler, arama
//   → günlük giriş şeridi (bugünkü ödül alınmadıysa "Al")
//   → Klasik oyunlar: üç sütun; 8 oyun + "Diğer oyunlar" (hepsi alttan açılan panelde).
//   → Etkinlikler: kutu içinde iki sütun afiş kart; süren/yaklaşan etkinlikler, az ise sabit kısayollar
//     (görevler, sıralama, VIP) — bölüm hiç boş kalmaz
//   → Tanışma odası (kategori "new_people") + Önerilen arkadaşlar (4 kart) + "Arkadaş ara" → #/friends
// Odaların tamamı, Yayın odam, Ajans ve Popüler ayrı "Odalar" sekmesinde (rooms.js).
import { api } from '../api.js';
import { esc, icon, avatarImg, formatCoins, toast, openSheet } from '../ui.js';
import { coinPill } from './components.js';
import { openCreateRoomSheet } from './create-room.js';
import { maybeShowCheckin } from './tasks.js';
import { discoverEmpty, suggestCard, waveAt } from './friend-cards.js';
import { metricLabel, timeLabel } from './events.js';
import { GAME_ART, GAME_LOGO } from './game-art.js';

// Oyun vitrini. `inRoom`: bugün oda içinden oynanabilenler; diğerleri yalnızca görsel ("Yakında").
// DEMO: oyun görselleri renk + emoji; kendi oyun görsellerimiz gelince `art-*` sınıfları görsel olur.
const GAMES = [
  { id: 'okey101', name: '101 Okey', emoji: '🀄', quick: true },
  { id: 'backgammon', name: 'Tavla', emoji: '🎲', quick: true },
  { id: 'batak', name: 'Batak', emoji: '♠️', quick: true },
  { id: 'billiards', name: 'Bilardo', emoji: '🎱', quick: true },
  { id: 'ludo', name: 'Ludo', emoji: '🎲', quick: true },
  { id: 'wordconnect', name: 'Kelime Bulmaca', emoji: '🔤', quick: true },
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

// Üç sütunlu büyük oyun kartı: çizim üstte, adı altta
const gameCard = (g) => `
  <button class="game-card art-${g.id}" data-game="${g.id}">
    ${g.inRoom || g.quick ? '' : '<em class="game-tag game-tag-soon">Yakında</em>'}
    <span class="game-art">${GAME_ART[g.id] || `<i>${g.emoji}</i>`}</span>
    ${GAME_LOGO[g.id] ? `<strong class="game-logo">${GAME_LOGO[g.id]}</strong>` : ''}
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

// Etkinlik afişi: renkli üst (3D ikon + kalın başlık), altında kısa açıklama
const EVENT_ICONS = ['crown', 'trophy', 'medal', 'star'];
const promoTile = ({ href, title, text, iconName, tone }) => `
  <a class="promo-card tone-${tone}" href="${href}">
    <span class="promo-card-art"><img src="${ICON3D}/${iconName}.webp" alt="" /><b>${esc(title)}</b></span>
    <small>${esc(text)}</small>
  </a>`;
// Etkinlik azsa boş kalmasın: her zaman var olan şeyler
const STANDING_PROMOS = [
  { href: '#/tasks', title: 'Günlük görevler', text: 'Görevleri bitir, her gün coin kazan', iconName: 'target' },
  { href: '#/leaderboard', title: 'Haftanın yıldızları', text: 'Sıralamada ilk 3’e gir, ödülü kap', iconName: 'trophy' },
  { href: '#/vip', title: 'VIP ayrıcalıkları', text: 'Çerçeve, giriş efekti, özel ID', iconName: 'crown' },
];
function eventPromos(events) {
  const live = events.filter((e) => e.status !== 'ended').slice(0, 4).map((e, i) => ({
    href: `#/event/${e.id}`, title: e.title, text: `${timeLabel(e)} · ${metricLabel(e) || e.description || ''}`, iconName: EVENT_ICONS[i % EVENT_ICONS.length],
  }));
  const list = [...live, ...STANDING_PROMOS].slice(0, Math.max(2, live.length + (live.length % 2)));
  return list.map((item, i) => promoTile({ ...item, tone: i % 4 })).join('');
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
        <button class="game-card game-card-more" data-action="all-games"><span class="game-art">${GAME_ART.more}</span><strong class="game-logo">DAHA FAZLA</strong><b>Diğer oyunlar</b></button>
      </div>
    </section>

    <section class="promo-panel">
      <a class="promo-panel-head" href="#/events"><h2>Etkinlikler</h2>${icon('chevron-right', 16)}</a>
      <div class="promo-grid" id="events-slot">${eventPromos([])}</div>
    </section>

    <section class="home-section">
      <div class="section-head"><h2>Önerilen arkadaşlar</h2></div>
      <div id="meet-slot">${meetCard(null)}</div>
      <div class="suggest-grid" id="friends-slot">${'<span class="suggest-skeleton"></span>'.repeat(4)}</div>
      <a class="friend-search-btn" href="#/friends">${icon('search', 18)} Arkadaş ara</a>
    </section>`;

  const friendsSlot = root.querySelector('#friends-slot');
  api.discoverUsers('online', 4)
    .then((users) => { friendsSlot.innerHTML = users.map(suggestCard).join('') || discoverEmpty('online'); })
    .catch(() => { friendsSlot.innerHTML = '<p class="friend-empty">Liste yüklenemedi. Sayfayı yenileyip tekrar dene.</p>'; });

  // Tanışma odası ve etkinlikler sayfayı bekletmez; gelince yerine oturur
  api.listRooms({ category: 'new_people', limit: 20 }).then((rooms) => {
    meetRoom = [...rooms].sort((a, b) => b.listener_count - a.listener_count)[0] || null;
    root.querySelector('#meet-slot').innerHTML = meetCard(meetRoom);
  }).catch(() => {});
  api.listEvents().then((events) => {
    root.querySelector('#events-slot').innerHTML = eventPromos(events);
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

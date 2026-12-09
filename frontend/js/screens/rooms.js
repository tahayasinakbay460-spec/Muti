// Odalar sekmesi (alt çubuğun ortasındaki büyük düğme). Üç üst sekme:
//   Ben    → büyük "Odam" kartı (yoksa "Kendi odanı aç") → üç 3D ikonlu kısayol (Yayın odam, Ajans,
//            Yayıncı ol) → "Son girdiklerim / Takip ettiklerim" yazı sekmeleri, odalar satır satır.
//   Keşfet → iki sıralama kartı (Top Oda, Zenginler) → yazı sekmeleri: Tümü · ülke seçici (🇹🇷 Türkiye ▾,
//            dokununca bütün ülkeler listelenir) · Oyun · PK · Sohbet...  → satır satır oda listesi, aşağı
//            indikçe uzar. (2026-12-07: büyük kare "Popüler" kartları kullanıcı isteğiyle kalktı.)
//   Canlı  → yalnızca şu an yayında olan kameralı yayınlar: iki sütun dik kart, yayıncının fotoğrafı
//            kartı kaplar (2026-12-09 kullanıcı kararı; sesli odalar Keşfet'te).
// Solda avatarım, sağ üstte arama. Oda açmak "Yayın odam" ekranından ya da Ben'den yapılır.
import { api } from '../api.js';
import { CATEGORY_LABELS } from '../config.js';
import { COUNTRY_CODES, countryName, flagEmoji } from '../countries.js';
import { esc, icon, avatarImg, formatCoins, formatCount, levelBadge, openSheet, toast } from '../ui.js';
import { openCreateRoomSheet } from './create-room.js';
import { hostTileInfo, openAgencyContactSheet, openHostApplySheet } from './host-sheets.js';

// Liste üstündeki filtreler. `pk` gerçek bir kategori değil: sunucu PK'si süren odaları verir.
const FILTERS = [
  { id: 'for_you', label: 'Tümü' },
  { id: 'game', label: 'Oyun' },
  { id: 'pk', label: 'PK' },
  { id: 'chat', label: 'Sohbet' },
  { id: 'music', label: 'Müzik' },
  { id: 'new_people', label: 'Yeni İnsanlar' },
];
const TABS = [
  { id: 'mine', label: 'Ben' },
  { id: 'explore', label: 'Keşfet' },
  { id: 'live', label: 'Canlı' },
];

const PAGE_SIZE = 20;

export const seatedAvatars = (room, max = 4) => room.seats.filter((s) => s.user).slice(0, max).map((s) => avatarImg(s.user, 'avatar-xs')).join('');
export const statusPill = (room) => (room.camera_user_id ? '<span class="pill pill-live">🎥 CANLI</span>'
  : room.has_pk ? '<span class="pill pill-pk">PK</span>' : room.is_live ? '<span class="pill pill-live">CANLI</span>' : '');
export const listenerCount = (room) => `<span class="eq"><i></i><i></i><i></i></span>${formatCount(room.listener_count)}`;

// Satır: solda kare kapak, ortada ad + duyuru + yayıncı, sağda PK rozeti ve kişi sayısı
function roomRow(room) {
  return `
    <a class="room-row" href="#/room/${room.id}">
      <span class="room-row-cover">
        <img src="${esc(room.cover_url)}" alt="" loading="lazy" />
      </span>
      <span class="room-row-body">
        <b>${esc(room.title)}</b>
        <small>${esc(room.announcement || CATEGORY_LABELS[room.category] || '')}</small>
        <span class="room-row-meta">${avatarImg(room.host, 'avatar-xs')}<span>${esc(room.host.display_name)}</span>${levelBadge(room.host.level)}<span class="room-tag">${esc(CATEGORY_LABELS[room.category] || 'Sohbet')}</span></span>
      </span>
      <span class="room-row-side">
        ${room.camera_user_id ? '<span class="pill pill-live">🎥</span>' : ''}
        ${room.has_pk ? '<span class="pill pill-pk">PK</span>' : ''}
        <span class="room-row-count">${listenerCount(room)}</span>
      </span>
    </a>`;
}

// Canlı sekmesi kartı (dik 3:4): yayıncının profil fotoğrafı kartı kaplar; fotoğrafı yoksa yayın kapağı,
// o da yoksa adının baş harfi renkli zeminde. Üstte CANLI + izleyici sayısı, altta ad, bayrak, başlık.
function liveCard(room) {
  const host = room.host;
  const photo = host.avatar_url || room.cover_url;
  const hue = ((Number(host.id) || 0) * 47) % 360;
  return `
    <a class="live-card" href="#/live/${room.id}" style="--hue:${hue}deg">
      ${photo ? `<img class="live-card-photo" src="${esc(photo)}" alt="" loading="lazy" />`
        : `<span class="live-card-initial">${esc((host.display_name || '?').trim().charAt(0).toUpperCase())}</span>`}
      <span class="live-card-top">
        <span class="live-card-badge"><span class="eq"><i></i><i></i><i></i></span>CANLI</span>
        <span class="live-card-viewers">${icon('eye', 13)}${formatCount(room.listener_count)}</span>
      </span>
      ${room.has_pk ? '<span class="pill pill-pk live-card-pk">PK</span>' : ''}
      <span class="live-card-foot">
        <span class="live-card-name"><b>${esc(host.display_name)}</b>${host.country ? `<i title="${esc(countryName(host.country))}">${flagEmoji(host.country)}</i>` : ''}</span>
        <small>${esc(room.title)}</small>
      </span>
    </a>`;
}

// Keşfet'in üstündeki iki sıralama kartı: haftanın en çok hediye alan odaları ve en çok gönderenler.
// Dokununca sıralama ekranı o türle açılır.
function rankBanners(topRooms, topRich) {
  const covers = topRooms.slice(0, 3).map((e) => `<img src="${esc(e.room.cover_url)}" alt="" loading="lazy" />`).join('');
  const faces = topRich.slice(0, 3).map((e) => avatarImg(e.user, 'avatar-sm')).join('');
  return `
    <div class="rank-banners">
      <a class="rank-banner is-rooms" href="#/leaderboard?kind=rooms">
        <b>Top Oda</b>
        <span class="rank-banner-faces">${covers || '<em>Bu hafta henüz yok</em>'}</span>
        <img class="rank-banner-icon" src="assets/icons3d/trophy.webp" alt="" />
      </a>
      <a class="rank-banner is-rich" href="#/leaderboard?kind=rich">
        <b>Zenginler</b>
        <span class="rank-banner-faces">${faces || '<em>Bu hafta henüz yok</em>'}</span>
        <img class="rank-banner-icon" src="assets/icons3d/crown.webp" alt="" />
      </a>
    </div>`;
}

// Ben sekmesindeki büyük "Odam" kartı: kapak arkada, üstünde ad, kişi / takipçi / elmas ve "Odama gir"
function myRoomHero({ room, follower_count: followers, gift_diamonds: diamonds }) {
  return `
    <a class="my-room-hero" href="#/room/${room.id}">
      <img src="${esc(room.cover_url)}" alt="" />
      <span class="my-room-hero-body">
        <small>Odam · ID ${room.id}</small>
        <b>${esc(room.title)}</b>
        <span class="my-room-hero-stats">
          <span>${listenerCount(room)}</span>
          <span>${icon('heart', 13)}${formatCount(followers)}</span>
          <span>💎 ${formatCoins(diamonds)}</span>
        </span>
      </span>
      <span class="my-room-hero-enter">Odama gir ${icon('chevron-right', 15)}</span>
    </a>`;
}

// Üç kısayol (3D ikonlu kare kartlar): Yayın odam (kazanç), Ajans, Yayıncı ol (başvuru durumu).
// Ajansı olmayan için Ajans tanıtım panelini açar (ajans kurmak müşteri hizmetleriyle konuşularak olur).
function shortcutTiles(myRooms, agency, hostStatus) {
  const diamonds = myRooms.reduce((sum, r) => sum + r.gift_diamonds, 0);
  const inAgency = agency?.role || agency?.invite || agency?.application;
  let agencyHint = 'Komisyon kazan';
  if (agency?.role === 'owner') agencyHint = 'Ajansın';
  else if (agency?.role === 'member') agencyHint = agency.agency.name;
  else if (agency?.invite) agencyHint = 'Yeni davetin var';
  else if (agency?.application) agencyHint = 'Başvurun bekliyor';
  const host = hostTileInfo(hostStatus);
  return `
    <div class="mine-shortcuts">
      <a class="mine-shortcut is-broadcast" href="#/my-rooms">
        <img src="assets/icons3d/mic.webp" alt="" />
        <b>Yayın odam</b><small>${myRooms.length ? `💎 ${formatCoins(diamonds)}` : 'Odanı aç, kazan'}</small>
      </a>
      <a class="mine-shortcut is-agency" href="#/agency" ${inAgency ? '' : 'data-action="agency-contact"'}>
        <img src="assets/icons3d/travel.webp" alt="" />
        <b>Ajans</b><small>${esc(agencyHint)}</small>
      </a>
      <button class="mine-shortcut is-host" data-action="host-tile" id="host-tile">
        <img src="assets/icons3d/star.webp" alt="" />
        <b>Yayıncı ol</b><small>${esc(host.hint)}</small>
      </button>
    </div>`;
}

const MINE_LISTS = [
  { id: 'recent', label: 'Son girdiklerim', empty: 'Henüz bir odaya girmedin. Keşfet\'ten bir oda seç.' },
  { id: 'followed', label: 'Takip ettiklerim', empty: 'Henüz bir oda takip etmiyorsun. Odada kalbe dokunduğunda burada görünür.' },
];

function mineList(rooms, listId) {
  const list = MINE_LISTS.find((l) => l.id === listId);
  return rooms.map(roomRow).join('') || `<p class="room-list-empty">${esc(list.empty)}</p>`;
}

function mineView(myRooms, lists, listId, agency, hostStatus) {
  const [first, ...others] = myRooms;
  return `
    <div class="mine-top">
      ${first ? myRoomHero(first) : `
        <button class="my-room-hero my-room-create" data-action="create-room">
          <span class="my-room-create-plus">${icon('plus', 28)}</span>
          <span class="my-room-hero-body"><b>Kendi odanı aç</b><small>Ad ve tür seç, odan hemen açılsın. Gelen hediyeler elmas olarak cüzdanına geçer.</small></span>
        </button>`}
      ${others.length ? `<div class="room-list">${others.map(({ room }) => roomRow(room)).join('')}</div>` : ''}
    </div>
    ${shortcutTiles(myRooms, agency, hostStatus)}
    <div class="text-tabs mine-tabs" id="mine-tabs">
      ${MINE_LISTS.map((l) => `<button class="text-tab ${l.id === listId ? 'is-active' : ''}" data-mine-list="${l.id}">${l.label}<small>${lists[l.id].length || ''}</small></button>`).join('')}
    </div>
    <div class="room-list" id="mine-list">${mineList(lists[listId], listId)}</div>`;
}

export async function renderRooms(root, { query }) {
  const [me, myRooms, agency, countries, topRooms, topRich] = await Promise.all([
    api.getMe().catch(() => null),
    api.listMyRooms().catch(() => []),
    api.getMyAgency().catch(() => null),
    api.listRoomCountries().catch(() => []),
    api.getLeaderboard('rooms', 'week').then((b) => b.entries).catch(() => []),
    api.getLeaderboard('rich', 'week').then((b) => b.entries).catch(() => []),
  ]);

  let tab = TABS.some((t) => t.id === query.tab) ? query.tab : 'explore';
  let filter = FILTERS.some((f) => f.id === query.filter) ? query.filter : 'for_you';
  // Boş = bütün ülkeler. İlk açılışta kendi ülkemde oda varsa o seçili gelir.
  const roomCount = new Map(countries.map((c) => [c.country, c.room_count]));
  let country = COUNTRY_CODES.includes(query.country) ? query.country
    : (query.country === undefined && me?.country && roomCount.has(me.country) ? me.country : '');
  let rooms = [];
  let hasMore = true;
  let isLoading = false;
  let loadToken = 0;
  let observer = null;
  let currentHostStatus = null;
  let mineLists = { recent: [], followed: [] };
  let mineListId = 'recent';

  root.innerHTML = `
    <header class="topbar rooms-head">
      ${me ? `<a class="rooms-me" href="#/profile/${me.id}" aria-label="Profilim">${avatarImg(me, 'avatar-sm')}</a>` : ''}
      <nav class="head-tabs" id="rooms-tabs">
        ${TABS.map((t) => `<button class="${t.id === tab ? 'is-active' : ''}" data-tab="${t.id}">${t.label}</button>`).join('')}
      </nav>
      <a class="icon-btn icon-btn-plain" href="#/explore?focus=1" aria-label="Oda ara">${icon('search', 22)}</a>
    </header>
    <div id="rooms-body"></div>`;
  const body = root.querySelector('#rooms-body');

  // Ülke seçici: yazı sekmelerinin ikincisi ("🇹🇷 Türkiye ▾"). Dokununca bütün ülkeler listelenir;
  // odası olan ülkeler oda sayısıyla en üstte, olmayanlar altta.
  const countryLabel = () => (country ? `${flagEmoji(country)} ${esc(countryName(country))}` : '🌐 Tüm ülkeler');
  function openCountrySheet() {
    const withRooms = countries.map((c) => c.country).filter((code) => COUNTRY_CODES.includes(code));
    const rest = COUNTRY_CODES.filter((code) => !roomCount.has(code));
    const row = (code) => `
      <button class="country-option ${code === country ? 'is-active' : ''}" data-pick-country="${code}">
        <i>${code ? flagEmoji(code) : '🌐'}</i><span>${code ? esc(countryName(code)) : 'Tüm ülkeler'}</span>
        <small>${code ? (roomCount.has(code) ? `${roomCount.get(code)} oda` : 'oda yok') : ''}</small>
        ${code === country ? icon('check', 18) : ''}
      </button>`;
    const sheet = openSheet(`
      <h2 class="sheet-title">Ülke seç</h2>
      <div class="country-list">${row('')}${withRooms.map(row).join('')}${rest.map(row).join('')}</div>`, { className: 'sheet-dark' });
    sheet.el.addEventListener('click', (event) => {
      const option = event.target.closest('[data-pick-country]');
      if (!option) return;
      sheet.close();
      if (option.dataset.pickCountry === country) return;
      country = option.dataset.pickCountry;
      body.querySelector('[data-action="pick-country"] span').innerHTML = countryLabel();
      reloadList();
    });
  }

  function paintExplore() {
    const [first, ...rest] = FILTERS;
    const tabButton = (f) => `<button class="text-tab ${f.id === filter ? 'is-active' : ''}" data-filter="${f.id}">${f.label}</button>`;
    body.innerHTML = `
      ${rankBanners(topRooms, topRich)}
      <div class="filter-sticky">
        <div class="text-tabs" id="room-filters">
          ${tabButton(first)}
          <button class="text-tab country-pick" data-action="pick-country"><span>${countryLabel()}</span>${icon('chevron-down', 14)}</button>
          ${rest.map(tabButton).join('')}
        </div>
      </div>
      <div class="room-list" id="room-list"></div>
      <div class="feed-sentinel" id="room-sentinel"></div>`;
  }

  // Yayıncıysa yayın odası açılır (yoksa oluşturulur) ve tam ekran yayına gidilir; değilse başvuru paneli
  async function goLive() {
    try {
      const profile = await api.getMe();
      if (!profile.is_host) {
        toast('Canlı yayın onaylı yayıncılara açık. Önce başvur.');
        openHostApplySheet();
        return;
      }
      location.hash = `#/live/${(await api.openMyStream()).id}`;
    } catch (error) {
      toast(error.message, 'error');
    }
  }

  function paintLive() {
    body.innerHTML = `
      <button class="go-live-btn" data-action="go-live">
        <img src="assets/icons3d/video-camera.webp" alt="" />
        <span><b>Canlı yayın aç</b><small>Yüzünü göster, takipçilerin bildirim alsın</small></span>
        ${icon('chevron-right', 18)}
      </button>
      <div class="live-grid" id="room-list"></div>
      <div class="feed-sentinel" id="room-sentinel"></div>`;
  }

  // Canlı sekmesi boşken: 3D kamera + kısa yazı + yayın aç tuşu
  const liveEmpty = () => `
    <div class="live-empty">
      <img src="assets/icons3d/video-camera.webp" alt="" />
      <b>Şu an yayında kimse yok</b>
      <small>İlk yayını sen aç, takipçilerine bildirim gitsin.</small>
      <button class="btn btn-primary" data-action="go-live">Yayın aç</button>
    </div>`;

  function emptyText() {
    if (country && !rooms.length) return `${countryName(country)} için bu türde oda yok. Ülkeyi "Tüm ülkeler" yapıp bak.`;
    if (filter === 'pk') return 'Şu an PK yapan oda yok.';
    return filter === 'for_you' ? 'Şu an açık oda yok. İlk odayı sen aç!' : 'Bu türde şu an oda yok.';
  }

  async function loadMore() {
    if (isLoading || !hasMore || tab === 'mine') return;
    const list = body.querySelector('#room-list');
    const sentinel = body.querySelector('#room-sentinel');
    isLoading = true;
    const token = loadToken;
    sentinel.innerHTML = '<div class="spinner"></div>';
    try {
      const params = tab === 'live'
        ? { category: 'live', limit: PAGE_SIZE, offset: rooms.length }
        : { category: filter, limit: PAGE_SIZE, offset: rooms.length, country };
      const page = await api.listRooms(params);
      if (token !== loadToken) return;   // bu arada filtre ya da sekme değişti
      hasMore = page.length === PAGE_SIZE;
      rooms = rooms.concat(page);
      if (page.length) {
        list.insertAdjacentHTML('beforeend', page.map(tab === 'live' ? liveCard : roomRow).join(''));
      } else if (!hasMore && !list.querySelector('.room-row, .live-card')) {
        list.innerHTML = tab === 'live' ? liveEmpty() : `<p class="room-list-empty">${esc(emptyText())}</p>`;
      }
    } catch (error) {
      toast(error.message, 'error');
      hasMore = false;
    } finally {
      if (token === loadToken) {
        isLoading = false;
        sentinel.innerHTML = '';
      }
    }
  }

  function watchSentinel() {
    observer?.disconnect();
    const sentinel = body.querySelector('#room-sentinel');
    if (!sentinel) return;
    // Listenin sonu görünür olunca bir sonraki sayfa gelir
    observer = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) loadMore();
    }, { rootMargin: '300px 0px' });
    observer.observe(sentinel);
  }

  // Tür ya da ülke değişti: liste baştan yüklenir
  function reloadList() {
    syncUrl();
    loadToken += 1;
    rooms = [];
    hasMore = true;
    isLoading = false;
    body.querySelector('#room-list').innerHTML = '';
    body.querySelectorAll('#room-filters [data-filter]').forEach((b) => b.classList.toggle('is-active', b.dataset.filter === filter));
    loadMore();
  }

  // Seçili sekme / tür / ülke adrese yazılır (#/rooms?tab=mine...). Neden? Odaya girip geri tuşuna
  // basınca tarayıcı bu adrese döner; adreste yoksa ekran varsayılanla (Keşfet) açılırdı.
  // replaceState geçmişe yeni kayıt eklemez (sekme değiştirmek "geri" ile tek tek gezilmesin) ve
  // hashchange olayı çıkarmaz (ekran yeniden çizilmez). Geçmişteki derinlik bilgisi (state) korunur.
  function syncUrl() {
    const params = new URLSearchParams();
    if (tab !== 'explore') params.set('tab', tab);
    if (filter !== 'for_you') params.set('filter', filter);
    if (country) params.set('country', country);
    else if (me?.country && roomCount.has(me.country)) params.set('country', 'all');   // "Tüm ülkeler" bilerek seçildi
    const search = params.toString();
    history.replaceState(history.state, '', `#/rooms${search ? `?${search}` : ''}`);
  }

  async function showTab(id) {
    tab = id;
    syncUrl();
    loadToken += 1;
    root.querySelectorAll('#rooms-tabs button').forEach((b) => b.classList.toggle('is-active', b.dataset.tab === id));
    if (id === 'mine') {
      observer?.disconnect();
      body.innerHTML = '<div class="loading"><div class="spinner"></div></div>';
      const [recent, followed, hostStatus] = await Promise.all([
        api.listRecentRooms().catch(() => []),
        api.listFollowedRooms().catch(() => []),
        api.getHostStatus().catch(() => null),
      ]);
      if (tab !== 'mine') return;
      currentHostStatus = hostStatus;
      mineLists = { recent, followed };
      body.innerHTML = mineView(myRooms, mineLists, mineListId, agency, hostStatus);
      return;
    }
    rooms = [];
    hasMore = true;
    isLoading = false;
    if (id === 'live') paintLive();
    else paintExplore();
    await loadMore();
    watchSentinel();
  }

  root.addEventListener('click', (event) => {
    if (event.target.closest('[data-action="go-live"]')) { goLive(); return; }
    const tabButton = event.target.closest('[data-tab]');
    if (tabButton && tabButton.dataset.tab !== tab) { showTab(tabButton.dataset.tab); return; }
    const chip = event.target.closest('[data-filter]');
    if (chip && chip.dataset.filter !== filter) { filter = chip.dataset.filter; reloadList(); return; }
    if (event.target.closest('[data-action="pick-country"]')) { openCountrySheet(); return; }
    if (event.target.closest('[data-action="create-room"]')) openCreateRoomSheet();
    if (event.target.closest('[data-action="agency-contact"]')) {
      event.preventDefault();
      openAgencyContactSheet({ isHost: Boolean(currentHostStatus?.is_host) });
    }
    const mineTab = event.target.closest('[data-mine-list]');
    if (mineTab && mineTab.dataset.mineList !== mineListId) {
      mineListId = mineTab.dataset.mineList;
      body.querySelectorAll('[data-mine-list]').forEach((b) => b.classList.toggle('is-active', b === mineTab));
      body.querySelector('#mine-list').innerHTML = mineList(mineLists[mineListId], mineListId);
      return;
    }
    if (event.target.closest('[data-action="host-tile"]')) {
      const info = hostTileInfo(currentHostStatus);
      if (!info.canApply) { if (info.message) toast(info.message); return; }
      openHostApplySheet((status) => {
        currentHostStatus = status;
        const hint = body.querySelector('#host-tile small');
        if (hint) hint.textContent = hostTileInfo(status).hint;
      });
    }
  });

  await showTab(tab);
  // Ana sayfada oyuna dokunup gelindiyse doğrudan listeye in (geri ile dönünce değil)
  if (query.jump) body.querySelector('#room-filters')?.scrollIntoView({ block: 'start' });
  return () => observer?.disconnect();
}

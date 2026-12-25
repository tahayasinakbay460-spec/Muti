// Uygulama girişi: hash tabanlı yönlendirme ve alt sekme çubuğu (Muti · Anılar · Odalar · Mesajlar · Profil).
import { api } from './api.js';
import { API_BASE_URL, APP_NAME, IS_STORE_APP } from './config.js';
import { esc, icon, closeAllSheets, goBack, toast } from './ui.js';
import { startInbox, stopInbox, refreshUnread, paintUnreadBadge } from './inbox.js';
import { renderAuth } from './screens/auth.js';
import { renderHome } from './screens/home.js';
import { renderExplore } from './screens/explore.js';
import { renderRoom, roomSession } from './screens/room.js';
import { renderMessages, renderRequests, renderVisitors } from './screens/messages.js';
import { renderChat } from './screens/chat.js';
import { renderMoments } from './screens/moments.js';
import { renderMyRooms } from './screens/my-rooms.js';
import { renderRooms } from './screens/rooms.js';
import { renderProfile } from './screens/profile.js';
import { renderWallet } from './screens/wallet.js';
import { renderDealer } from './screens/dealer.js';
import { renderCoinsBank } from './screens/coins-bank.js';
import { startTheme } from './theme.js';
import { renderLive, liveSession } from './screens/live.js';
import { shouldCloseSession, sessionTile, SESSION_FALLBACK } from './session-rules.js';
import { renderStore } from './screens/store.js';
import { renderVip } from './screens/vip.js';
import { renderTasks } from './screens/tasks.js';
import { renderLeaderboard } from './screens/leaderboard.js';
import { renderEvents, renderEvent } from './screens/events.js';
import { renderAgency } from './screens/agency.js';
import { renderNotifications } from './screens/notifications.js';
import { renderSettings } from './screens/settings.js';
import { renderPlay } from './screens/play.js';
import { renderFriends } from './screens/friends.js';

startTheme();

const routes = [
  { pattern: /^\/auth$/, render: renderAuth, isPublic: true },
  { pattern: /^\/home$/, render: renderHome, tab: 'home' },
  { pattern: /^\/friends$/, render: renderFriends, tab: 'home' },
  { pattern: /^\/explore$/, render: renderExplore, tab: 'rooms' },
  { pattern: /^\/rooms$/, render: renderRooms, tab: 'rooms' },
  { pattern: /^\/room\/(\d+)$/, render: renderRoom, isFixed: true },
  { pattern: /^\/live\/(\d+)$/, render: renderLive, isFixed: true },
  { pattern: /^\/moments$/, render: renderMoments, tab: 'moments' },
  { pattern: /^\/messages$/, render: renderMessages, tab: 'messages' },
  { pattern: /^\/requests$/, render: renderRequests, tab: 'messages' },
  { pattern: /^\/visitors$/, render: renderVisitors, tab: 'messages' },
  { pattern: /^\/my-rooms$/, render: renderMyRooms, tab: 'rooms' },
  { pattern: /^\/chat\/(\d+)$/, render: renderChat, isFixed: true },
  { pattern: /^\/profile$/, render: renderProfile, tab: 'profile' },   // benim profilim
  { pattern: /^\/profile\/(\d+)$/, render: renderProfile },
  { pattern: /^\/wallet$/, render: renderWallet, tab: 'profile' },
  // Mağaza uygulamasında bu iki sayfa yoktur (bkz. coins-bank.js)
  ...(IS_STORE_APP ? [] : [
    { pattern: /^\/dealer$/, render: renderDealer, tab: 'profile' },
    { pattern: /^\/coins-bank$/, render: renderCoinsBank, tab: 'profile' },
  ]),
  { pattern: /^\/store$/, render: renderStore, tab: 'profile' },
  { pattern: /^\/vip$/, render: renderVip, tab: 'profile' },
  { pattern: /^\/tasks$/, render: renderTasks, tab: 'rooms' },
  { pattern: /^\/agency$/, render: renderAgency, tab: 'rooms' },
  { pattern: /^\/leaderboard$/, render: renderLeaderboard, tab: 'rooms' },
  { pattern: /^\/events$/, render: renderEvents, tab: 'rooms' },
  { pattern: /^\/event\/(\d+)$/, render: renderEvent, tab: 'rooms' },
  { pattern: /^\/notifications$/, render: renderNotifications },
  { pattern: /^\/settings$/, render: renderSettings },
  { pattern: /^\/play\/([a-z0-9]+)$/, render: renderPlay, isFixed: true },
];

// Beş sekme; ortadaki büyük düğme Odalar (yayın odam, ajans, popüler ve tüm odalar orada).
// Cüzdan/VIP/mağaza profildeki kısayollardan ve ana sayfadaki bakiyeden açılır.
const TABS = [
  { id: 'home', label: APP_NAME, icon: 'home', href: '#/home' },
  { id: 'moments', label: 'Anılar', icon: 'moments', href: '#/moments' },
  { id: 'rooms', label: 'Odalar', icon: 'rooms', href: '#/rooms', isCenter: true },
  { id: 'messages', label: 'Mesajlar', icon: 'messages', href: '#/messages' },
  { id: 'profile', label: 'Profil', icon: 'profile', href: '#/profile' },
];

// Alt çubuğun kendi ikonları: içi DOLU şekiller. `duo` gövde (dolu), `det` gövdenin içindeki ayrıntı
// (çubuğun renginde "oyuk" gibi görünür), `soft` arkadaki ikinci katman. Seçilince gövde degradeye,
// ayrıntı beyaza döner (CSS: .tab.is-active). Muti sekmesi uygulamanın logosu (M), Profil sekmesi
// kişinin kendi profil fotoğrafı (yüklenince; o gelene kadar dolu kullanıcı ikonu).
const TAB_ICONS = {
  home: '<rect class="duo" x="2.500" y="2.500" width="19" height="19" rx="6.500"/><path class="det" d="M7.300 16.300V8.200l4.700 5.300 4.700-5.300v8.100" stroke-width="2.300"/>',
  moments: '<rect class="soft" x="3.300" y="3.200" width="12.600" height="14.600" rx="3.200" transform="rotate(-10 9.600 10.500)"/><rect class="duo" x="7.400" y="6" width="13.400" height="15.200" rx="3.200"/><circle class="det-fill" cx="11.700" cy="10.500" r="1.600"/><path class="det-fill" d="M8.800 19.600 12.400 15.700l2.300 2.300 1.900-1.900 3.200 3.500z"/>',
  rooms: '<rect class="duo" x="8.800" y="2.600" width="6.400" height="11.800" rx="3.200"/><path class="det-line" d="M5.700 11a6.300 6.300 0 0 0 12.600 0M12 17.300v3.300M8.800 20.600h6.400"/>',
  messages: '<path class="soft" d="M15 6.300V6a2.700 2.700 0 0 0-2.700-2.700H5.700A2.700 2.700 0 0 0 3 6v5.100a2.700 2.700 0 0 0 2.700 2.700h.4v2.700l2.700-2.700z"/><path class="duo" d="M9.600 10a2.700 2.700 0 0 1 2.700-2.700h6A2.700 2.700 0 0 1 21 10v4.900a2.700 2.700 0 0 1-2.700 2.700h-.4v3l-3.600-3h-1.900a2.700 2.700 0 0 1-2.700-2.700z"/><path class="det" d="M13.400 12.500h.01M15.300 12.500h.01M17.200 12.500h.01" stroke-width="2.200"/>',
  profile: '<circle class="duo" cx="12" cy="12" r="9.800"/><circle class="det-fill" cx="12" cy="9.700" r="3.300"/><path class="det-fill" d="M5.600 18.400c1.300-2.500 3.700-3.900 6.400-3.900s5.100 1.400 6.400 3.900A9.700 9.700 0 0 1 12 21.800a9.700 9.700 0 0 1-6.400-3.400z"/>',
};
const tabIcon = (name, size) => `<svg class="tab-icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${TAB_ICONS[name]}</svg>`;

const screenEl = document.getElementById('screen');
const tabbarEl = document.getElementById('tabbar');
const sessionTileEl = document.getElementById('session-tile');
let cleanup = null;
let renderToken = 0;

// Arka planda açık kalabilen ekranlar: sesli oda ve canlı yayın. Hangi ekranın hangi tür olduğu.
const SESSIONS = new Map([
  [renderRoom, { kind: 'room', control: roomSession }],
  [renderLive, { kind: 'live', control: liveSession }],
]);
// Açık oturum: { kind, id, view, cleanup, control }. Başka sayfaya geçince kapanmaz, görünmez olup
// arka planda çalışmaya devam eder (ses, görüntü ve bağlantı açık kalır). Yalnızca closeSession kapatır.
let activeSession = null;

const isSessionParked = () => Boolean(activeSession?.view.classList.contains('is-parked'));

function closeSession() {
  if (!activeSession) return;
  const { view, cleanup: closeConnections } = activeSession;
  activeSession = null;
  closeConnections?.();
  view.remove();
  renderSessionTile();
}

// Arka plandaki oda / yayına dönmeyi sağlayan sağ alttaki kare kısayol
function renderSessionTile() {
  const isVisible = isSessionParked();
  sessionTileEl.hidden = !isVisible;
  if (!isVisible) return;
  const { kind, id, control } = activeSession;
  const tile = sessionTile(kind, id, control.getRoom());
  sessionTileEl.className = `mini-tile mini-tile-${kind}`;
  sessionTileEl.innerHTML = `
    <a class="mini-tile-open" href="${tile.href}" aria-label="${esc(tile.label)}">
      <img src="${esc(tile.image || '')}" alt="" />
      <span class="mini-tile-badge">${tile.badge}</span>
    </a>
    <button class="mini-tile-close" data-action="close-session" aria-label="${tile.closeLabel}">${icon('close', 14)}</button>`;
}

sessionTileEl.addEventListener('click', (event) => {
  if (event.target.closest('[data-action="close-session"]')) closeSession();
});

// Oda / yayın ekranı "çık" dediğinde, atıldığında ya da oda kapandığında buraya gelir.
// Kullanıcı başka sayfadaysa (oturum arka plandaysa) o sayfadan koparılmaz.
for (const { kind, control } of SESSIONS.values()) {
  control.exit = () => {
    const wasParked = isSessionParked();
    closeSession();
    // Çıkınca girmeden önceki sayfaya dönülür (ör. Odalar listesi)
    if (!wasParked) goBack(SESSION_FALLBACK[kind]);
  };
}

// Profil sekmesinde kişinin kendi fotoğrafı (Instagram gibi). Bir kez çekilir; çıkış yapınca unutulur.
let myAvatar = null;
let myAvatarLoading = false;
function loadMyAvatar() {
  if (myAvatar || myAvatarLoading || !api.isAuthenticated()) return;
  myAvatarLoading = true;
  api.getMe().then((me) => {
    myAvatar = me.avatar_url || null;
    if (myAvatar && !tabbarEl.hidden) renderTabbar(tabbarEl.dataset.active);
  }).catch(() => {}).finally(() => { myAvatarLoading = false; });
}
// Profil fotoğrafı değişince (profil düzenleme) sekmedeki de değişsin
window.addEventListener('profile-updated', (event) => {
  myAvatar = event.detail?.avatar_url || null;
  if (!tabbarEl.hidden) renderTabbar(tabbarEl.dataset.active);
});

function renderTabbar(activeTab) {
  tabbarEl.hidden = !activeTab;
  if (!activeTab) return;
  tabbarEl.dataset.active = activeTab;
  loadMyAvatar();
  // Seçili sekmenin altında küçük "ses dalgası": sesli sohbet uygulamasının imzası
  const wave = '<i class="tab-wave" aria-hidden="true"><b></b><b></b><b></b></i>';
  tabbarEl.innerHTML = `
    <svg class="tab-defs" width="0" height="0" aria-hidden="true"><defs>
      <linearGradient id="tab-grad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8a7bff"/><stop offset="1" stop-color="#ff5fae"/></linearGradient>
      <linearGradient id="tab-grad-home" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9b7bff"/><stop offset="1" stop-color="#e94bff"/></linearGradient>
      <linearGradient id="tab-grad-moments" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffb347"/><stop offset="1" stop-color="#ff4f8b"/></linearGradient>
      <linearGradient id="tab-grad-messages" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4fd1ff"/><stop offset="1" stop-color="#5b6bff"/></linearGradient>
      <linearGradient id="tab-grad-profile" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3ee8b0"/><stop offset="1" stop-color="#1fa2ff"/></linearGradient>
    </defs></svg>
    <div class="tab-dock">${TABS.map((tab) => {
      const active = tab.id === activeTab;
      return tab.isCenter
        ? `<a class="tab tab-center ${active ? 'is-active' : ''}" href="${tab.href}" data-tab="${tab.id}" ${active ? 'aria-current="page"' : ''}><span class="tab-center-btn">${tabIcon(tab.icon, 28)}</span><span class="tab-label">${tab.label}</span></a>`
        : `<a class="tab ${active ? 'is-active' : ''}" href="${tab.href}" data-tab="${tab.id}" ${active ? 'aria-current="page"' : ''}>${tab.id === 'profile' && myAvatar ? `<span class="tab-avatar"><img src="${esc(myAvatar)}" alt="" /></span>` : tabIcon(tab.icon, 25)}<span class="tab-label">${esc(tab.label)}</span>${active ? wave : ''}</a>`;
    }).join('')}</div>`;
  paintUnreadBadge();
}

async function handleRoute() {
  const [path, queryString = ''] = (location.hash.slice(1) || '/home').split('?');
  const query = Object.fromEntries(new URLSearchParams(queryString));

  let match = null;
  const route = routes.find((r) => (match = path.match(r.pattern)));
  if (!route) {
    location.hash = '#/home';
    return;
  }
  if (!route.isPublic && !api.isAuthenticated()) {
    location.hash = '#/auth';
    return;
  }
  if (route.isPublic && api.isAuthenticated()) {
    location.hash = '#/home';
    return;
  }

  // Kişiye özel kanal giriş yapılıyken açık, giriş ekranında kapalı
  if (route.isPublic) {
    stopInbox();
    myAvatar = null;
  } else {
    startInbox();
    // Sohbet ekranında okunanlar sayacı düşürür; ekran değişince rozeti sunucudan tazele
    refreshUnread();
  }

  // Önceki ekranın zamanlayıcı/bağlantılarını kapat
  if (cleanup) cleanup();
  cleanup = null;
  const session = SESSIONS.get(route.render);
  const sessionId = session ? match[1] : null;
  // Aynı anda tek oda/yayın: çıkış yapınca ya da başka oda/yayına girince açık olan gerçekten kapanır
  // (arkadaki sesli odanın sesi yayının sesine karışmasın)
  if (shouldCloseSession(activeSession, { isPublic: route.isPublic, kind: session?.kind, id: sessionId })) closeSession();
  closeAllSheets();
  const token = ++renderToken;

  renderTabbar(route.tab);
  screenEl.className = `screen ${route.tab ? 'has-tabbar' : ''} ${route.isFixed ? 'is-fixed' : ''}`;
  screenEl.scrollTop = 0;
  // Arka plandaki oda/yayın sayfadan sökülmez; sökülse YouTube oynatıcısı ve görüntü baştan yüklenirdi
  [...screenEl.children].forEach((child) => {
    if (child !== activeSession?.view) child.remove();
  });

  // Arka plandaki oda/yayına dönüş: bağlantılar açık, yeniden çizmeye gerek yok
  if (session && activeSession) {
    activeSession.view.classList.remove('is-parked');
    renderSessionTile();
    return;
  }
  activeSession?.view.classList.add('is-parked');
  renderSessionTile();

  // Her ekran yeni bir kapsayıcıya çizilir; böylece eski ekranın event dinleyicileri birikmez
  const view = document.createElement('div');
  view.className = 'view';
  view.innerHTML = '<div class="loading"><div class="spinner"></div></div>';
  screenEl.append(view);

  try {
    const result = await route.render(view, { params: match.slice(1), query });
    // Kullanıcı render bitmeden başka sayfaya geçtiyse geç gelen cleanup'ı hemen çalıştır
    if (token !== renderToken) result?.();
    else if (session) activeSession = { kind: session.kind, id: sessionId, view, cleanup: result, control: session.control };
    else cleanup = result || null;
    if (token === renderToken && !session) restoreScroll(token);
  } catch (error) {
    console.error(error);
    if (token !== renderToken) return;
    toast(error.message || 'Bir şeyler ters gitti.', 'error');
    view.innerHTML = '<div class="empty"><p>Sayfa yüklenemedi.</p><a class="btn btn-primary" href="#/home">Ana sayfaya dön</a></div>';
  }
}

// ── Yüklenen fotoğraflar (yalnızca geliştirmede) ─────────────────────────────
// Yüklenen fotoğrafların adresi "/api/v1/media/images/..." biçimindedir. Canlıda sayfa ve API aynı
// adreste olduğu için doğrudan açılır. Geliştirmede sayfa 5500'den, API 8200'den açıldığından ilk
// deneme boşa düşer; düşen resmi bir kez API adresinden yeniden isteriz.
if (!API_BASE_URL.startsWith(location.origin)) {
  const apiOrigin = new URL(API_BASE_URL).origin;
  document.addEventListener('error', (event) => {
    const img = event.target;
    if (img?.tagName !== 'IMG' || img.dataset.retried) return;
    const url = new URL(img.src, location.href);
    if (url.origin !== location.origin || !url.pathname.startsWith('/api/v1/media/')) return;
    img.dataset.retried = '1';
    img.src = apiOrigin + url.pathname;
  }, true);   // resim hataları kabarcık (bubble) yapmaz; yakalama (capture) aşamasında dinlenir
}

// ── Geri tuşu ────────────────────────────────────────────────────────────────
// Ekranlardaki geri tuşları (data-back) bir önceki sayfaya döner: tarayıcının kendi geçmişi.
// Her sayfaya geçmişte bir "derinlik" numarası yazılır. Derinlik 1 ise uygulama bu sayfadan açılmış
// demektir (bağlantıyla geldi, sayfa yenilendi): geri gidince uygulamadan çıkmasın diye tuşun kendi
// adresine (href, ör. #/home) gidilir.
let navDepth = 0;

// ── Kaydırma konumu ──────────────────────────────────────────────────────────
// Geri tuşuyla bir sayfaya dönünce sayfa en üstten değil, bırakıldığı yerden açılsın.
// Kaydırdıkça konum o sayfanın geçmiş kaydına (history.state.scroll) yazılır. Neden kaydırırken?
// Başka sayfaya geçildiğinde (hashchange) tarayıcı geçmişte çoktan yeni kayda geçmiş olur;
// eski sayfanın konumunu o an yazacak yer kalmaz.
// Sayfalar kendi kaydırma kutumuzda (#screen) kaydığı için tarayıcının kendi hatırlaması işe yaramaz.
let returnScroll = null;   // geri/ileri ile dönülen sayfanın kayıtlı konumu; yeni sayfada null
let scrollSaveTimer = null;

screenEl.addEventListener('scroll', () => {
  // Her kaydırma olayında değil, durunca bir kez yaz (tarayıcı sık replaceState'i yavaşlatır/sınırlar)
  clearTimeout(scrollSaveTimer);
  scrollSaveTimer = setTimeout(() => {
    history.replaceState({ ...(history.state || {}), scroll: Math.round(screenEl.scrollTop) }, '');
  }, 150);
}, { passive: true });

// Ekran çizildikten sonra kayıtlı konuma in. Liste parça parça yükleniyorsa (sonsuz kaydırma)
// sayfa henüz o kadar uzun olmayabilir: 2 saniye boyunca her karede yeniden denenir.
// Kullanıcı bu arada başka sayfaya geçerse (token değişir) ya da kendisi kaydırırsa bırakılır.
function restoreScroll(token) {
  const target = returnScroll;
  returnScroll = null;
  if (!target) return;
  const startedAt = performance.now();
  let last = null;
  const step = () => {
    if (token !== renderToken) return;
    if (last !== null && Math.abs(screenEl.scrollTop - last) > 2) return;   // kullanıcı kaydırdı
    screenEl.scrollTop = target;
    last = screenEl.scrollTop;
    if (last < target - 2 && performance.now() - startedAt < 2000) requestAnimationFrame(step);
  };
  step();
}

function rememberDepth() {
  const known = history.state?.depth;
  // Geçmişte zaten numarası olan sayfaya (geri/ileri ile) dönüldü: o numarayı ve kaydırma konumunu kullan
  navDepth = known || navDepth + 1;
  returnScroll = known ? history.state.scroll ?? null : null;
  clearTimeout(scrollSaveTimer);   // önceki sayfanın bekleyen kaydı yeni sayfaya yazılmasın
  if (!known) history.replaceState({ ...(history.state || {}), depth: navDepth }, '');
}

document.addEventListener('click', (event) => {
  const back = event.target.closest('[data-back]');
  if (!back) return;
  event.preventDefault();
  goBack(back.getAttribute('href') || '#/home');
});

window.addEventListener('hashchange', () => { rememberDepth(); handleRoute(); });
rememberDepth();
handleRoute();

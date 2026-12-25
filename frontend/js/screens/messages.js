// Mesajlar (2026-12-09): üstte arama, dört 3D ikonlu kısayol (Arkadaşlık isteği / Etkinlik / Bildirim /
// Ziyaretçi), "Çevrimiçi" yuvarlak avatar şeridi (takip ettiklerim + sohbet ettiklerim; dokununca sohbet),
// altında sohbet listesi. Birebir sohbet ekranında sağ üstteki üç nokta: profili gör, engelle, şikâyet et.
// İkisi de kişiye özel kanaldaki `message:new` olayını dinler: yeni mesaj sayfa yenilemeden görünür.
import { api } from '../api.js';
import { esc, icon, avatarImg, formatCount, timeAgo, openSheet, toast, vipChip, levelChip, dealerBadge } from '../ui.js';
import { listLabel } from '../chat-format.js';
import { onInbox, getUnreadNotificationCount, refreshUnread } from '../inbox.js';
import { openReportSheet } from './report.js';

// Kısayol: renkli kare içinde 3D ikon, sağ üstte sayı rozeti, altında ad
function shortcut({ href, img, label, count, tone }) {
  return `
    <a class="inbox-shortcut tone-${tone}" href="${href}">
      <span class="inbox-shortcut-icon"><img src="assets/icons3d/${img}.webp" alt="" />${count ? `<i class="tab-badge">${count > 99 ? '99+' : count}</i>` : ''}</span>
      <span>${label}</span>
    </a>`;
}

const ONLINE_LIMIT = 20;

export async function renderMessages(root) {
  root.innerHTML = `
    <header class="topbar">
      <h1 class="page-title">Mesajlar</h1>
      <div class="topbar-actions"><a class="icon-btn" href="#/explore?mode=people&focus=1" aria-label="Kişi bul">${icon('user-plus', 20)}</a></div>
    </header>
    <label class="inbox-search">${icon('search', 18)}<input type="search" id="inbox-search" placeholder="Sohbetlerde ara" autocomplete="off" /></label>
    <div class="inbox-shortcuts" id="inbox-shortcuts"></div>
    <section class="online-strip-wrap" id="online-wrap" hidden>
      <h2 class="inbox-sub">Çevrimiçi <small id="online-count"></small></h2>
      <div class="online-strip" id="online-strip"></div>
    </section>
    <h2 class="inbox-sub">Sohbetler</h2>
    <div class="conversation-list" id="conversation-list"></div>`;
  const listEl = root.querySelector('#conversation-list');
  const shortcutsEl = root.querySelector('#inbox-shortcuts');
  const searchEl = root.querySelector('#inbox-search');

  async function loadShortcuts() {
    // Rozet = son bakıştan beri YENİ olanlar (toplam değil). Ekran açılınca sunucuda sıfırlanır.
    // Sayılar kritik değil: gelmezse kutucuklar sayısız görünür.
    const badges = await api.getInboxBadges().catch(() => ({}));
    shortcutsEl.innerHTML = [
      shortcut({ href: '#/requests', img: 'boy', label: 'Arkadaşlık isteği', count: badges.requests, tone: 'green' }),
      shortcut({ href: '#/events', img: 'trophy', label: 'Etkinlik', count: badges.events, tone: 'blue' }),
      shortcut({ href: '#/notifications', img: 'notify-heart', label: 'Bildirim', count: getUnreadNotificationCount(), tone: 'gold' }),
      shortcut({ href: '#/visitors', img: 'zoom', label: 'Ziyaretçi', count: badges.visitors, tone: 'pink' }),
    ].join('');
  }

  let conversations = [];
  const row = (c) => `
    <div class="conversation ${c.unread_count ? 'is-unread' : ''}">
      <a class="conversation-link" href="#/chat/${c.id}" aria-label="${esc(c.user.display_name)} ile sohbet"></a>
      <span class="conversation-avatar">${avatarImg(c.user, 'avatar-md')}${c.user.is_online ? '<span class="online-dot"></span>' : ''}</span>
      <span class="conversation-body">
        <b><span class="conversation-name">${esc(c.user.display_name)}</span>${vipChip(c.user.vip_level)}${levelChip(c.user.level)}${dealerBadge(c.user)}</b>
        <small>${c.last_message ? `${c.last_message.from_me ? 'Sen: ' : ''}${esc(c.last_message.text)}` : 'Sohbeti başlat'}</small>
        ${c.last_message_seen ? '<em class="conversation-seen">Görüldü</em>' : ''}
      </span>
      <span class="conversation-meta">
        <small>${c.is_pinned ? icon('pin', 12) : ''}${c.last_message ? listLabel(new Date(c.last_message.created_at)) : ''}</small>
        ${c.unread_count ? `<i class="unread">${c.unread_count > 99 ? '99+' : c.unread_count}</i>` : ''}
      </span>
      <button class="conversation-more" data-conversation-menu="${c.id}" aria-label="Seçenekler">${icon('more', 18)}</button>
    </div>`;

  function paintList() {
    const query = searchEl.value.trim().toLocaleLowerCase('tr');
    const shown = query
      ? conversations.filter((c) => `${c.user.display_name} ${c.user.username}`.toLocaleLowerCase('tr').includes(query))
      : conversations;
    if (shown.length) {
      listEl.innerHTML = shown.map(row).join('');
    } else if (query) {
      listEl.innerHTML = '<p class="member-empty">Bu adla bir sohbet yok.</p>';
    } else {
      listEl.innerHTML = `
        <div class="profile-empty">
          <img src="assets/icons3d/chat-text.webp" alt="" />
          <p>Henüz mesajın yok. Bir profile girip "Mesaj" ile sohbet başlat.</p>
        </div>`;
    }
  }

  async function load() {
    conversations = await api.listConversations();
    paintList();
  }

  // Çevrimiçi şeridi: sohbet ettiklerim + takip ettiklerim içinden şu an çevrimiçi olanlar
  async function loadOnline() {
    const me = await api.getMe().catch(() => null);
    const following = me ? await api.listUserFollowing(me.id).catch(() => []) : [];
    const people = new Map();
    for (const user of [...conversations.map((c) => c.user), ...following]) {
      if (user.is_online && !people.has(user.id)) people.set(user.id, user);
    }
    const online = [...people.values()].slice(0, ONLINE_LIMIT);
    const wrap = root.querySelector('#online-wrap');
    if (!online.length) { wrap.hidden = true; return; }
    wrap.hidden = false;
    root.querySelector('#online-count').textContent = online.length;
    root.querySelector('#online-strip').innerHTML = online.map((u) => `
      <button class="online-person" data-chat-with="${u.id}">
        <span class="online-person-avatar">${avatarImg(u)}<i></i></span>
        <small>${esc(u.display_name)}</small>
      </button>`).join('');
  }

  await Promise.all([load(), loadShortcuts()]);
  loadOnline();
  searchEl.addEventListener('input', paintList);

  root.addEventListener('click', async (event) => {
    const person = event.target.closest('[data-chat-with]');
    if (person) {
      try {
        location.hash = `#/chat/${await api.openConversationWith(Number(person.dataset.chatWith))}`;
      } catch (error) {
        toast(error.message, 'error');
      }
      return;
    }
    const button = event.target.closest('[data-conversation-menu]');
    if (!button) return;
    const conversation = conversations.find((c) => c.id === Number(button.dataset.conversationMenu));
    if (conversation) openPeerMenu(conversation.user, conversation, load);
  });

  // Yeni mesaj gelince listeyi sunucudan tazele (sıra, son mesaj ve okunmamış sayısı değişir)
  const stops = [onInbox('message:new', () => load()), onInbox('message:read', () => load()),
    onInbox('message:deleted', () => load())];
  return () => stops.forEach((stop) => stop());
}

function confirmClear(user, conversation, onChange) {
  const sheet = openSheet(`
    <h2 class="sheet-title">Sohbet silinsin mi?</h2>
    <p class="play-note">${esc(user.display_name)} ile olan bütün mesajlar senin ekranından silinir. Karşı tarafta durmaya devam eder.</p>
    <div class="menu-list"><button data-clear class="is-danger">${icon('trash', 20)} Sohbeti sil</button><button data-close>Vazgeç</button></div>`);
  sheet.el.querySelector('[data-clear]').addEventListener('click', async () => {
    sheet.close();
    try {
      await api.clearConversation(conversation.id);
      refreshUnread();
      onChange?.();
    } catch (error) {
      toast(error.message, 'error');
    }
  });
}

// Üç nokta menüsü (sohbet listesinde ve sohbet ekranında aynı): profil, sabitle, sil, engelle, şikâyet et.
// `onChange(silindi mi)` sabitleme/silme bitince çağrılır.
export function openPeerMenu(user, conversation, onChange) {
  const sheet = openSheet(`
    <div class="menu-list">
      <a href="#/profile/${user.id}" data-close>${icon('user', 20)} Profili gör</a>
      <button data-menu="pin">${icon('pin', 20)} ${conversation.is_pinned ? 'Sabitlemeyi kaldır' : 'Sohbeti sabitle'}</button>
      <button data-menu="clear" class="is-danger">${icon('trash', 20)} Sohbeti sil</button>
      <button data-menu="block">${icon('lock', 20)} ${user.is_blocked ? 'Engeli kaldır' : 'Engelle'}</button>
      <button data-menu="report" class="is-danger">${icon('close', 20)} Şikâyet et</button>
    </div>`);
  sheet.el.addEventListener('click', async (event) => {
    const item = event.target.closest('[data-menu]');
    if (!item) return;
    sheet.close();
    if (item.dataset.menu === 'clear') { confirmClear(user, conversation, onChange); return; }
    if (item.dataset.menu === 'pin') {
      try {
        await api.pinConversation(conversation.id, !conversation.is_pinned);
        conversation.is_pinned = !conversation.is_pinned;
        toast(conversation.is_pinned ? 'Sohbet sabitlendi' : 'Sabitleme kaldırıldı');
        if (location.hash.startsWith('#/messages')) onChange?.();
      } catch (error) {
        toast(error.message, 'error');
      }
      return;
    }
    if (item.dataset.menu === 'report') {
      openReportSheet('user', user.id, user.display_name);
      return;
    }
    try {
      const { is_blocked: isBlocked } = await api.setBlocked(user.id, !user.is_blocked);
      user.is_blocked = isBlocked;
      toast(isBlocked ? `${user.display_name} engellendi. Birbirinize mesaj gönderemezsiniz.` : 'Engel kaldırıldı', 'success');
    } catch (error) {
      toast(error.message, 'error');
    }
  });
}

// ── Arkadaşlık istekleri ve ziyaretçiler ──────────────────────────────────────

function personRow(user, side) {
  return `
    <div class="member-row">
      <a href="#/profile/${user.id}">${avatarImg(user, 'avatar-md')}</a>
      <a class="member-info" href="#/profile/${user.id}"><b>${esc(user.display_name)}</b><small>${side}</small></a>
      ${user.is_following
        ? '<span class="friend-tag">Arkadaş</span>'
        : `<button class="btn btn-sm btn-primary" data-follow-back="${user.id}">Geri takip et</button>`}
    </div>`;
}

const backHeader = (title) => `
  <header class="topbar">
    <a class="icon-btn icon-btn-plain" href="#/messages" data-back aria-label="Geri">${icon('chevron-left', 22)}</a>
    <h1 class="page-title">${title}</h1>
    <span></span>
  </header>`;

// Bizde ayrı "istek" yok: beni takip eden ama benim geri takip etmediğim kişi istek sayılır.
// Geri takip edince karşılıklı takip olur = arkadaş.
export async function renderRequests(root) {
  let followers = await api.listFollowers();
  api.markInboxSeen('requests').catch(() => {});   // görüldü: Mesajlar'daki rozet sıfırlanır
  const paint = () => {
    const pending = followers.filter((u) => !u.is_following);
    const friends = followers.filter((u) => u.is_following);
    root.innerHTML = `
      ${backHeader('Arkadaşlık istekleri')}
      <p class="screen-note">Seni takip edenleri geri takip edince arkadaş olursunuz.</p>
      <section class="section">
        <div class="section-head"><h2>İstekler</h2><small>${pending.length}</small></div>
        ${pending.map((u) => personRow(u, `@${esc(u.username)} seni takip ediyor`)).join('') || '<p class="member-empty">Bekleyen istek yok.</p>'}
      </section>
      ${friends.length ? `
        <section class="section">
          <div class="section-head"><h2>Takipçiler</h2><small>${formatCount(friends.length)}</small></div>
          ${friends.map((u) => personRow(u, `@${esc(u.username)}`)).join('')}
        </section>` : ''}`;
  };
  paint();
  root.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-follow-back]');
    if (!button) return;
    button.disabled = true;
    try {
      const id = Number(button.dataset.followBack);
      const { is_following: isFollowing } = await api.toggleFollow(id);
      followers = followers.map((u) => (u.id === id ? { ...u, is_following: isFollowing } : u));
      if (isFollowing) toast('Artık arkadaşsınız 🤝', 'success');
      paint();
    } catch (error) {
      toast(error.message, 'error');
      button.disabled = false;
    }
  });
}

export async function renderVisitors(root) {
  const visitors = await api.listVisitors();
  api.markInboxSeen('visitors').catch(() => {});   // görüldü: Mesajlar'daki rozet sıfırlanır
  root.innerHTML = `
    ${backHeader('Ziyaretçiler')}
    <p class="screen-note">Profiline bakan kişiler, en son bakan en üstte.</p>
    <section class="section">
      ${visitors.map(({ user, visited_at: at }) => `
        <a class="member-row" href="#/profile/${user.id}">
          ${avatarImg(user, 'avatar-md')}
          <span class="member-info"><b>${esc(user.display_name)}</b><small>${timeAgo(at)} baktı</small></span>
          ${user.is_online ? '<span class="online-dot" title="Çevrimiçi"></span>' : ''}
        </a>`).join('') || '<div class="empty"><p>Henüz kimse profiline bakmadı. Bir anı paylaş, odalara katıl.</p></div>'}
    </section>`;
}

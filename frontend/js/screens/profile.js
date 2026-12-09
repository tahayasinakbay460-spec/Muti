// Profil: solda avatar (odadaysa canlı halka + "Odada"), sağda Takipçi / Takip / Ziyaretçi; altında ad, çipler,
// biyografi ve tuşlar. Kendi profilimde 3D ikonlu kısayollar (VIP, Cüzdan, Mağaza, Görevler). Sonra CP kartı.
// En altta yapışkan sekmeler: Anılar · Hediyeler · Vitrin · Rozetler · Hakkında. (2026-12-09 kullanıcı isteği:
// hediye duvarı, vitrin, rozetler göze sokulmasın, TopTop'taki gibi aşağı kaydırınca sekmelerde dursun.)
import { api } from '../api.js';
import { ADMIN_URL } from '../config.js';
import { esc, icon, avatarImg, formatCoins, formatCount, joinParts, vipBadge, levelBadge, toast, openSheet, daysLeft, openPhotoViewer, userName } from '../ui.js';
import { countryName, flagEmoji } from '../countries.js';
import { openEditProfileSheet } from './edit-profile.js';
import { openGiftSheet } from './gift-sheet.js';
import { openReportSheet } from './report.js';
import { onInbox } from '../inbox.js';
import { momentTile, bindMomentActions, openComposer } from './moments.js';

const KIND_LABELS = { frame: 'Çerçeve', entry_effect: 'Giriş efekti', chat_bubble: 'Sohbet balonu', badge: 'Rozet' };
const TABS = [
  { id: 'posts', label: 'Anılar' },
  { id: 'gifts', label: 'Hediyeler' },
  { id: 'showcase', label: 'Vitrin' },
  { id: 'badges', label: 'Rozetler' },
  { id: 'about', label: 'Hakkında' },
];
const daysSince = (iso) => Math.max(1, Math.ceil((Date.now() - new Date(iso)) / 86400000));

// Seviye ve bir sonraki seviyeye kalan deneyim puanı
function levelProgress(user) {
  const percent = Math.min(100, Math.round((user.experience / Math.max(1, user.next_level_experience)) * 100));
  return `
    <div class="level-progress" title="Hediye gönderdikçe harcadığın her coin 1 deneyim puanı kazandırır">
      <span><b>Lv.${user.level}</b><small>${formatCount(user.experience)} / ${formatCount(user.next_level_experience)} XP</small><b>Lv.${user.level + 1}</b></span>
      <i style="--progress:${percent}%"></i>
    </div>`;
}

// Takipçi / Takip listesi: alttan açılan panel, iki sekmeli; her satırda takip et düğmesi
async function openFollowList(user, initialKind, myId) {
  let kind = initialKind;
  const sheet = openSheet(`
    <h2 class="sheet-title">${esc(user.display_name)}</h2>
    <nav class="segmented follow-tabs">
      <button data-kind="followers">${formatCount(user.followers_count)} Takipçi</button>
      <button data-kind="following">${formatCount(user.following_count)} Takip</button>
    </nav>
    <div class="sheet-list follow-list" id="follow-list"></div>`, { className: 'sheet-tall' });
  const list = sheet.el.querySelector('#follow-list');
  let people = [];

  const row = (u) => `
    <div class="member-row">
      <a href="#/profile/${u.id}" data-close>${avatarImg(u, 'avatar-md')}</a>
      <a class="member-info" href="#/profile/${u.id}" data-close><b>${esc(u.display_name)}</b><small>@${esc(u.username)}</small></a>
      ${u.id === myId ? '' : `<button class="btn btn-sm ${u.is_following ? 'btn-soft' : 'btn-primary'}" data-follow-user="${u.id}">${u.is_following ? 'Takiptesin' : 'Takip et'}</button>`}
    </div>`;

  async function load() {
    sheet.el.querySelectorAll('[data-kind]').forEach((b) => b.classList.toggle('is-active', b.dataset.kind === kind));
    list.innerHTML = '<div class="loading"><div class="spinner"></div></div>';
    const requested = kind;
    const result = await (kind === 'followers' ? api.listUserFollowers(user.id) : api.listUserFollowing(user.id));
    if (requested !== kind) return;
    people = result;
    list.innerHTML = people.map(row).join('')
      || `<p class="member-empty">${kind === 'followers' ? 'Henüz takipçisi yok.' : 'Henüz kimseyi takip etmiyor.'}</p>`;
  }

  sheet.el.addEventListener('click', async (event) => {
    const tab = event.target.closest('[data-kind]');
    if (tab && tab.dataset.kind !== kind) {
      kind = tab.dataset.kind;
      load().catch((error) => toast(error.message, 'error'));
      return;
    }
    const button = event.target.closest('[data-follow-user]');
    if (!button) return;
    button.disabled = true;
    try {
      const { is_following: isFollowing } = await api.toggleFollow(button.dataset.followUser);
      button.textContent = isFollowing ? 'Takiptesin' : 'Takip et';
      button.className = `btn btn-sm ${isFollowing ? 'btn-soft' : 'btn-primary'}`;
    } catch (error) {
      toast(error.message, 'error');
    } finally {
      button.disabled = false;
    }
  });
  await load();
}

export async function renderProfile(root, { params }) {
  const me = await api.getMe();
  const user = params[0] && Number(params[0]) !== me.id ? await api.getUser(params[0]) : me;
  const [extras, initialItems, initialMoments] = await Promise.all([
    api.getProfileExtras(user.id), api.listUserItems(user.id), api.listUserMoments(user.id),
  ]);
  let items = initialItems;
  let moments = initialMoments;
  let giftWall = null;   // ilk kez Hediyeler sekmesi açılınca yüklenir
  let activeTab = 'posts';
  const room = extras.current_room;
  const roomHref = room ? `#/${room.kind === 'live' ? 'live' : 'room'}/${room.id}` : '';

  const shortcuts = [
    { href: '#/vip', img: 'crown', label: 'VIP', detail: user.vip_level ? `VIP ${user.vip_level}` : 'Üye ol' },
    { href: '#/wallet', img: '3d-coin', label: 'Cüzdan', detail: formatCoins(user.coin_balance ?? 0), gold: true },
    { href: '#/store', img: 'magic-trick', label: 'Mağaza', detail: 'Çerçeve, efekt' },
    { href: '#/tasks', img: 'target', label: 'Görevler', detail: 'Ödül topla' },
  ];
  const chips = [
    levelBadge(user.level), vipBadge(user.vip_level),
    user.country ? `<span class="badge badge-soft" title="${esc(countryName(user.country))}">${flagEmoji(user.country)} ${esc(countryName(user.country))}</span>` : '',
    user.age ? `<span class="badge badge-soft">${user.age} yaş</span>` : '',
  ].join('');

  root.innerHTML = `
    <div class="profile-ig">
      <div class="profile-cover ${user.cover_url ? 'has-photo' : ''}" style="--hue:${((Number(user.id) || 0) * 47) % 360}deg">
        ${user.cover_url
          ? `<img src="${esc(user.cover_url)}" alt="Kapak fotoğrafı" data-view-photo />`
          : user.is_me ? `<button class="profile-cover-add" data-action="edit">${icon('image', 16)} Kapak fotoğrafı ekle</button>` : ''}
      </div>
      <header class="topbar profile-topbar">
        ${user.is_me ? '<span></span>' : `<a class="icon-btn icon-btn-plain" href="#/home" data-back aria-label="Geri">${icon('chevron-left', 22)}</a>`}
        <button class="profile-handle" data-action="copy-id">@${esc(user.username)} <small class="${user.vanity_id ? 'vanity-id' : ''}">ID ${user.vanity_id || user.id} ${icon('copy', 12)}</small></button>
        <button class="icon-btn icon-btn-plain" data-action="menu" aria-label="Menü">${icon('more', 20)}</button>
      </header>

      <div class="profile-top">
        <div class="profile-avatar-wrap ${room ? 'is-in-room' : ''}">
          <div class="profile-avatar ${esc(user.frame || '')}" id="profile-avatar">
            ${user.avatar_url ? `<button class="profile-avatar-btn" data-view-photo="${esc(user.avatar_url)}" aria-label="Profil fotoğrafını büyüt">${avatarImg(user)}</button>` : avatarImg(user)}${user.is_online && !room ? '<span class="online-dot"></span>' : ''}
          </div>
          ${room ? `<a class="profile-in-room" href="${roomHref}" title="${esc(room.title)}"><span class="eq"><i></i><i></i><i></i></span>Odada</a>` : ''}
        </div>
        <div class="profile-counts">
          <button data-follow-list="followers"><b>${formatCount(user.followers_count)}</b><small>Takipçi</small></button>
          <button data-follow-list="following"><b>${formatCount(user.following_count)}</b><small>Takip</small></button>
          ${user.is_me ? `<a href="#/visitors"><b>${formatCount(user.visitors_count)}</b><small>Ziyaretçi</small></a>`
            : `<span><b>${formatCount(user.visitors_count)}</b><small>Ziyaretçi</small></span>`}
        </div>
      </div>

      <div class="profile-bio-block">
        <h1>${userName(user)} ${user.is_verified ? `<span class="verified">${icon('verified', 16)}</span>` : ''}${user.is_host ? '<span class="host-badge" title="Onaylı yayıncı">🎙️ Yayıncı</span>' : ''}</h1>
        <div class="profile-badges">${chips}</div>
        ${user.bio ? `<p class="profile-bio">${esc(user.bio)}</p>` : ''}
        <p class="profile-meta">${esc(joinParts([user.city, `${user.joined_days} gündür Muti'de`]))}</p>
        ${room ? `<a class="profile-room-strip" href="${roomHref}"><span class="eq"><i></i><i></i><i></i></span><span>Şu an <b>${esc(room.title)}</b> odasında</span>${icon('chevron-right', 16)}</a>` : ''}
      </div>

      <div class="profile-actions ${user.is_me ? '' : 'is-other'}">
        ${user.is_me
          ? `<button class="btn btn-soft" data-action="edit">${icon('edit', 16)} Profili düzenle</button>
             <button class="btn btn-primary" data-action="compose">${icon('plus', 16)} Anı paylaş</button>`
          : `<button class="btn ${user.is_following ? 'btn-soft' : 'btn-primary'}" data-action="follow">${user.is_following ? 'Takiptesin' : 'Takip et'}</button>
             <button class="btn btn-soft" data-action="message">${icon('chat', 16)} Mesaj</button>
             <button class="btn btn-gift" data-action="gift" aria-label="Hediye gönder"><img src="assets/icons3d/gift.webp" alt="" /></button>`}
      </div>

      ${user.is_me ? `
        <nav class="profile-shortcuts">
          ${shortcuts.map((s) => `
            <a class="profile-shortcut" href="${s.href}">
              <img src="assets/icons3d/${s.img}.webp" alt="" />
              <b>${s.label}</b><small class="${s.gold ? 'is-gold' : ''}">${s.detail}</small>
            </a>`).join('')}
        </nav>` : ''}

      <div id="cp-slot"></div>

      <nav class="profile-tabs" id="profile-tabs">
        ${TABS.map((t) => `<button class="${t.id === activeTab ? 'is-active' : ''}" data-tab="${t.id}">${t.label}${t.id === 'posts' ? ` <small id="moment-count">${moments.length || ''}</small>` : ''}</button>`).join('')}
      </nav>
      <div id="tab-panel" class="profile-panel"></div>
    </div>`;

  const panel = root.querySelector('#tab-panel');
  const avatarEl = root.querySelector('#profile-avatar');

  // ─── Sekmeler ──────────────────────────────────────────────────────────────
  const ownedGrid = () => `
    <div class="frame-grid">
      ${items.map((item) => `
        <button class="frame-item ${item.is_equipped ? 'is-active' : ''}" data-owned-item="${item.id}">
          ${item.kind === 'frame'
            ? `<span class="frame-preview ${esc(item.style)}">${avatarImg(user)}</span>`
            : `<span class="owned-icon ${item.kind === 'chat_bubble' ? esc(item.style) : ''}">${item.emoji}</span>`}
          <b>${esc(item.name)}</b>
          <small>${item.is_equipped ? 'Kullanımda' : `${KIND_LABELS[item.kind] || ''} · ${daysLeft(item.owned_until)} gün`}</small>
        </button>`).join('')}
      ${user.is_me ? '<a class="frame-item frame-shop" href="#/store"><span class="owned-icon">🛍️</span><b>Mağaza</b><small>Yeni eşya al</small></a>' : ''}
    </div>`;

  // Vitrin: takılı dört eşya büyük kartlarda (çerçeve avatarla, balon örnek yazıyla önizlenir)
  const showcaseCard = (kind) => {
    const item = items.find((i) => i.kind === kind && i.is_equipped);
    let preview = '<span class="vitrin-emoji is-none">—</span>';
    if (item && kind === 'frame') preview = `<span class="frame-preview ${esc(item.style)}">${avatarImg(user)}</span>`;
    else if (item && kind === 'chat_bubble') preview = `<span class="vitrin-bubble ${esc(item.style)}">Merhaba 👋</span>`;
    else if (item) preview = `<span class="vitrin-emoji">${item.emoji}</span>`;
    return `
      <div class="vitrin-card ${item ? 'is-on' : ''}">
        ${preview}
        <b>${esc(item ? item.name : KIND_LABELS[kind])}</b>
        <small>${item ? KIND_LABELS[kind] : (user.is_me ? 'Takılı değil' : 'Yok')}</small>
      </div>`;
  };

  // En çok gönderenler: 2. solda, 1. ortada (büyük), 3. sağda
  const podium = (gifters) => {
    if (!gifters.length) return '';
    const order = [[gifters[1], 2], [gifters[0], 1], [gifters[2], 3]];
    return `
      <h3 class="sub-title">En çok gönderenler</h3>
      <div class="gifter-podium">
        ${order.map(([g, rank]) => (g ? `
          <a class="gifter rank-${rank}" href="#/profile/${g.user.id}">
            <span class="gifter-avatar">${avatarImg(g.user)}<i>${rank}</i></span>
            <b>${esc(g.user.display_name)}</b><small>🪙 ${formatCount(g.coins)}</small>
          </a>` : '<span class="gifter is-empty"></span>')).join('')}
      </div>`;
  };

  const panels = {
    posts: () => (moments.length
      ? `<div class="moment-grid">${moments.map(momentTile).join('')}</div>`
      : `<div class="profile-empty">
           <img src="assets/icons3d/chat-text.webp" alt="" />
           <p>${user.is_me ? 'İlk anını paylaş: takipçilerin Anılar sekmesinde görür.' : 'Henüz paylaşımı yok.'}</p>
           ${user.is_me ? '<button class="btn btn-primary" data-action="compose">Anı paylaş</button>' : ''}
         </div>`),

    gifts: () => {
      if (!giftWall) return '<div class="loading"><div class="spinner"></div></div>';
      const total = giftWall.reduce((sum, g) => sum + g.count, 0);
      return `
        ${podium(extras.top_gifters)}
        <h3 class="sub-title">Hediye duvarı <small>${formatCount(total)} hediye</small></h3>
        ${giftWall.length ? `
          <div class="gift-wall-grid">
            ${giftWall.map((g) => `
              <span class="gift-wall-cell" title="${esc(g.name)}"><i>${g.emoji}</i><b>×${formatCount(g.count)}</b><small>${esc(g.name)}</small></span>`).join('')}
          </div>` : `
          <div class="profile-empty">
            <img src="assets/icons3d/gift.webp" alt="" />
            <p>${user.is_me ? 'Henüz hediye almadın.' : 'Henüz hediye almamış. İlk hediyeyi sen gönder!'}</p>
            ${user.is_me ? '' : '<button class="btn btn-primary" data-action="gift">Hediye gönder</button>'}
          </div>`}`;
    },

    showcase: () => `
      <div class="vitrin-grid">${['frame', 'entry_effect', 'chat_bubble', 'badge'].map(showcaseCard).join('')}</div>
      <h3 class="sub-title">${user.is_me ? 'Eşyalarım' : 'Eşyaları'} <small>${items.length}${user.is_me && items.length ? ' · dokun: tak / çıkar' : ''}</small></h3>
      ${ownedGrid()}
      ${!items.length && !user.is_me ? '<p class="member-empty">Henüz eşyası yok.</p>' : ''}`,

    badges: () => {
      const badges = items.filter((i) => i.kind === 'badge');
      return `
        ${levelProgress(user)}
        ${badges.length ? `
          <h3 class="sub-title">Rozetler <small>${badges.length}</small></h3>
          <div class="badge-wall">${badges.map((b) => `
            <span class="badge-wall-item ${b.is_equipped ? 'is-on' : ''}" title="${esc(b.name)}"><i>${b.emoji}</i><small>${esc(b.name)}</small></span>`).join('')}
          </div>` : ''}
        <h3 class="sub-title">Başarılar <small>${extras.achievements.filter((a) => a.is_unlocked).length} / ${extras.achievements.length}</small></h3>
        <div class="achievement-grid">
          ${extras.achievements.map((a) => `
            <div class="achievement ${a.is_unlocked ? 'is-unlocked' : ''}">
              <i>${a.emoji}</i><b>${esc(a.name)}</b><small>${esc(a.detail)}</small>
            </div>`).join('')}
        </div>`;
    },

    about: () => `
      <div class="about-stats">
        <span><b>🪙 ${formatCoins(extras.stats.gifts_sent_coins)}</b><small>Gönderdiği hediye</small></span>
        <span><b>💎 ${formatCoins(extras.stats.gifts_received_diamonds)}</b><small>Aldığı hediye</small></span>
        <span><b>${extras.stats.rooms_count}</b><small>Odası</small></span>
      </div>
      <dl class="about">
        <div><dt>Kullanıcı adı</dt><dd>@${esc(user.username)}</dd></div>
        <div><dt>Ülke</dt><dd>${user.country ? `${flagEmoji(user.country)} ${esc(countryName(user.country))}` : '—'}</dd></div>
        <div><dt>Şehir</dt><dd>${esc(user.city || '—')}</dd></div>
        <div><dt>Yaş</dt><dd>${user.age || '—'}</dd></div>
        <div><dt>VIP</dt><dd>${user.vip_level ? `VIP ${user.vip_level}` : 'Yok'}</dd></div>
        <div><dt>Arkadaş</dt><dd>${formatCount(user.friends_count)}</dd></div>
        <div><dt>Üyelik</dt><dd>${user.joined_days} gün</dd></div>
      </dl>`,
  };

  function showTab(tabId) {
    activeTab = tabId;
    root.querySelectorAll('#profile-tabs button').forEach((b) => b.classList.toggle('is-active', b.dataset.tab === tabId));
    panel.innerHTML = panels[tabId]();
    if (tabId === 'gifts' && !giftWall) {
      api.getGiftWall(user.id).then((wall) => { giftWall = wall; }).catch(() => { giftWall = []; })
        .then(() => { if (activeTab === 'gifts') panel.innerHTML = panels.gifts(); });
    }
  }
  showTab(activeTab);

  const repaintMoments = (list) => {
    moments = list;
    root.querySelector('#moment-count').textContent = moments.length || '';
    if (activeTab === 'posts') showTab('posts');
  };
  bindMomentActions(root, { getList: () => moments, onChange: repaintMoments });

  // ─── CP (çift) ─────────────────────────────────────────────────────────────
  // Kart: iki avatar + atan kalp, kaç gündür, sevgi puanı (birbirine gönderdikleri hediyeler) ve CP seviyesi.
  // Seviye atlamak için birbirlerine hediye göndermeleri gerekir (bkz. couple_service.CP_LEVELS).
  const cpSlot = root.querySelector('#cp-slot');
  let myCp = null;        // benim CP durumum (teklifler dahil)
  let theirCp = null;     // başkasının profilindeyse onun CP'si

  const cpLevelBar = (couple) => {
    const next = couple.next_level_coins;
    const percent = next ? Math.min(100, Math.round((couple.cp_coins / next) * 100)) : 100;
    return `
      <div class="cp-level">
        <span><b>CP Lv.${couple.level}</b><small>${next ? `${formatCount(couple.cp_coins)} / ${formatCount(next)} sevgi puanı` : `${formatCount(couple.cp_coins)} sevgi puanı · en üst seviye`}</small></span>
        <i style="--progress:${percent}%"></i>
      </div>`;
  };
  const cpPair = (left, right) => `
    <div class="cp-pair">
      ${left}
      <span class="cp-beat"><img src="assets/icons3d/heart.webp" alt="" /></span>
      ${right}
    </div>`;
  const cpFace = (person) => `<a class="cp-face" href="#/profile/${person.id}">${avatarImg(person)}</a>`;
  const emptySeat = '<span class="cp-face is-empty">?</span>';

  function cpCardHtml() {
    const shown = user.is_me ? myCp?.active : theirCp;
    if (shown) {
      return `
        <div class="cp-card">
          ${cpPair(cpFace(user), cpFace(shown.partner))}
          <b class="cp-names">${esc(user.display_name)} <i>&amp;</i> ${esc(shown.partner.display_name)}</b>
          <small class="cp-days">💞 ${daysSince(shown.since)} gündür CP</small>
          ${cpLevelBar(shown)}
        </div>`;
    }
    if (user.is_me) {
      return `
        <div class="cp-card is-empty is-compact">
          ${cpPair(cpFace(user), emptySeat)}
          <b class="cp-names">CP koltuğun boş</b>
          <small class="cp-days">Beğendiğin birinin profilinden 💍 CP teklif et</small>
        </div>`;
    }
    // Başkasının profili, onun CP'si yok: ben de boştaysam teklif et / bekleyen teklif
    if (!myCp || myCp.active) return '';
    const outgoing = myCp.outgoing.some((r) => r.partner.id === user.id);
    const incoming = myCp.incoming.some((r) => r.partner.id === user.id);
    let action = `<button class="btn btn-cp" data-cp="propose">💍 CP teklif et · 🪙 ${formatCount(myCp.proposal_price)}</button>`;
    if (outgoing) action = `<small class="cp-days">Teklifin yanıt bekliyor</small><button class="btn btn-sm btn-soft" data-cp="decline" data-partner="${user.id}">Teklifi geri çek</button>`;
    if (incoming) action = `<small class="cp-days">Sana CP teklif etti 💍</small><span class="cp-answer"><button class="btn btn-sm btn-primary" data-cp="accept" data-partner="${user.id}">Kabul</button><button class="btn btn-sm btn-soft" data-cp="decline" data-partner="${user.id}">Reddet</button></span>`;
    return `
      <div class="cp-card is-empty is-compact">
        ${cpPair(cpFace(me), cpFace(user))}
        <b class="cp-names">${esc(me.display_name)} <i>&amp;</i> ${esc(user.display_name)}?</b>
        ${action}
      </div>`;
  }

  // Bana gelen / benim gönderdiğim teklifler: büyük kutu yerine küçük şerit, dokununca panel
  function cpRequestStrip() {
    if (!user.is_me || !myCp) return '';
    if (!myCp.incoming.length && !myCp.outgoing.length) return '';
    const text = myCp.incoming.length ? `${myCp.incoming.length} CP teklifin var` : 'CP teklifin yanıt bekliyor';
    return `<button class="cp-strip" data-cp="requests"><span>💍</span><b>${text}</b>${icon('chevron-right', 16)}</button>`;
  }

  async function renderCp() {
    try {
      [myCp, theirCp] = await Promise.all([api.getCouple(), user.is_me ? null : api.getUserCouple(user.id)]);
    } catch {
      return;
    }
    const html = `${cpRequestStrip()}${cpCardHtml()}`;
    cpSlot.innerHTML = html ? `<section class="cp-section">${html}</section>` : '';
  }

  function openCpRequests() {
    const row = (r, incoming) => `
      <div class="member-row">
        <a href="#/profile/${r.partner.id}" data-close>${avatarImg(r.partner, 'avatar-md')}</a>
        <span class="member-info"><b>${esc(r.partner.display_name)}</b><small>${incoming ? 'Sana CP teklif etti 💍' : 'Yanıt bekleniyor'}</small></span>
        ${incoming
          ? `<button class="btn btn-sm btn-primary" data-cp="accept" data-partner="${r.partner.id}">Kabul</button>
             <button class="btn btn-sm btn-soft" data-cp="decline" data-partner="${r.partner.id}">Reddet</button>`
          : `<button class="btn btn-sm btn-soft" data-cp="decline" data-partner="${r.partner.id}">Geri çek</button>`}
      </div>`;
    const sheet = openSheet(`
      <h2 class="sheet-title">💍 CP teklifleri</h2>
      <div class="sheet-list cp-request-list">${myCp.incoming.map((r) => row(r, true)).join('')}${myCp.outgoing.map((r) => row(r, false)).join('')}</div>`);
    sheet.el.addEventListener('click', (event) => {
      if (event.target.closest('[data-cp]')) handleCp(event).then(() => sheet.close());
    });
  }

  function confirmPropose() {
    const sheet = openSheet(`
      <div class="cp-confirm">
        ${cpPair(`<span class="cp-face">${avatarImg(me)}</span>`, `<span class="cp-face">${avatarImg(user)}</span>`)}
        <h2 class="sheet-title">${esc(user.display_name)} kişisine CP teklif et</h2>
        <p>Yüzük bedeli <b>🪙 ${formatCount(myCp.proposal_price)}</b>. Kabul ederse profillerinizde CP kartınız çıkar; birbirinize gönderdiğiniz hediyeler CP seviyenizi yükseltir. Reddederse coin iade edilir.</p>
        <button class="btn btn-cp btn-block" data-confirm-propose>💍 Teklif et</button>
      </div>`);
    const confirm = sheet.el.querySelector('[data-confirm-propose]');
    confirm.addEventListener('click', async () => {
      confirm.disabled = true;
      try {
        await api.proposeCouple(user.id);
        sheet.close();
        toast(`💍 ${user.display_name} kişisine CP teklif ettin. Reddedilirse coin iade edilir.`, 'success');
        await renderCp();
      } catch (error) {
        confirm.disabled = false;
        toast(error.code === 'insufficient_balance' ? 'Coin bakiyen yetersiz.' : error.message, 'error');
      }
    });
  }

  async function handleCp(event) {
    const button = event.target.closest('[data-cp]');
    if (!button) return;
    const kind = button.dataset.cp;
    if (kind === 'propose') { confirmPropose(); return; }
    if (kind === 'requests') { openCpRequests(); return; }
    button.disabled = true;
    const partnerId = Number(button.dataset.partner);
    try {
      if (kind === 'accept') {
        await api.acceptCouple(partnerId);
        toast("💞 Artık CP'siniz!", 'success');
      } else if (kind === 'decline') {
        await api.declineCouple(partnerId);
      }
      await renderCp();
    } catch (error) {
      toast(error.message, 'error');
      button.disabled = false;
    }
  }

  renderCp();
  const stopCp = onInbox('couple:updated', renderCp);
  cpSlot.addEventListener('click', handleCp);

  // ─── Hediye (başkasının profilinde): ikinizin sohbetine hediye olarak gider ───
  async function openProfileGift() {
    try {
      const [gifts, fresh, conversationId] = await Promise.all([
        api.listGifts(), api.getMe(), api.openConversationWith(user.id),
      ]);
      openGiftSheet({
        gifts, balance: fresh.coin_balance, receivers: [user],
        async send({ giftId, quantity }) {
          const result = await api.sendConversationGift(conversationId, giftId, quantity);
          giftWall = null;   // Hediyeler sekmesi yeniden yüklensin
          if (activeTab === 'gifts') showTab('gifts');
          return { ...result, closeSheet: true };
        },
      });
    } catch (error) {
      toast(error.message, 'error');
    }
  }

  function openMenu() {
    const sheet = openSheet(`
      <div class="menu-list">
        <button data-menu="share">${icon('share', 20)} Profili paylaş</button>
        ${user.is_me
          ? `<a href="#/my-rooms" data-close>${icon('mic', 20)} Yayın odam</a>
             <a href="#/agency" data-close>${icon('building', 20)} Ajans</a>
             ${user.staff_role ? `<a href="${ADMIN_URL}" target="_blank" rel="noopener" data-close>🛡️ Yönetim paneli (masaüstü)</a>` : ''}
             <a href="#/settings" data-close>${icon('edit', 20)} Ayarlar</a>
             ${myCp?.active ? '<button data-menu="breakup">💔 CP\'yi sonlandır</button>' : ''}
             <button data-menu="logout" class="is-danger">${icon('logout', 20)} Çıkış yap</button>`
          : `<button data-menu="block">${icon('lock', 20)} ${user.is_blocked ? 'Engeli kaldır' : 'Engelle'}</button>
             <button data-menu="report" class="is-danger">${icon('close', 20)} Şikâyet et</button>`}
      </div>`);
    sheet.el.addEventListener('click', async (event) => {
      const item = event.target.closest('[data-menu]');
      if (!item) return;
      sheet.close();
      if (item.dataset.menu === 'breakup') {
        try {
          await api.breakUpCouple();
          toast('CP sonlandırıldı');
          await renderCp();
        } catch (error) {
          toast(error.message, 'error');
        }
      } else if (item.dataset.menu === 'logout') {
        await api.logout();
        location.hash = '#/auth';
      } else if (item.dataset.menu === 'report') {
        openReportSheet('user', user.id, user.display_name);
      } else if (item.dataset.menu === 'block') {
        try {
          const { is_blocked: isBlocked } = await api.setBlocked(user.id, !user.is_blocked);
          user.is_blocked = isBlocked;
          toast(isBlocked ? `${user.display_name} engellendi. Birbirinize mesaj ve hediye gönderemezsiniz.` : 'Engel kaldırıldı', 'success');
        } catch (error) {
          toast(error.message, 'error');
        }
      } else {
        navigator.clipboard?.writeText(`${location.origin}${location.pathname}#/profile/${user.id}`).catch(() => {});
        toast('Profil bağlantısı kopyalandı');
      }
    });
  }

  root.addEventListener('click', async (event) => {
    // Profil / kapak fotoğrafına dokununca büyüt
    const photo = event.target.closest('[data-view-photo]');
    if (photo) return openPhotoViewer(photo.dataset.viewPhoto || photo.src);
    const tab = event.target.closest('[data-tab]');
    if (tab) return showTab(tab.dataset.tab);

    // Kendi eşyama dokununca takılır ya da çıkarılır (aynı türden takılı olan otomatik çıkar)
    const owned = event.target.closest('[data-owned-item]');
    if (owned) {
      if (!user.is_me) return;
      const selected = items.find((i) => i.id === Number(owned.dataset.ownedItem));
      try {
        await api.equipStoreItem(selected.id, !selected.is_equipped);
        items = await api.listUserItems(user.id);
        const frame = items.find((i) => i.kind === 'frame' && i.is_equipped);
        avatarEl.className = `profile-avatar ${frame ? frame.style : ''}`;
        toast(selected.is_equipped ? `${selected.name} çıkarıldı` : `${selected.name} takıldı`, 'success');
        return showTab('showcase');
      } catch (error) {
        return toast(error.message, 'error');
      }
    }

    const followList = event.target.closest('[data-follow-list]');
    if (followList) {
      openFollowList(user, followList.dataset.followList, me.id).catch((error) => toast(error.message, 'error'));
      return;
    }

    const action = event.target.closest('[data-action]')?.dataset.action;
    if (!action) return;
    const button = event.target.closest('[data-action]');

    if (action === 'menu') {
      openMenu();
    } else if (action === 'copy-id') {
      navigator.clipboard?.writeText(String(user.vanity_id || user.id)).catch(() => {});
      toast('ID kopyalandı');
    } else if (action === 'follow') {
      try {
        const { is_following: isFollowing } = await api.toggleFollow(user.id);
        button.textContent = isFollowing ? 'Takiptesin' : 'Takip et';
        button.className = `btn ${isFollowing ? 'btn-soft' : 'btn-primary'}`;
      } catch (error) {
        toast(error.message, 'error');
      }
    } else if (action === 'message') {
      try {
        const conversationId = await api.openConversationWith(user.id);
        location.hash = `#/chat/${conversationId}`;
      } catch (error) {
        toast(error.message, 'error');
      }
    } else if (action === 'gift') {
      openProfileGift();
    } else if (action === 'compose') {
      openComposer((moment) => { repaintMoments([moment, ...moments]); showTab('posts'); })
        .catch((error) => toast(error.message, 'error'));
    } else if (action === 'edit') {
      // Kaydedilince ekranı yeniden çiz (yönlendirici aynı adresi baştan yükler)
      openEditProfileSheet(user, () => window.dispatchEvent(new HashChangeEvent('hashchange')))
        .catch((error) => toast(error.message, 'error'));
    }
  });

  return () => stopCp?.();
}

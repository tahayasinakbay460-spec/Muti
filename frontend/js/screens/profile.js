// Profil: hem alt çubuktaki Profil sekmesi (#/profile = benim profilim) hem başkasınınki (#/profile/:id).
// 2026-12-14 müşteri + kullanıcı isteği: Instagram havası, turkuaz-siyah tema. Kapak fotoğrafı, üstüne binen yuvarlak köşeli
// sayfa; avatar + sayılar yan yana, ad, ID, biyografi, VIP / seviye plakası, iki tuş, yuvarlak "öne çıkanlar" (CP + başarılar),
// ikonlu üç sekme (anı ızgarası · hediyeler · bilgiler). Cüzdan, mağaza, ayarlar gibi sayfalar ☰ menüsünde.
// Ajans ve Yayın odam burada YOK: Odalar → Ben sekmesinde (kullanıcı kararı).
// Adres ekleri: ?tab=about sekmeyi, ?cp=1 CP teklif panelini açar.
import { api } from '../api.js';
import { ADMIN_URL, IS_STORE_APP } from '../config.js';
import { esc, icon, avatarImg, formatCoins, formatCount, toast, openSheet, daysLeft, openPhotoViewer, userName } from '../ui.js';
import { countryName, flagEmoji } from '../countries.js';
import { openEditProfileSheet } from './edit-profile.js';
import { openGiftSheet } from './gift-sheet.js';
import { openReportSheet } from './report.js';
import { onInbox } from '../inbox.js';
import { momentTile, bindMomentActions, openComposer } from './moments.js';

const KIND_LABELS = { frame: 'Çerçeve', entry_effect: 'Giriş efekti', chat_bubble: 'Sohbet balonu', badge: 'Rozet' };
const TABS = [
  { id: 'posts', label: 'Anılar', icon: 'grid' },
  { id: 'gifts', label: 'Hediyeler', icon: 'gift' },
  { id: 'about', label: 'Hakkında', icon: 'user' },
];
const daysSince = (iso) => Math.max(1, Math.ceil((Date.now() - new Date(iso)) / 86400000));

// Teklif edilecek kişiyi takip ettiklerim arasından seçtirir; seçince o profil teklif paneliyle açılır (?cp=1)
async function openCpPicker(me) {
  const people = await api.listUserFollowing(me.id);
  openSheet(`
    <h2 class="sheet-title">Kime CP teklif edeceksin?</h2>
    <div class="sheet-list">
      ${people.map((u) => `
        <a class="member-row" href="#/profile/${u.id}?cp=1" data-close>
          ${avatarImg(u, 'avatar-md')}<span class="member-info"><b>${esc(u.display_name)}</b><small>@${esc(u.username)}</small></span>${icon('chevron-right', 16)}
        </a>`).join('') || '<p class="member-empty">Önce birini takip et, sonra buradan seç.</p><a class="btn btn-primary btn-block" href="#/friends" data-close>Arkadaş bul</a>'}
    </div>`, { className: people.length > 5 ? 'sheet-tall' : '' });
}

function copyProfileLink(userId) {
  navigator.clipboard?.writeText(`${location.origin}${location.pathname}#/profile/${userId}`).catch(() => {});
  toast('Profil bağlantısı kopyalandı');
}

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
export async function openFollowList(user, initialKind, myId) {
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

export async function renderProfile(root, { params, query = {} }) {
  const me = await api.getMe();
  const user = params[0] && Number(params[0]) !== me.id ? await api.getUser(params[0]) : me;
  const isTab = !params[0];   // alt çubuktaki sekmeden açıldı: geri tuşu yok
  const [extras, initialItems, initialMoments, dealer] = await Promise.all([
    api.getProfileExtras(user.id), api.listUserItems(user.id), api.listUserMoments(user.id),
    user.is_me ? api.getMyDealerPanel().catch(() => null) : null,
  ]);
  let items = initialItems;
  let moments = initialMoments;
  let giftWall = null;   // ilk kez Onurlar sekmesi açılınca yüklenir
  let activeTab = TABS.some((t) => t.id === query.tab) ? query.tab : 'posts';
  const room = extras.current_room;
  const roomHref = room ? `#/${room.kind === 'live' ? 'live' : 'room'}/${room.id}` : '';

  const unlocked = extras.achievements.filter((a) => a.is_unlocked);
  // Takip etmiyorsam turkuaz ana tuş, ediyorsam sönük
  const followButton = (isFollowing) => `
    <button class="pf-follow ${isFollowing ? 'is-on' : ''}" data-action="follow" aria-label="${isFollowing ? 'Takibi bırak' : 'Takip et'}">${isFollowing ? `${icon('check', 17)} Takiptesin` : `${icon('plus', 17)} Takip et`}</button>`;

  root.innerHTML = `
    <div class="pf">
      <div class="pf-cover">${user.cover_url ? `<img src="${esc(user.cover_url)}" alt="Kapak fotoğrafı" data-view-photo />` : ''}</div>
      <header class="pf-bar">
        ${isTab ? '<span></span>' : `<a class="icon-btn icon-btn-plain" href="${user.is_me ? '#/profile' : '#/home'}" data-back aria-label="Geri">${icon('chevron-left', 22)}</a>`}
        <button class="icon-btn icon-btn-plain" data-action="menu" aria-label="Menü">${icon(user.is_me ? 'menu' : 'more', 22)}</button>
      </header>
      ${room ? `
        <a class="pf-room" href="${roomHref}" title="${esc(room.title)}">
          <span class="eq"><i></i><i></i><i></i></span> ${room.kind === 'live' ? 'Yayında · İzle' : 'Odada · Katıl'} ${icon('chevron-right', 14)}
        </a>` : ''}

      <div class="pf-page">
        <section class="pf-head">
          <div class="pf-top">
            <div class="profile-avatar ${esc(user.frame || '')}" id="profile-avatar">
              ${user.avatar_url ? `<button class="profile-avatar-btn" data-view-photo="${esc(user.avatar_url)}" aria-label="Profil fotoğrafını büyüt">${avatarImg(user)}</button>` : avatarImg(user)}
              ${user.is_me ? `<button class="pf-add" data-action="compose" aria-label="Anı paylaş">${icon('plus', 15)}</button>` : user.is_online ? '<span class="online-dot"></span>' : ''}
            </div>
            <div class="pf-counts">
              <button data-show-tab="posts"><b id="moment-count">${formatCount(moments.length)}</b><small>Anı</small></button>
              <button data-follow-list="followers"><b>${formatCount(user.followers_count)}</b><small>Takipçi</small></button>
              <button data-follow-list="following"><b>${formatCount(user.following_count)}</b><small>Takip</small></button>
            </div>
          </div>

          <div class="pf-who">
            <h1>${userName(user)}${user.is_verified ? `<span class="verified">${icon('verified', 17)}</span>` : ''}</h1>
            ${user.bio ? `<p class="pf-bio">${esc(user.bio)}</p>` : ''}
          </div>

          <div class="pf-plates">
            ${user.vip_level
              ? `<a class="pf-plate is-vip" href="#/vip"><img src="assets/icons3d/crown.webp" alt="" />VIP ${user.vip_level}</a>`
              : user.is_me ? '<a class="pf-plate is-vip" href="#/vip"><img src="assets/icons3d/crown.webp" alt="" />VIP ol</a>' : ''}
            <span class="pf-plate"><img src="assets/icons3d/medal.webp" alt="" />Lv.${user.level}</span>
            ${user.is_dealer ? '<span class="pf-plate is-dealer">🪙 Resmi bayi</span>' : ''}
            <span class="pf-plate-pair">${user.is_host ? '<span class="pf-plate is-host"><img src="assets/icons3d/mic.webp" alt="" />Yayıncı</span>' : ''}<button class="pf-plate pf-id ${user.vanity_id ? 'vanity-id' : ''}" data-action="copy-id">ID ${esc(String(user.vanity_id || user.id))} ${icon('copy', 13)}</button></span>
          </div>

          <div class="pf-actions">
            ${user.is_me
              ? `<button data-action="edit">Profili düzenle</button>
                 <button data-action="share">Profili paylaş</button>`
              : `${followButton(user.is_following)}
                 <button data-action="message">Mesaj</button>
                 <button class="pf-square" data-action="gift" aria-label="Hediye gönder">${icon('gift', 20)}</button>`}
          </div>
          <div id="cp-slot"></div>
        </section>

        <div class="pf-highlights" id="pf-highlights"></div>

        <nav class="pf-tabs" id="profile-tabs">
          ${TABS.map((t) => `<button class="${t.id === activeTab ? 'is-active' : ''}" data-tab="${t.id}" aria-label="${t.label}" title="${t.label}">${icon(t.icon, 23)}</button>`).join('')}
        </nav>
        <div id="tab-panel" class="profile-panel"></div>
      </div>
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
        ${total ? `<div class="pf-total"><b>${formatCount(total)}</b><span>alınan hediye</span></div>` : ''}
        ${giftWall.length ? `
          <div class="gift-wall-grid">
            ${giftWall.map((g) => `
              <span class="gift-wall-cell" title="${esc(g.name)}"><i>${g.emoji}</i><b>×${formatCount(g.count)}</b><small>${esc(g.name)}</small></span>`).join('')}
          </div>` : `
          <div class="profile-empty">
            <img src="assets/icons3d/gift.webp" alt="" />
            <p>${user.is_me ? 'Henüz hediye almadın.' : 'Henüz hediye almamış. İlk hediyeyi sen gönder!'}</p>
            ${user.is_me ? '' : '<button class="btn btn-primary" data-action="gift">Hediye gönder</button>'}
          </div>`}
        ${podium(extras.top_gifters)}
        ${user.is_me ? levelProgress(user) : ''}`;
    },

    about: () => {
      const worn = items.filter((i) => i.is_equipped);
      const row = (label, value) => (value ? `<div><dt>${label}</dt><dd>${value}</dd></div>` : '');
      return `
        <dl class="about">
          ${row('Kullanıcı adı', `@${esc(user.username)}`)}
          ${row('Ülke', user.country && `${flagEmoji(user.country)} ${esc(countryName(user.country))}`)}
          ${row('Şehir', esc(user.city || ''))}
          ${row('Yaş', user.age)}
          ${row('Arkadaş', formatCount(user.friends_count))}
          ${row('Üyelik', `${user.joined_days} gün`)}
          ${row('Gönderdiği hediye', `🪙 ${formatCoins(extras.stats.gifts_sent_coins)}`)}
          ${row('Aldığı hediye', `💎 ${formatCoins(extras.stats.gifts_received_diamonds)}`)}
        </dl>
        ${user.is_me ? `
          <h3 class="sub-title">Eşyalarım <small>${items.length ? 'dokun: tak / çıkar' : ''}</small></h3>${ownedGrid()}`
          : worn.length ? `
          <h3 class="sub-title">Kullandığı eşyalar</h3>
          <div class="pf-medals">${worn.map((i) => `<span title="${KIND_LABELS[i.kind] || ''}"><i>${i.emoji}</i>${esc(i.name)}</span>`).join('')}</div>` : ''}`;
    },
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

  function jumpToTab(tabId) {
    showTab(tabId);
    root.querySelector('#profile-tabs').scrollIntoView({ behavior: 'smooth' });
  }

  const repaintMoments = (list) => {
    moments = list;
    root.querySelector('#moment-count').textContent = formatCount(moments.length);
    if (activeTab === 'posts') showTab('posts');
  };
  bindMomentActions(root, { getList: () => moments, onChange: repaintMoments });

  // ─── CP (çift) ─────────────────────────────────────────────────────────────
  // Kart: iki avatar + atan kalp, kaç gündür, sevgi puanı (birbirine gönderdikleri hediyeler) ve CP seviyesi.
  // Seviye atlamak için birbirlerine hediye göndermeleri gerekir (bkz. couple_service.CP_LEVELS).
  const cpSlot = root.querySelector('#cp-slot');
  const highlights = root.querySelector('#pf-highlights');

  // Instagram'ın "öne çıkanlar"ı gibi yuvarlaklar: önce CP (yoksa bende "CP seç"), sonra kazanılan başarılar
  function renderHighlights() {
    const shown = shownCp();
    let cp = '';
    if (shown) {
      cp = `<button class="pf-circle is-cp" data-cp="card"><span>${avatarImg(shown.partner)}<img class="pf-circle-heart" src="assets/icons3d/heart.webp" alt="" /></span><small>${esc(shown.partner.display_name)}</small></button>`;
    } else if (user.is_me && myCp && !myCp.incoming.length && !myCp.outgoing.length) {
      cp = `<button class="pf-circle is-new" data-action="find-cp"><span>${icon('plus', 24)}</span><small>CP seç</small></button>`;
    }
    highlights.innerHTML = cp + unlocked.map((a) => `
      <button class="pf-circle" data-achievement="${esc(a.detail)}"><span>${a.emoji}</span><small>${esc(a.name)}</small></button>`).join('');
  }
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

  // CP'si varsa öne çıkanlarda görünür; burada yalnızca bana gelen teklifin kabul/ret satırı durur
  const shownCp = () => (user.is_me ? myCp?.active : theirCp);

  function cpRowHtml() {
    if (user.is_me || !myCp?.incoming.some((r) => r.partner.id === user.id)) return '';
    return `
      <div class="pf-row"><span>Sana CP teklif etti 💍</span>
        <button class="btn btn-sm btn-primary" data-cp="accept" data-partner="${user.id}">Kabul</button>
        <button class="btn btn-sm btn-soft" data-cp="decline" data-partner="${user.id}">Reddet</button></div>`;
  }

  function openCpCard() {
    const shown = shownCp();
    openSheet(`
      <div class="cp-card">
        ${cpPair(cpFace(user), cpFace(shown.partner))}
        <b class="cp-names">${esc(user.display_name)} <i>&amp;</i> ${esc(shown.partner.display_name)}</b>
        <small class="cp-days">💞 ${daysSince(shown.since)} gündür CP</small>
        ${cpLevelBar(shown)}
      </div>`);
  }

  // ⋮ menüsündeki CP satırı (başkasının profilinde, ikimiz de boştaysak)
  const canPropose = () => !user.is_me && myCp && !myCp.active && !theirCp
    && !myCp.incoming.some((r) => r.partner.id === user.id);

  function cpMenuItem() {
    if (!canPropose()) return '';
    return myCp.outgoing.some((r) => r.partner.id === user.id)
      ? `<button data-menu="cp-cancel">${icon('heart', 20)} CP teklifini geri çek</button>`
      : `<button data-menu="cp">${icon('heart', 20)} CP teklif et</button>`;
  }

  // Bana gelen / benim gönderdiğim teklifler: büyük kutu yerine küçük şerit, dokununca panel
  function cpRequestStrip() {
    if (!user.is_me || !myCp) return '';
    if (!myCp.incoming.length && !myCp.outgoing.length) return '';
    const text = myCp.incoming.length ? `${myCp.incoming.length} CP teklifin var` : 'CP teklifin yanıt bekliyor';
    return `<button class="pf-row" data-cp="requests"><span>💍 <b>${text}</b></span>${icon('chevron-right', 16)}</button>`;
  }

  async function renderCp() {
    try {
      [myCp, theirCp] = await Promise.all([api.getCouple(), user.is_me ? null : api.getUserCouple(user.id)]);
    } catch {
      return;
    }
    cpSlot.innerHTML = `${cpRequestStrip()}${cpRowHtml()}`;
    renderHighlights();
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
    if (kind === 'card') { openCpCard(); return; }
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

  renderHighlights();
  renderCp().then(() => {
    // "CP seç"ten gelindiyse teklif paneli açılır; adres temizlenir ki yenilenince tekrar açılmasın
    if (!query.cp || !root.isConnected) return;
    history.replaceState(history.state, '', `#/profile/${user.id}`);
    if (canPropose() && !myCp.outgoing.some((r) => r.partner.id === user.id)) confirmPropose();
    else if (theirCp) toast(`${user.display_name} kişisinin zaten CP'si var.`);
  });
  const stopCp = onInbox('couple:updated', renderCp);
  cpSlot.addEventListener('click', handleCp);
  highlights.addEventListener('click', handleCp);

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
          giftWall = null;   // Onurlar sekmesi yeniden yüklensin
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
        ${user.is_me ? '' : `<button data-menu="share">${icon('share', 20)} Profili paylaş</button>`}
        ${user.is_me
          ? `<a href="#/wallet" data-close>${icon('wallet', 20)} Cüzdan <small>🪙 ${formatCoins(user.coin_balance ?? 0)}</small></a>
             <a href="#/store" data-close>${icon('store', 20)} Mağaza</a>
             <button data-menu="items">${icon('sparkle', 20)} Eşyalarım</button>
             <a href="#/tasks" data-close>${icon('target', 20)} Görevler</a>
             <a href="#/visitors" data-close>${icon('eye', 20)} Ziyaretçiler <small>${formatCount(user.visitors_count)}</small></a>
             ${IS_STORE_APP ? '' : `<a href="#/coins-bank" data-close>${icon('building', 20)} Coins Bank</a>`}
             ${dealer && !IS_STORE_APP ? `<a href="#/dealer" data-close>${icon('diamond', 20)} Bayi paneli</a>` : ''}
             ${user.staff_role ? `<a href="${ADMIN_URL}" target="_blank" rel="noopener" data-close>${icon('building', 20)} Yönetim paneli (masaüstü)</a>` : ''}
             <a href="#/settings" data-close>${icon('settings', 20)} Ayarlar</a>
             ${myCp?.active ? '<button data-menu="breakup">💔 CP\'yi sonlandır</button>' : ''}
             <button data-menu="logout" class="is-danger">${icon('logout', 20)} Çıkış yap</button>`
          : `${cpMenuItem()}
             <button data-menu="block">${icon('lock', 20)} ${user.is_blocked ? 'Engeli kaldır' : 'Engelle'}</button>
             <button data-menu="report" class="is-danger">${icon('close', 20)} Şikâyet et</button>`}
      </div>`);
    sheet.el.addEventListener('click', async (event) => {
      const item = event.target.closest('[data-menu]');
      if (!item) return;
      sheet.close();
      if (item.dataset.menu === 'items') {
        jumpToTab('about');
      } else if (item.dataset.menu === 'cp') {
        confirmPropose();
      } else if (item.dataset.menu === 'cp-cancel') {
        await api.declineCouple(user.id).then(renderCp).catch((error) => toast(error.message, 'error'));
      } else if (item.dataset.menu === 'breakup') {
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
        copyProfileLink(user.id);
      }
    });
  }

  root.addEventListener('click', async (event) => {
    // Profil / kapak fotoğrafına dokununca büyüt
    const photo = event.target.closest('[data-view-photo]');
    if (photo) return openPhotoViewer(photo.dataset.viewPhoto || photo.src);
    const tab = event.target.closest('[data-tab]');
    if (tab) return showTab(tab.dataset.tab);
    const jump = event.target.closest('[data-show-tab]');   // sekmeyi aç ve oraya kaydır
    if (jump) {
      jumpToTab(jump.dataset.showTab);
      return;
    }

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
        return showTab('about');
      } catch (error) {
        return toast(error.message, 'error');
      }
    }

    const achievement = event.target.closest('[data-achievement]');
    if (achievement) return toast(achievement.dataset.achievement);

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
        button.outerHTML = followButton(isFollowing);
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
    } else if (action === 'share') {
      copyProfileLink(user.id);
    } else if (action === 'find-cp') {
      openCpPicker(me).catch((error) => toast(error.message, 'error'));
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

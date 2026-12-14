// "Ben" sayfası: alt çubuktaki Profil sekmesi, kişinin kendi kontrol paneli (başkasının gördüğü profil: `profile.js`).
// 2026-12-14 kullanıcı isteği: iskelet Yalla'ya yakın, Xena ve Instagram'dan parçalar, turkuaz-siyah tema.
// Seviye / ülke / yaş burada YOK (kullanıcı 2026-12-09: gereksiz). Sıra: kapağın eridiği üst alan (avatar, ad, ID,
// biyografi) → dört sayı → Düzenle / Paylaş → Cüzdan kartı (içinde günlük ödül + VIP) → dört kısayol → CP şeridi → satırlar.
import { api } from '../api.js';
import { ADMIN_URL } from '../config.js';
import { esc, icon, avatarImg, formatCoins, formatCount, openSheet, toast, userName } from '../ui.js';
import { onInbox } from '../inbox.js';
import { cpBanner, copyProfileLink, openFollowList, profileBackdrop } from './profile.js';
import { openEditProfileSheet } from './edit-profile.js';

// "CP'ni seç" şeridi kapatılınca bu cihazda bir daha gösterilmez
const CP_HINT_KEY = 'muti_cp_hint_closed';

function dailyTile(checkin) {
  if (!checkin) return '';
  const coins = formatCoins(checkin.rewards[checkin.day - 1] || 0);
  return checkin.claimed_today
    ? '<a class="me-mini is-daily" href="#/tasks"><span><b>Günlük ödül</b><small>Bugün alındı</small></span><img src="assets/icons3d/gift.webp" alt="" /></a>'
    : `<button class="me-mini is-daily is-ready" data-action="checkin"><span><b>Günlük ödül</b><small>+${coins} coin al ${icon('chevron-right', 12)}</small></span><img src="assets/icons3d/gift.webp" alt="" /></button>`;
}

function vipTile(vip) {
  if (!vip) return '';
  const next = vip.next_level_points;
  const percent = next ? Math.min(100, Math.round((vip.points / next) * 100)) : 100;
  const progress = next ? `${formatCount(next - vip.points)} puan kaldı` : 'En üst seviye';
  return `
    <a class="me-mini is-vip" href="#/vip">
      <span><b>${vip.level ? `VIP ${vip.level}` : 'VIP Kulüp'}</b><small>${vip.level ? progress : `Hemen katıl ${icon('chevron-right', 12)}`}</small>${vip.level ? `<i style="--progress:${percent}%"></i>` : ''}</span>
      <img src="assets/icons3d/crown.webp" alt="" />
    </a>`;
}

// CP'si varsa çift kartı, teklif geldiyse "Yanıtla", hiçbiri yoksa kapatılabilir davet
function cpSection(me, cp) {
  if (!cp) return '';
  if (cp.active) return cpBanner(me, cp.active, `href="#/profile/${cp.active.partner.id}"`);
  const pair = (other) => `
    <span class="cp-strip-pair">${avatarImg(me)}<img class="cp-strip-heart" src="assets/icons3d/heart.webp" alt="" />${other}</span>`;
  if (cp.incoming.length) {
    return `
      <a class="cp-strip" href="#/profile/${me.id}">
        ${pair(avatarImg(cp.incoming[0].partner))}
        <span class="cp-strip-text"><b>${cp.incoming.length} CP teklifi</b></span><em>Yanıtla</em>
      </a>`;
  }
  if (cp.outgoing.length || localStorage.getItem(CP_HINT_KEY)) return '';
  return `
    <div class="cp-strip is-empty">
      ${pair(`<span class="cp-strip-blank">${icon('user', 20)}</span>`)}
      <button class="cp-strip-cta" data-action="find-cp">CP'ni seç</button>
      <button class="cp-strip-close" data-action="close-cp" aria-label="Kapat">${icon('close', 13)}</button>
    </div>`;
}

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

export async function renderMe(root) {
  const me = await api.getMe();
  const [vip, checkin, cp, agency, dealer] = await Promise.all([
    api.getVip().catch(() => null),
    api.getCheckin().catch(() => null),
    api.getCouple().catch(() => null),
    api.getMyAgency().catch(() => null),
    api.getMyDealerPanel().catch(() => null),
  ]);
  const myProfile = `#/profile/${me.id}`;

  const tiles = [
    { href: '#/tasks', img: 'target', label: 'Görevler' },
    { href: '#/store', img: 'magic-trick', label: 'Mağaza' },
    { href: `${myProfile}?tab=about`, img: 'star', label: 'Eşyalarım' },
    { href: '#/leaderboard', img: 'trophy', label: 'Sıralama' },
  ];
  const rows = [
    { href: myProfile, img: 'picture', label: 'Anılarım' },
    { href: '#/my-rooms', img: 'mic', label: 'Yayın odam' },
    { href: '#/agency', img: 'travel', label: 'Ajans', detail: agency?.role === 'owner' ? 'Sahibi' : agency?.agency?.name || '' },
    { href: '#/events', img: 'calender', label: 'Etkinlikler' },
    ...(dealer ? [{ href: '#/dealer', img: 'medal', label: 'Bayi paneli' }] : []),
    { href: '#/settings', img: 'setting', label: 'Ayarlar' },
  ];

  root.innerHTML = `
    <div class="me-page">
      ${profileBackdrop(me)}
      <section class="me-card">
        <button class="me-avatar ${esc(me.frame || '')}" data-action="edit" aria-label="Profil fotoğrafını değiştir">${avatarImg(me)}<i>${icon('plus', 14)}</i></button>
        <div class="me-id">
          <a href="${myProfile}"><b>${userName(me)}${me.is_verified ? `<span class="verified">${icon('verified', 15)}</span>` : ''}</b></a>
          <button class="me-copy" data-action="copy-id">ID: ${esc(String(me.vanity_id || me.id))} ${icon('copy', 13)}</button>
        </div>
        <a class="me-open" href="${myProfile}" aria-label="Profilimi gör">${icon('chevron-right', 20)}</a>
      </section>
      ${me.bio ? `<p class="me-bio">${esc(me.bio)}</p>` : ''}

      <div class="me-counts">
        <a href="#/visitors"><b>${formatCount(me.visitors_count)}</b><small>Ziyaretçi</small></a>
        <button data-follow-list="following"><b>${formatCount(me.following_count)}</b><small>Takip</small></button>
        <button data-follow-list="followers"><b>${formatCount(me.followers_count)}</b><small>Takipçi</small></button>
        <a href="#/requests"><b>${formatCount(me.friends_count)}</b><small>Arkadaş</small></a>
      </div>

      <div class="me-actions">
        <button data-action="edit">Profili düzenle</button>
        <button data-action="share">Profili paylaş</button>
      </div>

      <section class="me-wallet">
        <a class="me-wallet-top" href="#/wallet">
          <b>Cüzdan</b>
          <span><img src="assets/icons3d/3d-coin.webp" alt="Coin" /><em id="me-coins">${formatCoins(me.coin_balance ?? 0)}</em></span>
          <span class="is-diamond">💎 <em>${formatCoins(me.diamond_balance ?? 0)}</em></span>
          ${icon('chevron-right', 16)}
        </a>
        <div class="me-minis"><div id="me-checkin-slot">${dailyTile(checkin)}</div>${vipTile(vip)}</div>
      </section>

      <nav class="me-grid">
        ${tiles.map((t) => `<a class="me-tile" href="${t.href}"><span><img src="assets/icons3d/${t.img}.webp" alt="" /></span><b>${t.label}</b></a>`).join('')}
      </nav>

      <div id="me-cp-slot">${cpSection(me, cp)}</div>

      <div class="me-rows">
        ${rows.map((r) => `<a href="${r.href}"><img src="assets/icons3d/${r.img}.webp" alt="" /><span>${r.label}</span>${r.detail ? `<small>${esc(r.detail)}</small>` : ''}${icon('chevron-right', 16)}</a>`).join('')}
        ${me.staff_role ? `<a href="${ADMIN_URL}" target="_blank" rel="noopener"><span class="me-row-emoji">🛡️</span><span>Yönetim paneli (masaüstü)</span>${icon('chevron-right', 16)}</a>` : ''}
      </div>
    </div>`;

  const cpSlot = root.querySelector('#me-cp-slot');
  // CP durumu değişince (teklif geldi / kabul edildi) şerit tazelenir
  const stopCp = onInbox('couple:updated', async () => {
    cpSlot.innerHTML = cpSection(me, await api.getCouple().catch(() => null));
  });

  root.addEventListener('click', async (event) => {
    const list = event.target.closest('[data-follow-list]');
    if (list) {
      openFollowList(me, list.dataset.followList, me.id).catch((error) => toast(error.message, 'error'));
      return;
    }
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const { action } = button.dataset;
    if (action === 'edit') {
      // Kaydedilince sayfayı yeniden çiz (yönlendirici aynı adresi baştan yükler)
      openEditProfileSheet(me, () => window.dispatchEvent(new HashChangeEvent('hashchange')))
        .catch((error) => toast(error.message, 'error'));
    } else if (action === 'copy-id') {
      navigator.clipboard?.writeText(String(me.vanity_id || me.id)).catch(() => {});
      toast('ID kopyalandı');
    } else if (action === 'share') {
      copyProfileLink(me.id);
    } else if (action === 'find-cp') {
      openCpPicker(me).catch((error) => toast(error.message, 'error'));
    } else if (action === 'close-cp') {
      localStorage.setItem(CP_HINT_KEY, '1');
      cpSlot.innerHTML = '';
    } else if (action === 'checkin') {
      button.disabled = true;
      try {
        const result = await api.claimCheckin();
        toast(`🎉 ${result.day}. gün ödülü: +${formatCoins(result.coins)} coin`, 'success');
        root.querySelector('#me-checkin-slot').innerHTML = dailyTile({ ...checkin, claimed_today: true });
        root.querySelector('#me-coins').textContent = formatCoins(result.coin_balance);
      } catch (error) {
        toast(error.message, 'error');
        button.disabled = false;
      }
    }
  });

  return () => stopCp?.();
}

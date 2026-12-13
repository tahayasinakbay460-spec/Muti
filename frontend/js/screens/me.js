// "Ben" sayfası: alt çubuktaki Profil sekmesi (2026-12-09 kullanıcı isteği). Sesli sohbet uygulamalarındaki gibi
// vitrin değil, kişinin kendi kontrol paneli. Başkasının profili ve "Anılarım" kutusuyla açılan herkese açık profil
// `profile.js` (#/profile/:id). Burada seviye / ülke / yaş YOK (kullanıcı: gereksiz); biyografi üst kartta.
// Kullanıcı kararı (2026-12-09): ayrı bir "Profilim" ekranına geçilmez; üst kartta kapak fotoğrafı arka planda,
// avatar, ad, ID, biyografi ve "Profili düzenle". Anılarım kutusu herkese açık profili açar.
// Sıra: üst kart → Takip / Takipçi / Ziyaretçi / Arkadaş → günlük ödül şeridi
// (alınmadıysa) → VIP afişi → CP satırı (varsa) → 3D ikonlu menü ızgarası → Ayarlar / panel satırları.
import { api } from '../api.js';
import { ADMIN_URL } from '../config.js';
import { esc, icon, avatarImg, formatCoins, formatCount, toast, userName } from '../ui.js';
import { onInbox } from '../inbox.js';
import { openFollowList } from './profile.js';
import { openEditProfileSheet } from './edit-profile.js';

const daysSince = (iso) => Math.max(1, Math.ceil((Date.now() - new Date(iso)) / 86400000));

function vipBanner(vip) {
  if (!vip) return '';
  if (!vip.level) {
    return `
      <a class="me-vip" href="#/vip">
        <img src="assets/icons3d/crown.webp" alt="" />
        <span><b>VIP ol</b><small>Renkli isim, giriş efekti, özel rozet ve daha fazlası</small></span>
        <em>Gör ${icon('chevron-right', 14)}</em>
      </a>`;
  }
  const next = vip.next_level_points;
  const percent = next ? Math.min(100, Math.round((vip.points / next) * 100)) : 100;
  return `
    <a class="me-vip is-member" href="#/vip">
      <img src="assets/icons3d/crown.webp" alt="" />
      <span>
        <b>VIP ${vip.level}</b>
        <small>${next ? `Sonraki seviyeye ${formatCount(next - vip.points)} puan` : 'En üst seviye'}</small>
        <i style="--progress:${percent}%"></i>
      </span>
      ${icon('chevron-right', 16)}
    </a>`;
}

function checkinStrip(checkin) {
  if (!checkin || checkin.claimed_today) return '';
  return `
    <div class="me-checkin" id="me-checkin">
      <img src="assets/icons3d/gift.webp" alt="" />
      <span><b>Bugünün ödülü hazır</b><small>${checkin.day}. gün · 🪙 ${formatCoins(checkin.rewards[checkin.day - 1] || 0)}</small></span>
      <button class="btn btn-sm btn-primary" data-action="checkin">Al</button>
    </div>`;
}

function cpRow(cp) {
  if (!cp) return '';
  if (cp.active) {
    return `
      <a class="me-cp" href="#/profile/${cp.active.partner.id}">
        <span class="me-cp-faces">${avatarImg(cp.me)}<img class="me-cp-heart" src="assets/icons3d/heart.webp" alt="" />${avatarImg(cp.active.partner)}</span>
        <span><b>${esc(cp.active.partner.display_name)} ile ${daysSince(cp.active.since)} gündür CP</b><small>CP Lv.${cp.active.level} · ${formatCount(cp.active.cp_coins)} sevgi puanı</small></span>
        ${icon('chevron-right', 16)}
      </a>`;
  }
  if (cp.incoming.length) {
    return `
      <a class="me-cp is-request" href="#/profile/${cp.me.id}">
        <span class="me-cp-ring">💍</span>
        <span><b>${cp.incoming.length} CP teklifin var</b><small>Profilinde yanıtla</small></span>
        ${icon('chevron-right', 16)}
      </a>`;
  }
  return '';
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
  if (cp) cp.me = me;

  // Menü ızgarası: 3D ikon + ad, gerekiyorsa altında küçük bilgi
  const tiles = [
    { href: '#/wallet', img: '3d-coin', label: 'Cüzdan', detail: `🪙 ${formatCoins(me.coin_balance ?? 0)}` },
    { href: '#/store', img: 'magic-trick', label: 'Mağaza' },
    { href: '#/tasks', img: 'target', label: 'Görevler' },
    { href: '#/my-rooms', img: 'mic', label: 'Yayın odam' },
    { href: '#/agency', img: 'travel', label: 'Ajans', detail: agency?.role === 'owner' ? 'Sahibi' : agency?.agency?.name || '' },
    { href: '#/leaderboard', img: 'trophy', label: 'Sıralama' },
    { href: '#/events', img: 'calender', label: 'Etkinlikler' },
    { href: `#/profile/${me.id}`, img: 'picture', label: 'Anılarım' },
    ...(dealer ? [{ href: '#/dealer', img: 'medal', label: 'Bayi paneli' }] : []),
  ];

  root.innerHTML = `
    <div class="me-page">
      <header class="me-head"><h1 class="page-title">Ben</h1></header>

      <section class="me-card ${me.cover_url ? 'has-cover' : ''}">
        ${me.cover_url ? `<img class="me-cover" src="${esc(me.cover_url)}" alt="" />` : ''}
        <div class="me-card-top">
          <span class="me-avatar ${esc(me.frame || '')}">${avatarImg(me)}</span>
          <span class="me-id">
            <b>${userName(me)}${me.is_verified ? `<span class="verified">${icon('verified', 15)}</span>` : ''}</b>
            <button class="me-copy" data-action="copy-id">ID ${esc(String(me.vanity_id || me.id))} ${icon('copy', 12)}</button>
          </span>
        </div>
        <p class="me-bio">${me.bio ? esc(me.bio) : '<span>Kendinden biraz bahset…</span>'}</p>
        <button class="me-edit" data-action="edit">${icon('edit', 15)} Profili düzenle</button>
      </section>

      <div class="me-counts">
        <button data-follow-list="following"><b>${formatCount(me.following_count)}</b><small>Takip</small></button>
        <button data-follow-list="followers"><b>${formatCount(me.followers_count)}</b><small>Takipçi</small></button>
        <a href="#/visitors"><b>${formatCount(me.visitors_count)}</b><small>Ziyaretçi</small></a>
        <a href="#/requests"><b>${formatCount(me.friends_count)}</b><small>Arkadaş</small></a>
      </div>

      <div id="me-checkin-slot">${checkinStrip(checkin)}</div>
      ${vipBanner(vip)}
      <div id="me-cp-slot">${cpRow(cp)}</div>

      <nav class="me-grid">
        ${tiles.map((t) => `
          <a class="me-tile" href="${t.href}">
            <img src="assets/icons3d/${t.img}.webp" alt="" />
            <b>${t.label}</b>${t.detail ? `<small>${esc(t.detail)}</small>` : ''}
          </a>`).join('')}
      </nav>

      <div class="me-rows">
        <a href="#/settings"><img src="assets/icons3d/setting.webp" alt="" /><span>Ayarlar</span>${icon('chevron-right', 16)}</a>
        ${me.staff_role ? `<a href="${ADMIN_URL}" target="_blank" rel="noopener"><span class="me-row-emoji">🛡️</span><span>Yönetim paneli (masaüstü)</span>${icon('chevron-right', 16)}</a>` : ''}
      </div>
    </div>`;

  // CP durumu değişince (teklif geldi / kabul edildi) satır tazelenir
  const stopCp = onInbox('couple:updated', async () => {
    const fresh = await api.getCouple().catch(() => null);
    if (fresh) fresh.me = me;
    const slot = root.querySelector('#me-cp-slot');
    if (slot) slot.innerHTML = cpRow(fresh);
  });

  root.addEventListener('click', async (event) => {
    const list = event.target.closest('[data-follow-list]');
    if (list) {
      openFollowList(me, list.dataset.followList, me.id).catch((error) => toast(error.message, 'error'));
      return;
    }
    const action = event.target.closest('[data-action]');
    if (!action) return;
    if (action.dataset.action === 'edit') {
      // Kaydedilince sayfayı yeniden çiz (yönlendirici aynı adresi baştan yükler)
      openEditProfileSheet(me, () => window.dispatchEvent(new HashChangeEvent('hashchange')))
        .catch((error) => toast(error.message, 'error'));
    } else if (action.dataset.action === 'copy-id') {
      navigator.clipboard?.writeText(String(me.vanity_id || me.id)).catch(() => {});
      toast('ID kopyalandı');
    } else if (action.dataset.action === 'checkin') {
      action.disabled = true;
      try {
        const result = await api.claimCheckin();
        toast(`🎉 ${result.day}. gün ödülü: +${formatCoins(result.coins)} coin`, 'success');
        root.querySelector('#me-checkin-slot').innerHTML = '';
        const wallet = root.querySelector('.me-tile[href="#/wallet"] small');
        if (wallet) wallet.textContent = `🪙 ${formatCoins(result.coin_balance)}`;
      } catch (error) {
        toast(error.message, 'error');
        action.disabled = false;
      }
    }
  });

  return () => stopCp?.();
}

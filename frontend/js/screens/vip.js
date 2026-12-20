// VIP 2.0 ekranı (#/vip): üyelik satın al → VIP 1; VIP'ken harcadığın her coin 1 VIP puanı, puanla seviye
// yükselir (backend services/vip_service.py). Ekran "sonra ne olacak?" sorusunu cevaplar: şu anki seviye,
// bir sonrakine kalan puan ve her seviyenin açtıkları (kilitliler kilitli görünür).
import { api } from '../api.js';
import { esc, icon, formatCoins, toast, daysLeft } from '../ui.js';

const LEVEL_COLORS = ['#9b8cff', '#4fd1ff', '#3ee8b0', '#ffcf3d', '#ff9d3d', '#ff5fae', '#ff3b5c'];

function progress(status) {
  const level = status.level || status.saved_level;
  if (!level) return '';
  if (status.next_level_points == null) return '<div class="vip-progress"><b>En üst seviyedesin 👑</b></div>';
  const current = status.levels[level - 1].points;
  const share = Math.min(100, Math.round(((status.points - current) / (status.next_level_points - current)) * 100));
  return `
    <div class="vip-progress">
      <div class="vip-progress-head"><span>VIP ${level + 1} için</span><b>${formatCoins(status.next_level_points - status.points)} puan</b></div>
      <div class="vip-progress-bar"><i style="width:${share}%"></i></div>
      <small>${formatCoins(status.points)} / ${formatCoins(status.next_level_points)} puan · VIP'ken harcadığın her coin 1 puan</small>
    </div>`;
}

function hero(status) {
  const level = status.level || status.saved_level;
  if (!status.is_member) {
    return `
      <section class="vip-hero">
        <span class="vip-crest" style="--vip:${LEVEL_COLORS[0]}">VIP</span>
        <h2>${level ? `Üyeliğin bitti · seviyen VIP ${level}` : 'VIP ol, ayrıcalıkları aç'}</h2>
        <p>${level ? '30 gün coin yüklenmeyince üyelik biter. Yenilersen kaldığın seviyeden devam edersin.' : 'Üyelikle VIP 1 başlarsın. Harcadıkça seviyen yükselir, yeni ayrıcalıklar açılır.'}</p>
        <button class="btn btn-primary btn-block" data-action="buy"><span class="coin coin-sm"></span> ${formatCoins(status.membership_price)} · ${status.membership_days} gün</button>
      </section>`;
  }
  return `
    <section class="vip-hero is-member" style="--vip:${LEVEL_COLORS[status.level - 1]}">
      <span class="vip-crest">VIP ${status.level}</span>
      <h2>VIP ${status.level} üyesisin</h2>
      <p>${status.expires_at ? `Üyelik ${daysLeft(status.expires_at)} gün sonra biter · coin yükledikçe yeniden ${status.membership_days} güne tamamlanır` : 'Süresiz üyelik'}</p>
      ${progress(status)}
      <div class="vip-actions">
        ${status.daily_reward_available && status.levels[status.level - 1].daily_coins ? `<button class="btn btn-primary" data-action="daily">🎁 Günlük ${formatCoins(status.levels[status.level - 1].daily_coins)} coin</button>` : status.daily_reward_available ? '' : '<span class="muted">Bugünkü ödülünü aldın ✓</span>'}
        ${status.expires_at ? `<button class="btn btn-soft" data-action="buy">Uzat · ${formatCoins(status.membership_price)}</button>` : ''}
      </div>
    </section>`;
}

function ladder(status) {
  const level = status.level;
  return status.levels.map((lv) => {
    const open = level >= lv.level;
    return `
      <article class="vip-level ${open ? 'is-open' : 'is-locked'}" style="--vip:${LEVEL_COLORS[lv.level - 1]}">
        <header>
          <span class="vip-level-badge">VIP ${lv.level}</span>
          <small>${lv.points ? `${formatCoins(lv.points)} puan` : 'Üyelikle başlar'}</small>
          ${open ? '<i class="vip-level-state">✓</i>' : `<i class="vip-level-state">${icon('lock', 14)}</i>`}
        </header>
        <ul>${lv.perks.map((p) => `<li>${esc(p)}</li>`).join('')}${lv.daily_coins ? `<li>Her gün ${formatCoins(lv.daily_coins)} coin</li>` : ''}</ul>
      </article>`;
  }).join('');
}

function vanityBlock(status) {
  if (!status.can_set_vanity_id) return '';
  return `
    <section class="section">
      <form class="vip-vanity" id="vanity-form">
        <b>Özel ID</b>
        <small>Profilinde gerçek ID'n yerine görünür. 4-9 rakam.</small>
        <div><input class="input" name="vanity_id" inputmode="numeric" maxlength="9" pattern="\\d{4,9}" value="${esc(status.vanity_id || '')}" placeholder="888888" />
        <button class="btn btn-primary btn-sm">Kaydet</button></div>
      </form>
    </section>`;
}

export async function renderVip(root) {
  let status = await api.getVip();

  function paint() {
    root.innerHTML = `
      <header class="topbar">
        <a class="icon-btn icon-btn-plain" href="#/profile" data-back aria-label="Geri">${icon('chevron-left', 22)}</a>
        <h1 class="page-title">VIP</h1>
        <span></span>
      </header>
      ${hero(status)}
      ${vanityBlock(status)}
      <section class="section">
        <div class="section-head"><h2>Seviyeler</h2><small>Seviye yükseldikçe açılır</small></div>
        <div class="vip-ladder">${ladder(status)}</div>
      </section>`;
  }

  root.addEventListener('click', async (event) => {
    const action = event.target.closest('[data-action]')?.dataset.action;
    if (!action) return;
    const button = event.target.closest('button');
    button.disabled = true;
    try {
      if (action === 'buy') {
        status = (await api.purchaseVip()).status;
        toast(`VIP ${status.level} üyeliğin aktif 👑`, 'success');
      } else if (action === 'daily') {
        const reward = await api.claimVipDailyReward();
        toast(`+${formatCoins(reward.coins)} coin`, 'success');
        status = await api.getVip();
      }
      paint();
    } catch (error) {
      button.disabled = false;
      toast(error.code === 'insufficient_balance' ? 'Coin bakiyen yetersiz.' : error.message, 'error');
    }
  });
  root.addEventListener('submit', async (event) => {
    if (event.target.id !== 'vanity-form') return;
    event.preventDefault();
    try {
      status = await api.setVanityId(event.target.elements.vanity_id.value.trim());
      toast(status.vanity_id ? `Özel ID'n: ${status.vanity_id}` : 'Özel ID kaldırıldı', 'success');
      paint();
    } catch (error) {
      toast(error.message, 'error');
    }
  });
  paint();
}

// Masaüstü yönetim paneli. Uygulamanın veri katmanını (api.js) kullanır: aynı giriş, aynı token.
// Panele girerken şifre ayrıca sorulur (panel oturumu, 15 dk hareketsizlikte kilitlenir).
// Menü personelin rolüne göre çizilir; asıl yetki kontrolü sunucuda (backend core/permissions.py).
import { api, newIdempotencyKey, setStaffAuthHandler } from '../api.js';
import { esc, formatCoins, formatCount } from '../ui.js';
import { APP_URL, DEFAULT_AVATAR_URL } from '../config.js';
import { REASONS } from '../screens/report.js';
import { animationsPage } from './animations.js';
import { eventsPage } from './events.js';
import { appearancePage } from './appearance.js';
import { mountGlobe } from './globe.js';
import { countryName, flagEmoji } from '../countries.js';

const appEl = document.getElementById('admin-app');

// perm: sayfayı görmek için gereken yetki (backend core/permissions.py ile aynı adlar)
const PAGES = [
  { id: 'overview', label: 'Genel Bakış', icon: '📊', perm: 'dashboard.view' },
  { id: 'finance', label: 'Finans', icon: '💰', perm: 'finance.view' },
  { id: 'transactions', label: 'Para Hareketleri', icon: '🧾', perm: 'finance.view' },
  { id: 'users', label: 'Kullanıcılar', icon: '👥', perm: 'users.view' },
  { id: 'messages', label: 'Mesajlar', icon: '💬', perm: 'messages.read' },
  { id: 'rooms', label: 'Odalar', icon: '🎙️', perm: 'rooms.manage' },
  { id: 'reports', label: 'Şikâyetler', icon: '🚩', perm: 'reports.manage' },
  { id: 'catalog', label: 'Hediye & Paketler', icon: '🎁', perm: 'catalog.manage' },
  { id: 'animations', label: 'Animasyonlar', icon: '✨', perm: 'catalog.manage' },
  { id: 'events', label: 'Etkinlikler', icon: '🏆', perm: 'events.manage' },
  { id: 'appearance', label: 'Uygulama Teması', icon: '🎨', perm: 'appearance.manage' },
  { id: 'agencies', label: 'Ajanslar', icon: '🏢', perm: 'agencies.manage' },
  { id: 'settlements', label: 'Ajans Komisyonu', icon: '💸', perm: 'agencies.settle' },
  { id: 'revenue', label: 'Gelir Oranları', icon: '📐', perm: 'finance.view' },
  { id: 'dealers', label: 'Coin Bayileri', icon: '🪙', perm: 'dealers.manage' },
  { id: 'hosts', label: 'Yayıncı Başvuruları', icon: '🎙️', perm: 'hosts.review' },
  { id: 'vip', label: 'VIP Ayarları', icon: '👑', perm: 'vip.manage' },
  { id: 'messagePricing', label: 'Mesaj Ücreti', icon: '💌', perm: 'messages.pricing' },
  { id: 'broadcast', label: 'Duyuru', icon: '📢', perm: 'broadcast.send' },
  { id: 'staff', label: 'Ekip', icon: '🛡️', perm: 'staff.manage' },
  { id: 'activity', label: 'İşlem Kaydı', icon: '📜', perm: 'staff.audit' },
];

const ROLE_LABELS = { admin: 'Yönetici', moderator: 'Moderatör', finance: 'Finans' };
// Personel işlem kaydındaki işlem adlarının Türkçesi
const STAFF_ACTION_LABELS = {
  user_banned: 'Kullanıcı banlandı', user_unbanned: 'Ban kaldırıldı', balance_adjusted: 'Bakiye düzeltildi',
  vip_granted: 'VIP verildi', report_resolved: 'Şikâyet karara bağlandı', room_closed: 'Oda kapatıldı',
  conversation_viewed: 'Özel sohbet okundu', room_chat_viewed: 'Oda sohbeti okundu', gift_updated: 'Hediye düzenlendi',
  package_updated: 'Paket düzenlendi', broadcast_sent: 'Duyuru gönderildi', agency_created: 'Ajans kuruldu',
  staff_role_changed: 'Personel rolü değişti', host_approved: 'Yayıncı onaylandı', host_rejected: 'Yayıncı reddedildi',
  host_revoked: 'Yayıncılık kaldırıldı', agency_month_settled: 'Ajans komisyonu ödendi',
  event_created: 'Etkinlik açıldı', event_updated: 'Etkinlik düzenlendi', event_deleted: 'Etkinlik silindi',
  dealer_created: 'Bayi tanımlandı', dealer_updated: 'Bayi güncellendi', dealer_stock_loaded: 'Bayiye stok yüklendi',
  live_camera_stopped: 'Kameralı yayın kapatıldı',
  animation_created: 'Animasyon yüklendi', animation_updated: 'Animasyon düzenlendi',
  animation_file_replaced: 'Animasyon dosyası değişti', animation_sound_set: 'Animasyona ses eklendi',
  animation_sound_removed: 'Animasyon sesi kaldırıldı', animation_deleted: 'Animasyon silindi',
  settings_updated: 'Ayar değiştirildi', entry_effect_updated: 'Giriş efekti animasyonu değişti',
};

// Para defterindeki işlem türlerinin Türkçe adları
const TX_LABELS = {
  purchase: 'Coin satın alma', gift_sent: 'Hediye gönderme', gift_received: 'Hediye alma', exchange: 'Elmas çevirme',
  store_purchase: 'Mağaza', vip_purchase: 'VIP üyelik', vip_daily: 'VIP günlük ödül', lucky_win: 'Şanslı hediye kazancı',
  chest_reward: 'Hazine sandığı', daily_checkin: 'Günlük giriş', task_reward: 'Görev ödülü', family_create: 'Aile kurma',
  cp_proposal: 'CP teklifi', cp_refund: 'CP iadesi', event_reward: 'Etkinlik ödülü', admin_adjustment: 'Yönetici düzeltmesi',
  reward: 'Ödül', call_charge: 'Arama ücreti', call_income: 'Arama geliri', agency_commission: 'Ajans komisyonu',
  message_charge: 'Yayıncıya mesaj', message_income: 'Mesaj geliri',
  dealer_stock: 'Bayi stoğu', dealer_sale: 'Bayi satışı', dealer_topup: 'Bayiden coin',
};
const REASON_LABELS = Object.fromEntries(REASONS.map((r) => [r.id, r.label]));
const ACTION_LABELS = { dismiss: 'Reddedildi', ban_user: 'Kullanıcı banlandı', close_room: 'Oda kapatıldı' };

// ─── Küçük yardımcılar ─────────────────────────────────────────────────────────
const avatar = (user, cls = '') => `<img class="avatar ${cls}" src="${esc(user?.avatar_url || DEFAULT_AVATAR_URL)}" alt="" loading="lazy" />`;
const dateTime = (iso) => (iso ? new Date(iso).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short' }) : '—');
const signed = (n) => `<span class="${n > 0 ? 'pos' : n < 0 ? 'neg' : ''}">${n > 0 ? '+' : ''}${formatCoins(n)}</span>`;
const userCell = (user) => (user
  ? `<div class="cell-user">${avatar(user)}<span><b>${esc(user.display_name)}</b><small>@${esc(user.username)} · ID ${user.id}</small></span></div>`
  : '<small>—</small>');

function toast(message, type = 'info') {
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.textContent = message;
  document.getElementById('toasts').appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

// İki dokunuşlu onay: geri alınamayan işlemler (ban, oda kapatma) yanlışlıkla yapılmasın
function confirmTap(button) {
  if (button.dataset.confirming) return true;
  const original = button.textContent;
  button.dataset.confirming = '1';
  button.textContent = 'Emin misin? Tekrar tıkla';
  setTimeout(() => { delete button.dataset.confirming; button.textContent = original; }, 3000);
  return false;
}

// Basit çubuk + çizgi grafik (SVG). values: [{ label, bars: [..], line }]
function chart(points, { barColors, lineColor }) {
  const width = 720;
  const height = 220;
  const pad = { left: 58, right: 10, top: 12, bottom: 26 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const max = Math.max(1, ...points.map((p) => Math.max(p.bars.reduce((a, b) => a + b, 0), p.line ?? 0)));
  const step = innerW / points.length;
  const barW = Math.max(4, step * 0.6);
  const y = (v) => pad.top + innerH - (v / max) * innerH;
  const grid = [0, 0.25, 0.5, 0.75, 1].map((f) => {
    const value = Math.round(max * f);
    return `<line x1="${pad.left}" x2="${width - pad.right}" y1="${y(value)}" y2="${y(value)}" stroke="rgba(255,255,255,0.06)" />
            <text x="${pad.left - 6}" y="${y(value) + 3}" text-anchor="end">${formatCount(value)}</text>`;
  }).join('');
  const bars = points.map((p, i) => {
    let stacked = 0;
    return p.bars.map((value, j) => {
      const top = y(stacked + value);
      const h = y(stacked) - top;
      stacked += value;
      return `<rect x="${pad.left + i * step + (step - barW) / 2}" y="${top}" width="${barW}" height="${Math.max(0, h)}" rx="3" fill="${barColors[j]}"><title>${esc(p.label)}: ${formatCoins(value)}</title></rect>`;
    }).join('');
  }).join('');
  const line = lineColor
    ? `<polyline fill="none" stroke="${lineColor}" stroke-width="2" points="${points.map((p, i) => `${pad.left + i * step + step / 2},${y(p.line)}`).join(' ')}" />`
    : '';
  const labels = points.map((p, i) => (i % Math.ceil(points.length / 10) === 0
    ? `<text x="${pad.left + i * step + step / 2}" y="${height - 8}" text-anchor="middle">${esc(p.label)}</text>` : '')).join('');
  return `<svg class="chart" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none">${grid}${bars}${line}${labels}</svg>`;
}

const roleTag = (role) => (role ? ` <span class="tag tag-purple">${esc(ROLE_LABELS[role] || role)}</span>` : '');

const dayLabel = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit' });

// ─── Sayfalar ──────────────────────────────────────────────────────────────────

async function overviewPage(main) {
  const [stats, finance] = await Promise.all([api.adminStats(), can('finance.view') ? api.adminFinance(14) : null]);
  const today = finance?.days[finance.days.length - 1];
  const kpis = [
    ['👥', 'Toplam kullanıcı', formatCount(stats.users_total), `bugün +${stats.users_today}`],
    ['🟢', 'Şu an çevrimiçi', formatCount(stats.online_now), ''],
    ['🎙️', 'Açık oda', formatCount(stats.rooms_active), ''],
    ['🪙', 'Bugün satılan coin', formatCoins(stats.coins_sold_today), 'demo: gerçek ödeme yok'],
    ['🎁', 'Bugün hediye (coin)', formatCoins(stats.gift_coins_today), ''],
    ...(today ? [['👑', 'Bugün VIP (coin)', formatCoins(today.vip_coins), '']] : []),
    ['🚩', 'Açık şikâyet', formatCount(stats.open_reports), '', stats.open_reports > 0],
    ['⛔', 'Banlı hesap', formatCount(stats.banned_users), ''],
  ];
  main.innerHTML = `
    <div class="grid grid-kpi">${kpis.map(([icon, label, value, hint, alert]) => `
      <div class="card kpi ${alert ? 'is-alert' : ''}"><span>${icon} ${label}</span><b>${value}</b>${hint ? `<small>${hint}</small>` : ''}</div>`).join('')}</div>
    ${finance ? financeOverview(finance) : ''}`;
}

function financeOverview(finance) {
  return `
    <div class="grid grid-2" style="margin-top:16px">
      <div class="card">
        <h2>Son 14 gün <small>coin</small></h2>
        ${chart(finance.days.map((d) => ({ label: dayLabel(d.day), bars: [d.coins_sold], line: d.gift_coins })), { barColors: ['#8b5cff'], lineColor: '#ffc53d' })}
        <div class="legend"><span><i style="background:#8b5cff"></i>Satılan coin</span><span><i style="background:#ffc53d"></i>Hediyeye harcanan</span></div>
      </div>
      <div class="card">
        <h2>Yeni kullanıcılar <small>14 gün</small></h2>
        ${chart(finance.days.map((d) => ({ label: dayLabel(d.day), bars: [d.new_users] })), { barColors: ['#2ee6a6'] })}
      </div>
    </div>
    <div class="grid grid-3" style="margin-top:16px">
      ${rankCard('En çok harcayanlar', finance.top_spenders, '🪙')}
      ${rankCard('En çok kazananlar', finance.top_earners, '💎')}
      <div class="card"><h2>En çok hediye alan odalar <small>bu ay</small></h2>
        <div class="rank-list">${finance.top_rooms.map((r, i) => `
          <div class="rank-row"><span class="no">${i + 1}</span><img class="avatar" src="${esc(r.cover_url)}" alt="" /><b>${esc(r.title)}</b><span class="amount">🪙 ${formatCoins(r.coins)}</span></div>`).join('') || '<p class="empty">Veri yok</p>'}</div>
      </div>
    </div>`;
}

function rankCard(title, rows, unit) {
  return `<div class="card"><h2>${title} <small>14 gün</small></h2><div class="rank-list">${rows.map((row, i) => `
    <div class="rank-row" data-open-user="${row.user.id}" style="cursor:pointer"><span class="no">${i + 1}</span>${avatar(row.user)}<b>${esc(row.user.display_name)}</b><span class="amount">${unit} ${formatCoins(row.amount)}</span></div>`).join('') || '<p class="empty">Veri yok</p>'}</div></div>`;
}

const lira = (kurus) => `₺${formatCoins(Math.round(kurus / 100))}`;

// Yüklemeler: dönen dünya + ülkeler, en çok yükleyenler, son yüklemeler
function topupsHtml(t) {
  const max = Math.max(1, ...t.countries.map((c) => c.coins));
  return `
    <div class="grid grid-kpi">
      <div class="card kpi"><span>🪙 Yüklenen coin</span><b>${formatCoins(t.coins)}</b></div>
      <div class="card kpi"><span>🏷️ Yaklaşık değeri</span><b>${lira(t.estimated_kurus)}</b><small class="is-muted">liste fiyatıyla; tahsilat değil</small></div>
      <div class="card kpi"><span>🏦 Bayilerin ödediği</span><b>${lira(t.dealer_paid_kurus)}</b><small class="is-muted">stok kayıtlarından</small></div>
      <div class="card kpi"><span>👤 Yükleyen kişi</span><b>${formatCoins(t.users)}</b></div>
      <div class="card kpi"><span>🧾 Yükleme sayısı</span><b>${formatCoins(t.purchases)}</b></div>
    </div>
    <div class="card globe-card">
      <div class="globe"><canvas id="globe" aria-label="Ülkelere göre yüklemeler"></canvas><span id="globe-tip" hidden></span></div>
      <div><h2>Kim nereden yüklüyor <small>ülke, kişinin profilinden</small></h2>
        <div class="country-list">${t.countries.map((c) => `
          <button ${c.country ? `data-country="${esc(c.country)}"` : 'disabled'}><span>${c.country ? `${flagEmoji(c.country)} ${esc(countryName(c.country))}` : '🌐 Ülkesi belli değil'}</span>
            <i><u style="width:${(c.coins / max) * 100}%"></u></i><b>${formatCoins(c.coins)}</b><small>${c.users} kişi</small></button>`).join('') || '<p class="empty">Bu dönemde yükleme yok</p>'}</div>
      </div>
    </div>
    <div class="grid grid-even">
      <div class="card table-wrap"><h2>En çok yükleyenler</h2><div class="scroll-box"><table>
        <thead><tr><th>Kişi</th><th>Ülke</th><th class="num">Coin</th><th class="num">Kez</th><th>Son</th></tr></thead>
        <tbody>${t.top_users.map((r) => `<tr class="is-clickable" data-open-user="${r.user.id}"><td>${userCell(r.user)}</td><td>${flagEmoji(r.user.country)}</td>
          <td class="num"><b>${formatCoins(r.coins)}</b></td><td class="num">${r.purchases}</td><td><small>${dateTime(r.last_at)}</small></td></tr>`).join('') || '<tr><td colspan="5" class="empty">Kayıt yok</td></tr>'}</tbody></table></div></div>
      <div class="card table-wrap"><h2>Son yüklemeler</h2><div class="scroll-box"><table>
        <thead><tr><th>Kişi</th><th>Yol</th><th class="num">Coin</th><th>Zaman</th></tr></thead>
        <tbody>${t.recent.map((r) => `<tr class="is-clickable" data-open-user="${r.user.id}"><td>${userCell(r.user)}</td><td><span class="tag">${r.source === 'purchase' ? 'Uygulama' : 'Bayi'}</span></td>
          <td class="num pos">+${formatCoins(r.coins)}</td><td><small>${dateTime(r.created_at)}</small></td></tr>`).join('') || '<tr><td colspan="4" class="empty">Kayıt yok</td></tr>'}</tbody></table></div></div>
    </div>`;
}

async function financePage(main) {
  let days = 30;
  let globe = null;
  let left = false;   // sayfadan çıkıldı
  async function render() {
    const [finance, topups] = await Promise.all([api.adminFinance(days), api.adminTopups(days)]);
    const sum = (field) => finance.days.reduce((total, d) => total + d[field], 0);
    const totals = Object.entries(finance.totals).sort((a, b) => b[1] - a[1]);
    main.innerHTML = `
      <div class="toolbar">
        <select class="input" id="days">${[7, 14, 30, 90].map((d) => `<option value="${d}" ${d === days ? 'selected' : ''}>Son ${d} gün</option>`).join('')}</select>
        <span class="tag tag-gold">Demo: uygulama içi coin satışında gerçek ödeme alınmıyor</span>
      </div>
      ${topupsHtml(topups)}
      <h2 class="section-title">Coin akışı</h2>
      <div class="grid grid-kpi">
        <div class="card kpi"><span>🪙 Satılan coin</span><b>${formatCoins(sum('coins_sold'))}</b></div>
        <div class="card kpi"><span>🎁 Hediyeye harcanan</span><b>${formatCoins(sum('gift_coins'))}</b></div>
        <div class="card kpi"><span>👑 VIP</span><b>${formatCoins(sum('vip_coins'))}</b></div>
        <div class="card kpi"><span>🛍️ Mağaza</span><b>${formatCoins(sum('store_coins'))}</b></div>
        <div class="card kpi"><span>👥 Yeni kullanıcı</span><b>${formatCount(sum('new_users'))}</b></div>
      </div>
      <div class="grid grid-2" style="margin-top:16px">
        <div class="card"><h2>Coin harcama dağılımı <small>günlük</small></h2>
          ${chart(finance.days.map((d) => ({ label: dayLabel(d.day), bars: [d.gift_coins, d.vip_coins, d.store_coins], line: d.coins_sold })), { barColors: ['#ffc53d', '#b14bff', '#3d8bff'], lineColor: '#2ee6a6' })}
          <div class="legend"><span><i style="background:#ffc53d"></i>Hediye</span><span><i style="background:#b14bff"></i>VIP</span><span><i style="background:#3d8bff"></i>Mağaza</span><span><i style="background:#2ee6a6"></i>Satılan coin</span></div>
        </div>
        <div class="card"><h2>İşlem türüne göre toplam</h2>
          <table><tbody>${totals.map(([kind, amount]) => `<tr><td>${esc(TX_LABELS[kind] || kind)}</td><td class="num">${formatCoins(amount)}</td></tr>`).join('')}</tbody></table>
        </div>
      </div>`;
    main.querySelector('#days').addEventListener('change', (event) => { days = Number(event.target.value); render(); });
    globe?.stop();
    globe = await mountGlobe(main.querySelector('#globe'), main.querySelector('#globe-tip'), topups.countries,
      (row) => `${countryName(row.country)}: ${formatCoins(row.coins)} coin · ${row.users} kişi`);
    if (left) globe.stop();
    main.querySelectorAll('[data-country]').forEach((el) => el.addEventListener('click', () => globe.focus(el.dataset.country)));
  }
  await render();
  return () => { left = true; globe?.stop(); };
}

async function transactionsPage(main, { userId = '' } = {}) {
  let filters = { type: '', userId };
  let rows = [];
  main.innerHTML = `
    <div class="toolbar">
      <select class="input" id="tx-type"><option value="">Bütün türler</option>${Object.entries(TX_LABELS).map(([id, label]) => `<option value="${id}">${label}</option>`).join('')}</select>
      <input class="input" id="tx-user" type="number" placeholder="Kullanıcı ID" value="${esc(userId)}" />
      <button class="btn" id="tx-apply">Süz</button>
    </div>
    <div class="card table-wrap"><table>
      <thead><tr><th>#</th><th>Kullanıcı</th><th>Tür</th><th>Açıklama</th><th class="num">Tutar</th><th class="num">Sonraki bakiye</th><th>Zaman</th></tr></thead>
      <tbody id="tx-body"></tbody></table>
      <div class="more"><button class="btn btn-sm" id="tx-more">Daha eski</button></div>
    </div>`;
  const body = main.querySelector('#tx-body');
  const draw = () => {
    body.innerHTML = rows.map((t) => `
      <tr><td><small>${t.id}</small></td><td>${userCell(t.user)}</td><td><span class="tag">${esc(TX_LABELS[t.type] || t.type)}</span></td>
      <td>${esc(t.label)}</td><td class="num">${signed(t.amount)} ${t.currency === 'coin' ? '🪙' : '💎'}</td>
      <td class="num">${formatCoins(t.balance_after)}</td><td><small>${dateTime(t.created_at)}</small></td></tr>`).join('')
      || '<tr><td colspan="7" class="empty">Kayıt yok</td></tr>';
  };
  async function load(append = false) {
    const page = await api.adminTransactions({ ...filters, beforeId: append ? rows[rows.length - 1]?.id : '' });
    rows = append ? rows.concat(page) : page;
    main.querySelector('#tx-more').hidden = page.length < 50;
    draw();
  }
  main.querySelector('#tx-apply').addEventListener('click', () => {
    filters = { type: main.querySelector('#tx-type').value, userId: main.querySelector('#tx-user').value };
    load();
  });
  main.querySelector('#tx-more').addEventListener('click', () => load(true));
  await load();
}

async function usersPage(main) {
  let query = '';
  let sort = 'newest';
  main.innerHTML = `
    <div class="toolbar">
      <input class="input input-wide" id="user-search" type="search" placeholder="Ad, @kullanıcı adı, e-posta ya da ID" />
      <select class="input" id="user-sort">
        <option value="newest">En yeni üyeler</option><option value="richest">En çok coin</option><option value="reported">En çok şikâyet</option>
      </select>
    </div>
    <div class="card table-wrap"><table>
      <thead><tr><th>Kullanıcı</th><th>Durum</th><th class="num">Coin</th><th class="num">Elmas</th><th>Seviye</th><th>VIP</th><th class="num">Şikâyet</th></tr></thead>
      <tbody id="user-body"></tbody></table></div>`;
  let requestId = 0;
  async function load() {
    const id = ++requestId;
    const users = await api.adminUsers(query, sort);
    if (id !== requestId) return;
    main.querySelector('#user-body').innerHTML = users.map((u) => `
      <tr class="is-clickable" data-open-user="${u.user.id}">
        <td>${userCell(u.user)}</td>
        <td>${u.is_active ? '<span class="tag tag-green">Aktif</span>' : '<span class="tag tag-red">Banlı</span>'}${roleTag(u.staff_role)}</td>
        <td class="num">${formatCoins(u.coin_balance)}</td><td class="num">${formatCoins(u.diamond_balance)}</td>
        <td>Lv.${u.user.level}</td><td>${u.user.vip_level ? `<span class="tag tag-gold">VIP ${u.user.vip_level}</span>` : '—'}</td>
        <td class="num">${u.reports_against ? `<span class="tag tag-red">${u.reports_against}</span>` : '0'}</td>
      </tr>`).join('') || '<tr><td colspan="8" class="empty">Kimse bulunamadı</td></tr>';
  }
  let debounce;
  main.querySelector('#user-search').addEventListener('input', (event) => {
    query = event.target.value.trim();
    clearTimeout(debounce);
    debounce = setTimeout(load, 250);
  });
  main.querySelector('#user-sort').addEventListener('change', (event) => { sort = event.target.value; load(); });
  await load();
}

// Kullanıcı detayı: sağdan açılan panel (bakiye, işlemler, sohbetler, ban, bakiye düzeltme, VIP verme)
async function openUserDrawer(userId) {
  closeDrawer();
  const backdrop = document.createElement('div');
  backdrop.className = 'drawer-backdrop';
  const drawer = document.createElement('aside');
  drawer.className = 'drawer';
  drawer.innerHTML = '<p class="empty">Yükleniyor...</p>';
  document.body.append(backdrop, drawer);
  backdrop.addEventListener('click', closeDrawer);

  async function render() {
    // Mesaj okuma sunucuda kapalı olabilir (ADMIN_CAN_READ_MESSAGES=false): o zaman sohbet bölümü
    // gösterilmez, panelin geri kalanı yine açılır.
    const [d, conversations] = await Promise.all([
      api.adminUser(userId), can('messages.read') ? api.adminConversations(userId).catch(() => null) : null,
    ]);
    const canBan = can('users.ban') && !d.staff_role;
    drawer.innerHTML = `
      <div class="drawer-head">
        ${avatar(d.user, 'avatar-lg')}
        <span><h2>${esc(d.user.display_name)}</h2><small>@${esc(d.user.username)} · ID ${d.user.id}${d.email ? ` · ${esc(d.email)}` : ''}</small>
        <span>${d.is_active ? '<span class="tag tag-green">Aktif</span>' : '<span class="tag tag-red">Banlı</span>'}${roleTag(d.staff_role)} ${d.user.vip_level ? `<span class="tag tag-gold">VIP ${d.user.vip_level}</span>` : ''} <span class="tag">Lv.${d.user.level}</span></span></span>
        <button class="btn btn-sm" data-close-drawer>✕</button>
      </div>
      <div class="balances">
        <div><small>Coin</small><b>🪙 ${formatCoins(d.coin_balance)}</b></div>
        <div><small>Elmas</small><b>💎 ${formatCoins(d.diamond_balance)}</b></div>
        <div><small>Şikâyet</small><b>🚩 ${d.reports_against}</b></div>
      </div>
      <div class="card"><h2>İşlemler</h2>
        <div class="form-row">
          ${canBan ? `<button class="btn ${d.is_active ? 'btn-danger' : 'btn-primary'}" data-user-act="${d.is_active ? 'ban' : 'unban'}">${d.is_active ? 'Banla' : 'Banı kaldır'}</button>` : ''}
          <a class="btn" href="${APP_URL}/#/profile/${d.user.id}" target="_blank" rel="noopener">Uygulamada aç</a>
          ${can('finance.view') ? `<button class="btn" data-goto-tx="${d.user.id}">Bütün para hareketleri</button>` : ''}
        </div>
        ${canBan && d.is_active ? '<input class="input" id="ban-reason" placeholder="Ban gerekçesi (zorunlu)" style="margin-top:8px;width:100%" />' : ''}
      </div>
      ${can('users.balance') ? `<form class="card" id="adjust-form"><h2>Bakiye düzeltme <small>deftere yazılır</small></h2>
        <div class="form-row">
          <select class="input" name="currency" style="flex:none"><option value="coin">Coin</option><option value="diamond">Elmas</option></select>
          <input class="input" name="amount" type="number" placeholder="+500 ekle / -500 düş" required />
        </div>
        <div class="form-row" style="margin-top:8px"><input class="input" name="reason" minlength="3" maxlength="200" placeholder="Gerekçe" required /><button class="btn btn-primary">Uygula</button></div>
      </form>` : ''}
      ${can('users.vip') ? `<form class="card" id="vip-form"><h2>VIP ver <small>ücretsiz, eşyalarıyla</small></h2>
        <div class="form-row">
          <select class="input" name="level">${[1, 2, 3, 4, 5, 6, 7].map((n) => `<option value="${n}">VIP ${n}</option>`).join('')}</select>
          <input class="input" name="days" type="number" min="1" max="365" value="30" />
          <button class="btn btn-primary">Ver</button>
        </div>
      </form>` : ''}
      ${conversations ? `<div class="card"><h2>Özel sohbetleri <small>${conversations.length}</small></h2>
        ${conversations.map((c) => {
          const other = c.users.find((u) => u.id !== d.user.id) || c.users[0];
          return `<button class="conv" data-open-conv="${c.id}">${avatar(other)}<span><b>${esc(other?.display_name || '—')}</b><small>${esc(c.last_message_text || '')}</small></span><small style="margin-left:auto">${c.message_count} mesaj</small></button>`;
        }).join('') || '<p class="empty">Sohbet yok</p>'}
      </div>` : ''}
      <div class="card"><h2>Son hareketler</h2><table><tbody>${d.recent_transactions.map((t) => `
        <tr><td>${esc(t.label)}<br /><small>${dateTime(t.created_at)}</small></td><td class="num">${signed(t.amount)} ${t.currency === 'coin' ? '🪙' : '💎'}</td></tr>`).join('') || '<tr><td class="empty">Hareket yok</td></tr>'}</tbody></table></div>`;
  }

  drawer.addEventListener('click', async (event) => {
    if (event.target.closest('[data-close-drawer]')) return closeDrawer();
    const conv = event.target.closest('[data-open-conv]');
    if (conv) { closeDrawer(); return navigate('messages', { conversationId: Number(conv.dataset.openConv) }); }
    const tx = event.target.closest('[data-goto-tx]');
    if (tx) { closeDrawer(); return navigate('transactions', { userId: tx.dataset.gotoTx }); }
    const button = event.target.closest('[data-user-act]');
    if (!button) return;
    try {
      if (button.dataset.userAct === 'ban') {
        const reason = drawer.querySelector('#ban-reason').value.trim();
        if (reason.length < 3) return toast('Ban gerekçesi yaz (en az 3 harf).', 'error');
        if (!confirmTap(button)) return;
        await api.adminBan(userId, reason);
        toast('Kullanıcı banlandı; oturumları kapatıldı', 'success');
      } else {
        await api.adminUnban(userId);
        toast('Ban kaldırıldı', 'success');
      }
      await render();
    } catch (error) {
      toast(error.message, 'error');
    }
  });
  drawer.addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.target;
    try {
      if (form.id === 'adjust-form') {
        const result = await api.adminAdjustBalance(userId, {
          currency: form.elements.currency.value, amount: Number(form.elements.amount.value), reason: form.elements.reason.value,
        });
        toast(`Yeni bakiye: ${formatCoins(result.balance)}`, 'success');
      } else {
        await api.adminGrantVip(userId, Number(form.elements.level.value), Number(form.elements.days.value));
        toast('VIP verildi', 'success');
      }
      await render();
    } catch (error) {
      toast(error.code === 'insufficient_balance' ? 'Bakiye bu kadar düşmeye yetmiyor.' : error.message, 'error');
    }
  });
  try {
    await render();
  } catch (error) {
    // "Yükleniyor..." yazısında takılı kalmasın; hatayı göster
    drawer.innerHTML = `<button class="btn btn-sm" data-close-drawer>✕</button><p class="empty">${esc(error.message)}</p>`;
  }
}

function closeDrawer() {
  document.querySelectorAll('.drawer, .drawer-backdrop').forEach((el) => el.remove());
}

function threadHtml(messages, rightUserId) {
  return messages.map((m) => `
    <div class="msg ${m.sender?.id === rightUserId ? 'is-right' : ''} ${m.deleted_at ? 'is-deleted' : ''}">
      ${avatar(m.sender)}
      <div><b>${esc(m.sender?.display_name || '—')}</b><small>${dateTime(m.created_at)}${m.deleted_at ? ' · silindi' : ''}</small><p>${esc(m.text)}</p></div>
    </div>`).join('') || '<p class="empty">Mesaj yok</p>';
}

async function messagesPage(main, { conversationId = null } = {}) {
  main.innerHTML = `
    <div class="privacy-note">⚠️ Demo ayarı: yöneticiler bütün özel mesajları görebiliyor. Her açılış denetim kaydına yazılır.
    Canlıya çıkmadan önce yalnızca şikâyet edilen sohbetlere erişim ve gizlilik metninde bilgilendirme gerekir (KVKK).</div>
    <div class="inbox">
      <div class="card">
        <div class="toolbar" style="padding:12px;margin:0"><input class="input input-wide" id="conv-user" type="number" placeholder="Kullanıcı ID ile süz" /></div>
        <div class="inbox-list" id="conv-list"></div>
      </div>
      <div class="card"><div class="thread-head" id="thread-head">Bir sohbet seç</div><div class="thread" id="thread"></div></div>
    </div>`;
  const listEl = main.querySelector('#conv-list');
  let conversations = [];
  async function loadList(userId = '') {
    conversations = await api.adminConversations(userId);
    listEl.innerHTML = conversations.map((c) => `
      <button class="conv" data-conv="${c.id}">
        <span class="avatars">${c.users.map((u) => avatar(u)).join('')}</span>
        <span><b>${c.users.map((u) => esc(u.display_name)).join(' & ')}</b><small>${esc(c.last_message_text || '')}</small></span>
        <small style="margin-left:auto">${c.message_count}</small>
      </button>`).join('') || '<p class="empty">Sohbet yok</p>';
  }
  async function open(id) {
    listEl.querySelectorAll('[data-conv]').forEach((b) => b.classList.toggle('is-active', Number(b.dataset.conv) === id));
    const conv = conversations.find((c) => c.id === id);
    const messages = await api.adminConversationMessages(id);
    main.querySelector('#thread-head').innerHTML = conv ? `${conv.users.map((u) => `${avatar(u)} ${esc(u.display_name)}`).join(' ↔ ')}` : `Sohbet #${id}`;
    const thread = main.querySelector('#thread');
    thread.innerHTML = threadHtml(messages, conv?.users[1]?.id);
    thread.scrollTop = thread.scrollHeight;
  }
  listEl.addEventListener('click', (event) => {
    const button = event.target.closest('[data-conv]');
    if (button) open(Number(button.dataset.conv));
  });
  let debounce;
  main.querySelector('#conv-user').addEventListener('input', (event) => {
    clearTimeout(debounce);
    debounce = setTimeout(() => loadList(event.target.value.trim()), 300);
  });
  await loadList();
  if (conversationId) await open(conversationId);
}

async function roomsPage(main) {
  async function render() {
    const rooms = await api.adminRooms();
    main.innerHTML = `
      <div class="card table-wrap"><table>
        <thead><tr><th>Oda</th><th>Sahibi</th><th class="num">İçeride</th><th>Durum</th><th>Açılış</th><th></th></tr></thead>
        <tbody>${rooms.map((r) => `
          <tr><td><b>${esc(r.title)}</b><br /><small>ID ${r.id}</small></td><td>${userCell(r.host)}</td><td class="num">${r.listener_count}</td>
          <td>${r.has_camera ? '<span class="tag tag-red">🎥 KAMERA</span>' : r.is_live ? '<span class="tag tag-red">CANLI</span>' : '<span class="tag">Açık</span>'}</td><td><small>${dateTime(r.created_at)}</small></td>
          <td class="num">${can('messages.read') ? `<button class="btn btn-sm" data-room-log="${r.id}" data-title="${esc(r.title)}">Sohbet geçmişi</button>` : ''}
            <a class="btn btn-sm" href="${APP_URL}/#/room/${r.id}" target="_blank" rel="noopener">Odaya git</a>
            ${r.has_camera ? `<button class="btn btn-sm btn-danger" data-stop-camera="${r.id}">Yayını kapat</button>` : ''}
            <button class="btn btn-sm btn-danger" data-close-room="${r.id}">Kapat</button></td></tr>`).join('') || '<tr><td colspan="6" class="empty">Açık oda yok</td></tr>'}</tbody>
      </table></div>
      <div class="card" id="room-log" style="margin-top:16px" hidden></div>`;
  }
  main.onclick = async (event) => {
    const log = event.target.closest('[data-room-log]');
    if (log) {
      const messages = await api.adminRoomMessages(Number(log.dataset.roomLog));
      const box = main.querySelector('#room-log');
      box.hidden = false;
      box.innerHTML = `<h2>${esc(log.dataset.title)} · sohbet geçmişi <small>${messages.length} mesaj · üstü çizili: odadan silinmiş</small></h2><div class="thread" style="max-height:460px">${threadHtml(messages)}</div>`;
      box.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    const stop = event.target.closest('[data-stop-camera]');
    if (stop) {
      if (!confirmTap(stop)) return;
      try {
        await api.adminStopCamera(Number(stop.dataset.stopCamera));
        toast('Kameralı yayın kapatıldı; oda açık kaldı, yayıncıya bildirim gitti', 'success');
        await render();
      } catch (error) {
        toast(error.message, 'error');
      }
      return;
    }
    const button = event.target.closest('[data-close-room]');
    if (!button || !confirmTap(button)) return;
    try {
      await api.adminCloseRoom(Number(button.dataset.closeRoom));
      toast('Oda kapatıldı; içerideki herkes çıkarıldı', 'success');
      await render();
    } catch (error) {
      toast(error.message, 'error');
    }
  };
  await render();
}

async function reportsPage(main) {
  let status = 'open';
  async function render() {
    const reports = await api.adminReports(status);
    main.innerHTML = `
      <div class="toolbar">
        <button class="btn ${status === 'open' ? 'btn-primary' : ''}" data-status="open">Açık</button>
        <button class="btn ${status === 'closed' ? 'btn-primary' : ''}" data-status="closed">Karara bağlanan</button>
      </div>
      <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(340px,1fr))">${reports.map((r) => `
        <div class="card report">
          <header><span class="tag tag-red">${esc(REASON_LABELS[r.reason] || r.reason)}</span>
            <b>${r.target_type === 'user' ? '👤' : '🎙️'} ${esc(r.target_label)}</b><small style="margin-left:auto;color:var(--muted)">#${r.id}</small></header>
          ${r.details ? `<p>${esc(r.details)}</p>` : ''}
          <small style="color:var(--muted)">Şikâyet eden: ${esc(r.reporter?.display_name || '—')} · ${dateTime(r.created_at)}</small>
          ${r.status === 'open' ? `
            <input class="input" data-note="${r.id}" placeholder="Karar notu (ban için zorunlu)" />
            <div class="actions">
              <button class="btn btn-sm" data-resolve="dismiss" data-id="${r.id}">Reddet</button>
              ${r.target_type === 'user'
                ? `<button class="btn btn-sm" data-open-user="${r.target_id}">Kullanıcıyı incele</button><button class="btn btn-sm btn-danger" data-resolve="ban_user" data-id="${r.id}">Banla</button>`
                : `<button class="btn btn-sm btn-danger" data-resolve="close_room" data-id="${r.id}">Odayı kapat</button>`}
            </div>` : `<span class="tag tag-green">${ACTION_LABELS[r.action] || r.status}${r.resolution_note ? ` · ${esc(r.resolution_note)}` : ''}</span>`}
        </div>`).join('') || '<div class="card empty">Burada şikâyet yok 🎉</div>'}</div>`;
  }
  main.onclick = async (event) => {
    const filter = event.target.closest('[data-status]');
    if (filter) { status = filter.dataset.status; return render(); }
    const button = event.target.closest('[data-resolve]');
    if (!button) return;
    const note = main.querySelector(`[data-note="${button.dataset.id}"]`)?.value.trim() || '';
    if (button.dataset.resolve === 'ban_user' && note.length < 3) return toast('Ban için karar notu yaz.', 'error');
    if (button.dataset.resolve !== 'dismiss' && !confirmTap(button)) return;
    try {
      await api.adminResolveReport(Number(button.dataset.id), button.dataset.resolve, note);
      toast('Şikâyet karara bağlandı', 'success');
      await render();
      refreshBadges();
    } catch (error) {
      toast(error.message, 'error');
    }
  };
  await render();
}

async function catalogPage(main) {
  async function render() {
    const [gifts, packages] = await Promise.all([api.adminGifts(), api.adminPackages()]);
    main.innerHTML = `
      <div class="grid grid-2">
        <div class="card table-wrap"><h2>Hediyeler <small>fiyat coin</small></h2><table>
          <thead><tr><th>Hediye</th><th class="num">Fiyat</th><th>Şanslı</th><th>Satışta</th><th></th></tr></thead>
          <tbody>${gifts.map((g) => `
            <tr data-gift="${g.id}"><td>${g.emoji} <b>${esc(g.name)}</b></td>
            <td class="num"><input class="input input-inline" type="number" min="1" value="${g.price}" data-field="price" /></td>
            <td><input type="checkbox" data-field="is_lucky" ${g.is_lucky ? 'checked' : ''} /></td>
            <td><input type="checkbox" data-field="is_active" ${g.is_active ? 'checked' : ''} /></td>
            <td><button class="btn btn-sm" data-save-gift>Kaydet</button></td></tr>`).join('')}</tbody></table></div>
        <div class="card table-wrap"><h2>Coin paketleri</h2><table>
          <thead><tr><th>Paket</th><th class="num">Coin</th><th class="num">Bonus</th><th>Fiyat</th><th>Satışta</th><th></th></tr></thead>
          <tbody>${packages.map((p) => `
            <tr data-package="${p.id}"><td><b>${esc(p.title || `Paket ${p.id}`)}</b>${p.is_popular ? ' <span class="tag tag-purple">Popüler</span>' : ''}</td>
            <td class="num"><input class="input input-inline" type="number" min="1" value="${p.coins}" data-field="coins" /></td>
            <td class="num"><input class="input input-inline" type="number" min="0" value="${p.bonus}" data-field="bonus" /></td>
            <td><input class="input input-inline" value="${esc(p.price_label)}" data-field="price_label" /></td>
            <td><input type="checkbox" data-field="is_active" ${p.is_active ? 'checked' : ''} /></td>
            <td><button class="btn btn-sm" data-save-package>Kaydet</button></td></tr>`).join('')}</tbody></table>
          <p style="margin-top:10px;color:var(--muted);font-size:12px">Fiyat etiketi yalnızca gösterim; gerçek ücreti mağaza (App Store / Google Play) belirler.</p></div>
      </div>`;
  }
  // Satırdaki alanları { alan: değer } olarak toplar
  const collect = (row) => Object.fromEntries([...row.querySelectorAll('[data-field]')].map((input) => [
    input.dataset.field, input.type === 'checkbox' ? input.checked : input.type === 'number' ? Number(input.value) : input.value,
  ]));
  main.onclick = async (event) => {
    const giftBtn = event.target.closest('[data-save-gift]');
    const packageBtn = event.target.closest('[data-save-package]');
    if (!giftBtn && !packageBtn) return;
    const row = event.target.closest('tr');
    try {
      if (giftBtn) await api.adminUpdateGift(Number(row.dataset.gift), collect(row));
      else await api.adminUpdatePackage(Number(row.dataset.package), collect(row));
      toast('Kaydedildi; kullanıcılar yeni değeri hemen görür', 'success');
    } catch (error) {
      toast(error.message, 'error');
    }
  };
  await render();
}

async function agenciesPage(main) {
  async function render() {
    const agencies = await api.adminAgencies();
    main.innerHTML = `
      <div class="grid grid-2">
        <div class="card table-wrap"><h2>Ajanslar</h2><table>
          <thead><tr><th>Ajans</th><th>Sahibi</th><th class="num">Yayıncı</th><th class="num">Komisyon</th></tr></thead>
          <tbody>${agencies.map((a) => `<tr><td><b>🏢 ${esc(a.name)}</b></td><td>${userCell(a.owner)}</td><td class="num">${a.member_count}</td><td class="num">%${a.commission_percent}</td></tr>`).join('') || '<tr><td colspan="4" class="empty">Ajans yok</td></tr>'}</tbody>
        </table></div>
        <form class="card" id="agency-form"><h2>Yeni ajans</h2>
          <div class="grid" style="gap:10px">
            <input class="input" name="name" minlength="2" maxlength="40" placeholder="Ajans adı" required />
            <input class="input" name="owner_id" type="number" placeholder="Sahibinin kullanıcı ID'si" required />
            <input class="input" name="commission" type="number" min="0" max="50" value="10" placeholder="Komisyon %" />
            <button class="btn btn-primary">Ajans kur</button>
          </div>
        </form>
      </div>`;
    main.querySelector('#agency-form').addEventListener('submit', async (event) => {
      event.preventDefault();
      const form = event.target;
      try {
        await api.adminCreateAgency({ name: form.elements.name.value, owner_id: Number(form.elements.owner_id.value), commission_percent: Number(form.elements.commission.value) });
        toast('Ajans kuruldu', 'success');
        await render();
      } catch (error) {
        toast(error.message, 'error');
      }
    });
  }
  await render();
}

// Yayıncı başvuruları: onay / ret (ret sebebi kişiye bildirim olarak gider) ve yayıncılığı geri alma
async function hostsPage(main) {
  let status = 'pending';
  async function render() {
    const rows = await api.adminHostApplications(status);
    main.innerHTML = `
      <div class="card table-wrap">
        <div class="form-row" style="justify-content:space-between;margin-bottom:12px">
          <h2 style="margin:0">Yayıncı başvuruları</h2>
          <select class="input" id="host-status" style="max-width:200px">
            ${[['pending', 'Bekleyenler'], ['approved', 'Onaylananlar'], ['rejected', 'Reddedilenler']]
              .map(([id, label]) => `<option value="${id}" ${id === status ? 'selected' : ''}>${label}</option>`).join('')}
          </select>
        </div>
        <p style="color:var(--muted);margin-bottom:12px">Yaş kişinin beyanından hesaplanır (kimlik doğrulaması henüz yok). 18 altı başvuru sistemce kabul edilmez.</p>
        <table>
          <thead><tr><th>Kişi</th><th class="num">Yaş</th><th>Tanıtım</th><th>Tarih</th><th></th></tr></thead>
          <tbody>${rows.map((a) => `
            <tr>
              <td>${userCell(a.user)}</td>
              <td class="num">${a.age}</td>
              <td style="max-width:360px">${esc(a.intro)}${a.agency_name ? `<br><small>🏢 Ajans: ${esc(a.agency_name)}</small>` : ''}${a.review_note ? `<br><small>Not: ${esc(a.review_note)}</small>` : ''}</td>
              <td><small>${dateTime(a.created_at)}</small></td>
              <td>${a.status === 'pending' ? `
                <div class="form-row">
                  <button class="btn btn-primary btn-sm" data-approve="${a.id}">Onayla</button>
                  <button class="btn btn-sm" data-reject="${a.id}">Reddet</button>
                </div>` : a.status === 'approved' ? `<button class="btn btn-sm" data-revoke="${a.user.id}">Yayıncılığı kaldır</button>` : ''}</td>
            </tr>`).join('') || '<tr><td colspan="5" class="empty">Başvuru yok</td></tr>'}</tbody>
        </table>
      </div>`;
    main.querySelector('#host-status').addEventListener('change', (event) => { status = event.target.value; render(); });
  }
  main.addEventListener('click', async (event) => {
    const approve = event.target.closest('[data-approve]');
    const reject = event.target.closest('[data-reject]');
    const revoke = event.target.closest('[data-revoke]');
    try {
      if (approve) {
        await api.adminReviewHost(Number(approve.dataset.approve), true);
        toast('Yayıncı onaylandı', 'success');
      } else if (reject) {
        // Tarayıcı penceresi (prompt) yerine satıra not kutusu açmak daha iyi olurdu; panel masaüstü, kısa tutuldu
        const note = window.prompt('Ret sebebi (kişiye gönderilir, boş bırakılabilir):') ?? null;
        if (note === null) return;
        await api.adminReviewHost(Number(reject.dataset.reject), false, note);
        toast('Başvuru reddedildi', 'success');
      } else if (revoke) {
        if (!confirmTap(revoke)) return;
        await api.adminRevokeHost(Number(revoke.dataset.revoke), 'Panelden kaldırıldı');
        toast('Yayıncılık kaldırıldı; ajansından da çıkarıldı', 'success');
      } else {
        return;
      }
      await render();
    } catch (error) {
      toast(error.message, 'error');
    }
  });
  await render();
}

// Ajans ay sonu komisyonu: bitmiş bir ayı seç, her ajansın komisyonunu gör ve öde (her ay bir kez)
async function settlementsPage(main) {
  let month = '';
  async function render() {
    const rows = await api.adminAgencySettlements(month);
    month = rows[0]?.month || month;
    main.innerHTML = `
      <div class="card table-wrap">
        <div class="form-row" style="justify-content:space-between;margin-bottom:12px">
          <h2 style="margin:0">Ajans komisyonu</h2>
          <input class="input" type="month" id="settle-month" value="${esc(month)}" style="max-width:200px" />
        </div>
        <p style="color:var(--muted);margin-bottom:12px">Komisyon bizim payımızdan ödenir: yayıncının kazancı düşmez, ajans sahibine elmas eklenir. Yalnızca bitmiş aylar ödenebilir; her ajans her ay bir kez.</p>
        <table>
          <thead><tr><th>Ajans</th><th class="num">Yayıncı</th><th class="num">Yayıncı kazancı</th><th class="num">Oran</th><th class="num">Komisyon</th><th></th></tr></thead>
          <tbody>${rows.map((r) => `
            <tr>
              <td><b>🏢 ${esc(r.agency_name)}</b></td>
              <td class="num">${r.member_count}</td>
              <td class="num">💎 ${formatCoins(r.host_diamonds)}</td>
              <td class="num">%${r.commission_percent}</td>
              <td class="num"><b>💎 ${formatCoins(r.commission_diamonds)}</b></td>
              <td>${r.settled ? `<span class="tag">Ödendi · ${dateTime(r.created_at)}</span>` : `<button class="btn btn-primary btn-sm" data-settle="${r.agency_id}">Öde</button>`}</td>
            </tr>`).join('') || '<tr><td colspan="6" class="empty">Ajans yok</td></tr>'}</tbody>
        </table>
      </div>`;
    main.querySelector('#settle-month').addEventListener('change', (event) => { month = event.target.value; render(); });
  }
  main.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-settle]');
    if (!button || !confirmTap(button)) return;
    try {
      const result = await api.adminSettleAgency(Number(button.dataset.settle), month);
      toast(`${result.agency_name}: +${formatCoins(result.commission_diamonds)} elmas ödendi`, 'success');
      await render();
    } catch (error) {
      toast(error.message, 'error');
    }
  });
  await render();
}

async function broadcastPage(main) {
  main.innerHTML = `
    <form class="card" id="broadcast-form" style="max-width:640px"><h2>Bütün kullanıcılara duyuru</h2>
      <p style="color:var(--muted);margin-bottom:12px">Bildirim merkezine düşer; uygulamada olanlar anında görür. Uygulama kapalıyken bildirim (push) henüz yok.</p>
      <textarea class="input" name="text" minlength="3" maxlength="200" placeholder="Ör. Bu akşam 21:00'de büyük hediye etkinliği başlıyor!" required></textarea>
      <div class="form-row" style="margin-top:12px"><button class="btn btn-primary">Gönder</button></div>
    </form>`;
  main.querySelector('#broadcast-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = event.target.querySelector('button');
    if (!confirmTap(button)) return;
    try {
      const result = await api.adminBroadcast(event.target.elements.text.value);
      toast(`${result.sent} kişiye gönderildi`, 'success');
      event.target.reset();
    } catch (error) {
      toast(error.message, 'error');
    }
  });
}

// Ekip: panel rolü verme / değiştirme / kaldırma (yalnızca yönetici)
async function staffPage(main) {
  const roleOptions = (selected) => Object.entries(ROLE_LABELS)
    .map(([id, label]) => `<option value="${id}" ${id === selected ? 'selected' : ''}>${label}</option>`).join('');
  async function render() {
    const staff = await api.adminStaff();
    main.innerHTML = `
      <div class="grid grid-2">
        <div class="card table-wrap"><h2>Yönetim ekibi <small>${staff.length} kişi</small></h2><table>
          <thead><tr><th>Kişi</th><th>Rol</th><th></th></tr></thead>
          <tbody>${staff.map((m) => (m.user.id === me.id
            ? `<tr><td>${userCell(m.user)}</td><td>${roleTag(m.role)} <small>(sen)</small></td><td></td></tr>`
            : `<tr data-staff="${m.user.id}"><td>${userCell(m.user)}</td>
                <td><select class="input" data-role>${roleOptions(m.role)}</select></td>
                <td class="num"><button class="btn btn-sm" data-save-role>Kaydet</button> <button class="btn btn-sm btn-danger" data-remove-role>Ekipten çıkar</button></td></tr>`)).join('')}</tbody>
        </table></div>
        <form class="card" id="staff-form"><h2>Ekibe ekle</h2>
          <div class="grid" style="gap:10px">
            <input class="input" name="user_id" type="number" placeholder="Kullanıcı ID'si" required />
            <select class="input" name="role">${roleOptions('moderator')}</select>
            <button class="btn btn-primary">Rol ver</button>
          </div>
          <p style="margin-top:12px;color:var(--muted);font-size:12px;line-height:1.6">
            <b>Yönetici:</b> her şey. <b>Moderatör:</b> şikâyet, ban, oda, mesaj; paraya dokunamaz.
            <b>Finans:</b> gelir raporları, para hareketleri, bakiye düzeltme; kimseyi banlayamaz.
            Kişi panele kendi şifresiyle girer; rolü alınınca açık paneli bir sonraki işlemde kapanır.</p>
        </form>
      </div>`;
  }
  main.onclick = async (event) => {
    const row = event.target.closest('[data-staff]');
    const save = event.target.closest('[data-save-role]');
    const remove = event.target.closest('[data-remove-role]');
    if (!row || (!save && !remove)) return;
    if (remove && !confirmTap(remove)) return;
    try {
      await api.adminSetStaffRole(Number(row.dataset.staff), remove ? null : row.querySelector('[data-role]').value);
      toast(remove ? 'Ekipten çıkarıldı' : 'Rol güncellendi', 'success');
      await render();
    } catch (error) {
      toast(error.message, 'error');
    }
  };
  main.onsubmit = async (event) => {
    event.preventDefault();
    const form = event.target;
    try {
      await api.adminSetStaffRole(Number(form.elements.user_id.value), form.elements.role.value);
      toast('Rol verildi', 'success');
      await render();
    } catch (error) {
      toast(error.message, 'error');
    }
  };
  await render();
}

// İşlem kaydı: hangi personel, ne zaman, kime, ne yaptı
async function activityPage(main) {
  let rows = [];
  let actorId = '';
  main.innerHTML = `
    <div class="toolbar">
      <input class="input" id="actor" type="number" placeholder="Personel ID ile süz" />
      <button class="btn" id="actor-apply">Süz</button>
    </div>
    <div class="card table-wrap"><table>
      <thead><tr><th>Zaman</th><th>Personel</th><th>İşlem</th><th>Hedef</th><th>Ayrıntı</th></tr></thead>
      <tbody id="activity-body"></tbody></table>
      <div class="more"><button class="btn btn-sm" id="activity-more">Daha eski</button></div>
    </div>`;
  const target = (r) => (r.target_type === 'user'
    ? `<button class="btn btn-sm" data-open-user="${r.target_id}">👤 #${r.target_id}</button>`
    : r.target_type === 'all' ? 'Herkes' : `${esc(r.target_type)} #${r.target_id ?? '—'}`);
  async function load(append = false) {
    const page = await api.adminStaffActions({ actorId, beforeId: append ? rows[rows.length - 1]?.id : '' });
    rows = append ? rows.concat(page) : page;
    main.querySelector('#activity-more').hidden = page.length < 50;
    main.querySelector('#activity-body').innerHTML = rows.map((r) => `
      <tr><td><small>${dateTime(r.created_at)}</small></td><td>${userCell(r.actor)}</td>
      <td><span class="tag">${esc(STAFF_ACTION_LABELS[r.action] || r.action)}</span></td><td>${target(r)}</td>
      <td>${esc(r.detail)}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">Kayıt yok</td></tr>';
  }
  main.querySelector('#actor-apply').addEventListener('click', () => { actorId = main.querySelector('#actor').value; load(); });
  main.querySelector('#activity-more').addEventListener('click', () => load(true));
  await load();
}

// ─── Gelir oranları ───────────────────────────────────────────────────────────
const tl = (kurus) => `${(kurus / 100).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} TL`;

async function revenuePage(main) {
  const r = await api.adminRevenueRates();
  const coinTl = (coins) => tl(Math.round((coins * r.coin_price_per_1000_kurus) / 1000));
  const sample = Math.min(10, r.agency_commission_max_percent);   // örnek ajans oranı
  const row = (label, host, agency) => `
    <tr><td>${label}</td><td class="num">%${host}</td><td class="num">${agency ? `%${agency}` : '—'}</td>
      <td class="num"><b>%${100 - host - agency}</b></td><td class="num">${coinTl((1000 * (100 - host - agency)) / 100)}</td></tr>`;
  main.innerHTML = `
    <div class="card table-wrap">
      <h2>1000 coinlik hediye kime gider?</h2>
      <p style="color:var(--muted);margin-bottom:12px">1000 coin liste fiyatı ${coinTl(1000)}. Ajans oranı örnek olarak %${sample} (üst sınır %${r.agency_commission_max_percent}). Ajans komisyonu yayıncının payından kesilmez, uygulamanın payından çıkar.</p>
      <table>
        <thead><tr><th>Durum</th><th class="num">Yayıncı</th><th class="num">Ajans</th><th class="num">Uygulama</th><th class="num">Uygulamaya kalan</th></tr></thead>
        <tbody>
          ${row('Bağımsız yayıncı', r.independent_host_percent, 0)}
          ${row('Ajans yayıncısı', r.agency_host_percent, sample)}
          ${row('Ajans yayıncısı (en yüksek komisyon)', r.agency_host_percent, r.agency_commission_max_percent)}
          ${row('Şanslı hediye', r.lucky_gift_host_percent, 0)}
          ${row('Ücretli arama ve mesaj (bağımsız)', r.call_host_percent, 0)}
          ${row('Ücretli arama ve mesaj (ajans)', r.call_agency_host_percent, sample)}
        </tbody>
      </table>
    </div>
    <div class="card" style="margin-top:16px">
      <h2>Coin ayarları</h2>
      <p>1000 coin liste fiyatı: <b>${tl(r.coin_price_per_1000_kurus)}</b> · Bayi indirimi: <b>%${r.dealer_discount_percent}</b> (bayiye 1000 coin ${tl((r.coin_price_per_1000_kurus * (100 - r.dealer_discount_percent)) / 100)})</p>
      <p>Arama: sesli ${r.call_voice_price_per_minute} coin/dk · görüntülü ${r.call_video_price_per_minute} coin/dk · 1 elmas = ${r.diamond_to_coin_rate} coin · elmas çekimi ${r.withdrawals_enabled ? 'açık' : 'kapalı'}</p>
      <p style="color:var(--muted)">Oranlar sunucu ayarında (.env): GIFT_RECEIVER_SHARE_PERCENT, AGENCY_HOST_SHARE_PERCENT, AGENCY_COMMISSION_MAX_PERCENT, COIN_PRICE_PER_1000_KURUS, DEALER_DISCOUNT_PERCENT. Değişiklik sunucu yeniden başlayınca geçerli olur. Uygulamaya PLATFORM_MIN_SHARE_PERCENT'ten az pay bırakan ayarla sunucu açılmaz.</p>
    </div>`;
}

// ─── VIP ayarları ve mesaj ücreti ─────────────────────────────────────────────
async function vipSettingsPage(main) {
  let data = await api.adminVipSettings();

  function render() {
    const s = data.settings;
    const levelOptions = (selected) => s.levels.map((_, i) => `<option value="${i + 1}" ${i + 1 === selected ? 'selected' : ''}>VIP ${i + 1}</option>`).join('');
    main.innerHTML = `
      <form id="vip-settings">
        <div class="card"><h2>Üyelik</h2>
          <p class="hint">Üyelik süresi dolmadan coin yükleyenin (paket ya da bayi) süresi yeniden bu gün sayısına tamamlanır; yüklemeyenin VIP'i düşer, seviyesi saklanır.</p>
          <div class="form-row">
            <label class="field">Fiyat (coin)<input class="input" name="membership_price" type="number" min="1" value="${s.membership_price}" required /></label>
            <label class="field">Süre (gün)<input class="input" name="membership_days" type="number" min="1" max="365" value="${s.membership_days}" required /></label>
          </div>
        </div>
        <div class="card table-wrap" style="margin-top:16px"><h2>Seviyeler</h2>
          <p class="hint">VIP'ken harcanan her coin 1 puandır. Üyelerin kazandığı seviye, puan eşiği değişince düşmez.</p>
          <table><thead><tr><th>Seviye</th><th>Gereken puan</th><th>Günlük ödül (coin)</th></tr></thead>
          <tbody>${s.levels.map((level, i) => `
            <tr><td><span class="tag tag-gold">VIP ${i + 1}</span></td>
              <td><input class="input" name="points" type="number" min="0" value="${level.points}" ${i === 0 ? 'readonly title="Üyelik alan herkes VIP 1 başlar"' : ''} required /></td>
              <td><input class="input" name="daily_coins" type="number" min="0" max="10000" value="${level.daily_coins}" required /></td></tr>`).join('')}</tbody></table>
        </div>
        <div class="card table-wrap" style="margin-top:16px"><h2>Ayrıcalıklar</h2>
          <p class="hint">Her ayrıcalık seçilen seviyede açılır, üst seviyelerde de geçerlidir.</p>
          <table><tbody>${data.perk_options.map((perk) => `
            <tr><td>${esc(perk.label)}</td><td><select class="input" data-perk="${perk.id}">${levelOptions(s.perks[perk.id])}</select></td></tr>`).join('')}</tbody></table>
        </div>
        <div class="form-row" style="margin-top:16px"><button class="btn btn-primary">Kaydet</button></div>
      </form>`;
    main.querySelector('#vip-settings').addEventListener('submit', async (event) => {
      event.preventDefault();
      const form = event.target;
      const numbers = (name) => [...form.querySelectorAll(`[name="${name}"]`)].map((input) => Number(input.value));
      const points = numbers('points');
      if (points.some((value, i) => i && value <= points[i - 1])) {
        toast('Her seviyenin puanı bir öncekinden büyük olmalı.', 'error');
        return;
      }
      const daily = numbers('daily_coins');
      try {
        data = await api.adminSaveVipSettings({
          membership_price: numbers('membership_price')[0],
          membership_days: numbers('membership_days')[0],
          levels: points.map((value, i) => ({ points: value, daily_coins: daily[i] })),
          perks: Object.fromEntries([...form.querySelectorAll('[data-perk]')].map((select) => [select.dataset.perk, Number(select.value)])),
        });
        toast('VIP ayarları kaydedildi, hemen geçerli.', 'success');
        render();
      } catch (error) {
        toast(error.message, 'error');
      }
    });
  }
  render();
}

async function messagePricingPage(main) {
  const s = await api.adminMessageSettings();
  main.innerHTML = `
    <form class="card" id="message-settings"><h2>Yayıncıya mesaj ücreti</h2>
      <p class="hint">Onaylı yayıncıya yazan kişi öder; yazı, sesli mesaj ve fotoğraf aynı ücret. Yayıncının cevabı ve normal kullanıcıların birbirine yazması ücretsizdir. Yayıncının payı: Gelir Oranları sayfası.</p>
      <div class="form-row">
        <label class="field">Mesaj başı coin (0 = ücretsiz)<input class="input" name="price" type="number" min="0" max="10000" value="${s.price}" required /></label>
        <label class="field">Her yayıncıya ilk kaç mesaj ücretsiz<input class="input" name="free_messages" type="number" min="0" max="100" value="${s.free_messages}" required /></label>
        <button class="btn btn-primary">Kaydet</button>
      </div>
    </form>`;
  main.querySelector('#message-settings').addEventListener('submit', async (event) => {
    event.preventDefault();
    const f = event.target.elements;
    try {
      await api.adminSaveMessageSettings({ price: Number(f.price.value), free_messages: Number(f.free_messages.value) });
      toast('Mesaj ücreti kaydedildi, hemen geçerli.', 'success');
    } catch (error) {
      toast(error.message, 'error');
    }
  });
}

// ─── Coin bayileri ────────────────────────────────────────────────────────────
async function dealersPage(main) {
  let selected = null;

  async function render() {
    const dealers = await api.adminDealers();
    main.innerHTML = `
      <div class="card">
        <h2>Yeni bayi</h2>
        <form class="form-row" id="dealer-create">
          <input class="input" name="user_id" type="number" placeholder="Kullanıcı ID" required />
          <input class="input" name="daily_limit" type="number" min="1" placeholder="Günlük sınır (boş: varsayılan)" />
          <input class="input" name="note" placeholder="Not (şehir, iletişim, sözleşme no)" maxlength="200" />
          <button class="btn btn-primary">Bayi yap</button>
        </form>
      </div>
      <div class="card table-wrap" style="margin-top:16px"><table>
        <thead><tr><th>Bayi</th><th>Durum</th><th class="num">Stok</th><th class="num">Bugün / sınır</th><th class="num">Toplam yüklenen</th><th class="num">Bize ödenen</th><th></th></tr></thead>
        <tbody>${dealers.map((d) => `
          <tr><td>${userCell(d.user)}<small>${esc(d.note)}</small></td>
            <td>${d.status === 'active' ? '<span class="tag">Aktif</span>' : '<span class="tag tag-red">Askıda</span>'}</td>
            <td class="num">${formatCoins(d.stock)}</td><td class="num">${formatCoins(d.sold_today)} / ${formatCoins(d.daily_limit)}</td>
            <td class="num">${formatCoins(d.total_loaded)}</td><td class="num">${tl(d.total_paid_kurus)}</td>
            <td class="num"><button class="btn btn-sm" data-dealer="${d.user.id}">Aç</button></td></tr>`).join('') || '<tr><td colspan="7" class="empty">Bayi yok</td></tr>'}</tbody>
      </table></div>
      <div class="card" id="dealer-detail" style="margin-top:16px" hidden></div>`;
    main.querySelector('#dealer-create').addEventListener('submit', async (event) => {
      event.preventDefault();
      const f = event.target.elements;
      try {
        const detail = await api.adminCreateDealer({
          user_id: Number(f.user_id.value), daily_limit: f.daily_limit.value ? Number(f.daily_limit.value) : null, note: f.note.value,
        });
        toast(`${detail.dealer.user.display_name} artık bayi`, 'success');
        selected = detail.dealer.user.id;
        await render();
      } catch (error) {
        toast(error.message, 'error');
      }
    });
    if (selected) await showDetail(selected);
  }

  async function showDetail(userId) {
    selected = userId;
    const { dealer: d, orders, sales, suggested_kurus_per_1000: suggested } = await api.adminDealer(userId);
    const box = main.querySelector('#dealer-detail');
    box.hidden = false;
    // Form açılınca bir kez üretilir: "Stok yükle"ye iki kez basılsa da stok bir kez yüklenir
    const stockKey = newIdempotencyKey();
    box.innerHTML = `
      <h2>${esc(d.user.display_name)} · stok ${formatCoins(d.stock)} coin</h2>
      <form class="form-row" id="dealer-stock">
        <input class="input" name="coins" type="number" placeholder="Coin (eksi: geri al)" required />
        <input class="input" name="paid" type="number" step="0.01" min="0" placeholder="Bize ödenen (TL)" />
        <input class="input" name="ref" placeholder="Dekont / fatura no" minlength="3" maxlength="100" required />
        <button class="btn btn-primary">Stok yükle</button>
      </form>
      <p style="color:var(--muted)" id="suggest">Önerilen toptan fiyat: 1000 coin = ${tl(suggested)}</p>
      <form class="form-row" id="dealer-update" style="margin-top:12px">
        <input class="input" name="daily_limit" type="number" min="1" value="${d.daily_limit}" />
        <input class="input" name="note" value="${esc(d.note)}" maxlength="200" />
        <button class="btn">Kaydet</button>
        <button type="button" class="btn ${d.status === 'active' ? 'btn-danger' : ''}" data-toggle-dealer>${d.status === 'active' ? 'Askıya al' : 'Yeniden aç'}</button>
      </form>
      <h3 style="margin-top:16px">Stok yüklemeleri</h3>
      <table><tbody>${orders.map((o) => `<tr><td><small>${dateTime(o.created_at)}</small></td><td class="num">${signed(o.coins)}</td><td class="num">${tl(o.paid_kurus)}</td><td>${esc(o.payment_ref)}</td><td><small>${esc(o.created_by?.display_name || '')}</small></td></tr>`).join('') || '<tr><td class="empty">Yok</td></tr>'}</tbody></table>
      <h3 style="margin-top:16px">Son satışlar</h3>
      <table><tbody>${sales.map((s) => `<tr><td><small>${dateTime(s.created_at)}</small></td><td>${userCell(s.user)}</td><td class="num">${formatCoins(s.coins)}</td></tr>`).join('') || '<tr><td class="empty">Yok</td></tr>'}</tbody></table>`;

    const stockForm = box.querySelector('#dealer-stock');
    stockForm.elements.coins.addEventListener('input', () => {
      const coins = Number(stockForm.elements.coins.value);
      if (coins > 0) box.querySelector('#suggest').textContent = `Önerilen tutar: ${tl(Math.round((coins * suggested) / 1000))}`;
    });
    stockForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const f = event.target.elements;
      try {
        await api.adminLoadDealerStock(userId, {
          coins: Number(f.coins.value), paid_kurus: Math.round(Number(f.paid.value || 0) * 100), payment_ref: f.ref.value,
        }, stockKey);
        toast('Stok yüklendi', 'success');
        await render();
      } catch (error) {
        toast(error.message, 'error');
      }
    });
    box.querySelector('#dealer-update').addEventListener('submit', async (event) => {
      event.preventDefault();
      const f = event.target.elements;
      try {
        await api.adminUpdateDealer(userId, { daily_limit: Number(f.daily_limit.value), note: f.note.value });
        toast('Kaydedildi', 'success');
        await render();
      } catch (error) {
        toast(error.message, 'error');
      }
    });
    box.querySelector('[data-toggle-dealer]').addEventListener('click', async (event) => {
      if (!confirmTap(event.target)) return;
      try {
        await api.adminUpdateDealer(userId, { status: d.status === 'active' ? 'suspended' : 'active' });
        await render();
      } catch (error) {
        toast(error.message, 'error');
      }
    });
  }

  main.onclick = (event) => {
    const open = event.target.closest('[data-dealer]');
    if (open) showDetail(Number(open.dataset.dealer)).catch((error) => toast(error.message, 'error'));
  };
  await render();
}

const RENDERERS = {
  overview: overviewPage, finance: financePage, transactions: transactionsPage, users: usersPage, messages: messagesPage,
  rooms: roomsPage, reports: reportsPage, catalog: catalogPage, events: (main) => eventsPage(main, { toast, confirmTap, dateTime }),
  appearance: (main) => appearancePage(main, { toast }), agencies: agenciesPage, broadcast: broadcastPage,
  settlements: settlementsPage, hosts: hostsPage, revenue: revenuePage, dealers: dealersPage,
  vip: vipSettingsPage, messagePricing: messagePricingPage,
  staff: staffPage, activity: activityPage,
  animations: (main) => animationsPage(main, { toast, confirmTap }),
};
// Sayfa ayrılırken çalışacak temizlik (ör. dönen önizlemeleri durdurmak)
let pageCleanup = null;

// ─── Çerçeve: oturum, menü, sayfa değiştirme, giriş ────────────────────────────
let me = null;
let session = null;   // { role, permissions, idle_minutes } — panel oturumu

const can = (permission) => Boolean(session?.permissions.includes(permission));
const visiblePages = () => PAGES.filter((p) => can(p.perm));

function shell() {
  appEl.innerHTML = `
    <nav class="sidebar">
      <div class="brand"><i>M</i> Muti Yönetim</div>
      ${visiblePages().map((p) => `<button class="nav-item" data-page="${p.id}">${p.icon} ${p.label}${p.id === 'reports' ? '<b id="report-badge" hidden></b>' : ''}</button>`).join('')}
      <div class="sidebar-foot">
        <span>${avatar(me)} ${esc(me.display_name)}${roleTag(session.role)}</span>
        <a href="${APP_URL}/" target="_blank" rel="noopener">Uygulamayı aç ↗</a>
        <button class="nav-item" data-lock>🔒 Paneli kilitle</button>
        <button class="nav-item" data-logout>Çıkış yap</button>
      </div>
    </nav>
    <main class="main"><div class="topline"><h1 id="page-title"></h1><span class="spacer"></span></div><div id="page"></div></main>`;
  appEl.querySelector('.sidebar').addEventListener('click', async (event) => {
    if (event.target.closest('[data-logout]')) { await api.logout(); return location.reload(); }
    if (event.target.closest('[data-lock]')) { api.adminEndSession(); return askPassword('staff_session_required'); }
    const item = event.target.closest('[data-page]');
    if (item) navigate(item.dataset.page);
  });
  // Herhangi bir sayfada kullanıcıya tıklanınca detay paneli açılır
  appEl.addEventListener('click', (event) => {
    const user = event.target.closest('[data-open-user]');
    if (user && !event.target.closest('.drawer')) openUserDrawer(Number(user.dataset.openUser));
  });
}

async function refreshBadges() {
  const badge = document.getElementById('report-badge');
  if (!badge) return;
  try {
    const stats = await api.adminStats();
    badge.textContent = stats.open_reports;
    badge.hidden = !stats.open_reports;
  } catch { /* rozet olmasa da panel çalışır */ }
}

async function navigate(pageId, options = {}) {
  const pages = visiblePages();
  const page = pages.find((p) => p.id === pageId) || pages[0];
  history.replaceState(null, '', `#${page.id}`);
  appEl.querySelectorAll('[data-page]').forEach((b) => b.classList.toggle('is-active', b.dataset.page === page.id));
  document.getElementById('page-title').textContent = page.label;
  const main = document.getElementById('page');
  main.onclick = null;
  main.onsubmit = null;
  main.onchange = null;
  pageCleanup?.();
  pageCleanup = null;
  main.innerHTML = '<p class="empty">Yükleniyor...</p>';
  try {
    const cleanup = await RENDERERS[page.id](main, options);
    if (typeof cleanup === 'function') pageCleanup = cleanup;
  } catch (error) {
    main.innerHTML = `<div class="card empty">${esc(error.message)}</div>`;
  }
}

// ─── Şifre: kilit ekranı ve "şifreni yeniden gir" penceresi ──────────────────────
// Sunucu "panel oturumu kapandı" (staff_session_required) ya da "bu işlem için şifre gerekli"
// (staff_reauth_required) dediğinde api.js burayı çağırır; şifre doğrulanınca istek tekrarlanır.
// Aynı anda birkaç istek takılırsa hepsi aynı pencereyi bekler.
let passwordPrompt = null;

function askPassword(code) {
  passwordPrompt ||= new Promise((resolve, reject) => {
    const reauth = code === 'staff_reauth_required';
    const overlay = document.createElement('div');
    overlay.className = `login lock ${reauth ? 'is-modal' : ''}`;
    overlay.innerHTML = `
      <form>
        <h1>${reauth ? '🔐 Şifreni onayla' : session ? '🔒 Panel kilitlendi' : '🔒 Muti Yönetim'}</h1>
        <p>${reauth
          ? 'Bu işlem kritik. Devam etmek için şifreni yeniden gir.'
          : session
            ? `${esc(me.display_name)}, ${session.idle_minutes} dakika işlem yapılmadığı için panel kilitlendi. Devam etmek için şifreni gir.`
            : `${esc(me.display_name)}, panele girmek için şifreni yeniden gir.`}</p>
        <input class="input" name="password" type="password" placeholder="Şifre" autocomplete="current-password" required />
        <div class="form-row">
          ${reauth ? '<button type="button" class="btn" data-cancel>Vazgeç</button>' : '<button type="button" class="btn" data-logout>Çıkış yap</button>'}
          <button class="btn btn-primary">${reauth ? 'Onayla' : 'Kilidi aç'}</button>
        </div>
      </form>`;
    document.body.appendChild(overlay);
    // Kilitte açık kullanıcı paneli de kapanır; şifre onayında açık kalır ki işlemin sonucu görünsün.
    if (!reauth) closeDrawer();
    const input = overlay.querySelector('input');
    input.focus();
    const finish = () => { overlay.remove(); passwordPrompt = null; };
    overlay.addEventListener('click', async (event) => {
      if (event.target.closest('[data-cancel]')) {
        finish();
        reject(Object.assign(new Error('İşlem iptal edildi.'), { code: 'cancelled' }));
      } else if (event.target.closest('[data-logout]')) {
        await api.logout();
        location.reload();
      }
    });
    overlay.querySelector('form').addEventListener('submit', async (event) => {
      event.preventDefault();
      try {
        session = await api.adminStartSession(input.value);
        finish();
        restartIdleTimer();
        resolve();
      } catch (error) {
        input.value = '';
        toast(error.message, 'error');
      }
    });
  });
  return passwordPrompt;
}

// Ekran 15 dk boyunca hiç sunucuya istek atmadıysa sunucu oturumu zaten kapatmıştır. Bir
// sonraki tıklamayı beklemeden ekranı kilitle: masada açık kalan panelde veri görünmesin.
let idleTimer = null;
function restartIdleTimer() {
  clearTimeout(idleTimer);
  if (!session) return;
  idleTimer = setTimeout(() => {
    api.adminEndSession();
    askPassword('staff_session_required').then(() => navigate(location.hash.slice(1)));
  }, session.idle_minutes * 60 * 1000);
}
window.addEventListener('staff-session-renewed', restartIdleTimer);

function loginScreen(message = '') {
  appEl.innerHTML = `
    <div class="login"><form id="login-form">
      <h1>Muti Yönetim</h1>
      <p>${message || 'Yönetim ekibi hesabınla giriş yap.'}</p>
      <input class="input" name="username" placeholder="Kullanıcı adı" autocomplete="username" required />
      <input class="input" name="password" type="password" placeholder="Şifre" autocomplete="current-password" required />
      <button class="btn btn-primary">Giriş yap</button>
    </form></div>`;
  appEl.querySelector('#login-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    try {
      const password = event.target.elements.password.value;
      await api.login({ username: event.target.elements.username.value, password });
      // Aynı şifreyle panel oturumu da hemen açılır: girişte şifre iki kez sorulmasın.
      const user = await api.getMe();
      if (user.staff_role) session = await api.adminStartSession(password);
      start();
    } catch (error) {
      toast(error.message, 'error');
    }
  });
}

async function start() {
  if (!api.isAuthenticated()) return loginScreen();
  try {
    me = await api.getMe();
  } catch {
    return loginScreen();
  }
  if (!me.staff_role) return loginScreen('Bu hesap yönetim ekibinde değil. Ekip hesabıyla giriş yap.');
  setStaffAuthHandler(askPassword);
  // Sekmede açık bir panel oturumu varsa devam et; yoksa (ya da süresi dolduysa) şifre sorulur.
  if (!session) {
    try {
      session = api.hasStaffSession() ? await api.adminSession() : null;
    } catch { /* aşağıda şifre sorulur */ }
    if (!session) await askPassword('staff_session_required');
  }
  shell();
  restartIdleTimer();
  refreshBadges();
  navigate(location.hash.slice(1) || 'overview');
}

start();

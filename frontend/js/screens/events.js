// Etkinlikler: süren / yaklaşan / biten kampanyalar, ödül tablosu, herkese açık hedef ve etkinlik sıralaması.
// Türler (sunucu: services/event_service.py): gönderilen / alınan hediye, belirli bir hediyenin adedi,
// odaların topladığı hediye (ödül oda sahibine).
import { api } from '../api.js';
import { esc, icon, framedAvatar, formatCoins } from '../ui.js';

const STATUS_LABELS = { active: 'Sürüyor', upcoming: 'Yakında', ended: 'Bitti' };

export function metricLabel(event) {
  return {
    gifts_sent: 'En çok hediye gönderen',
    gifts_received: 'En çok hediye alan',
    gift_count: `En çok ${event.gift ? `${event.gift.emoji} ${event.gift.name}` : 'hediye'} gönderen`,
    room_gifts: 'En çok hediye toplanan oda',
  }[event.metric];
}

// Puan birimi: coin, elmas ya da hediye adedi
function unitOf(event) {
  if (event.metric === 'gifts_received') return '💎';
  if (event.metric === 'gift_count') return event.gift?.emoji || '🎁';
  return '🪙';
}

// "2 gün 5 saat" gibi kalan süre
function remaining(iso) {
  const ms = new Date(iso) - Date.now();
  if (ms <= 0) return 'bitti';
  const hours = Math.floor(ms / 3600000);
  const days = Math.floor(hours / 24);
  if (days) return `${days} gün ${hours % 24} saat`;
  const minutes = Math.floor((ms % 3600000) / 60000);
  return hours ? `${hours} saat ${minutes} dk` : `${minutes} dk`;
}

export function timeLabel(event) {
  if (event.status === 'active') return `Bitmesine ${remaining(event.ends_at)}`;
  if (event.status === 'upcoming') return `Başlamasına ${remaining(event.starts_at)}`;
  return new Date(event.ends_at).toLocaleDateString('tr-TR');
}

// Ödülün kısa yazısı: "🪙 10.000 + 🏆 Çerçeve (7 gün)"
function prizeText(prize) {
  const parts = [];
  if (prize.coins) parts.push(`🪙 ${formatCoins(prize.coins)}`);
  if (prize.item) parts.push(`${prize.item.emoji || '🎁'} ${esc(prize.item.name)} <small>(${prize.item.days} gün)</small>`);
  return parts.join(' + ');
}

function rankLabel(prize) {
  const medal = (rank) => ['🥇', '🥈', '🥉'][rank - 1] || `${rank}.`;
  return prize.rank_from === prize.rank_to ? medal(prize.rank_from) : `${prize.rank_from}-${prize.rank_to}.`;
}

function eventCard(event) {
  const first = event.prizes[0];
  return `
    <a class="event-card event-${event.status}" href="#/event/${event.id}">
      <span class="event-emoji">${event.emoji}</span>
      <span class="member-info">
        <b>${esc(event.title)}</b>
        <small>${esc(metricLabel(event))}${first ? ` · 1. ödül ${prizeText(first)}` : ''}</small>
        <small class="event-time">${timeLabel(event)}</small>
      </span>
      <span class="event-status">${STATUS_LABELS[event.status]}</span>
    </a>`;
}

export async function renderEvents(root) {
  const events = await api.listEvents();
  api.markInboxSeen('events').catch(() => {});   // görüldü: Mesajlar'daki "Etkinlik" rozeti sıfırlanır
  root.innerHTML = `
    <header class="topbar">
      <a class="icon-btn icon-btn-plain" href="#/home" data-back aria-label="Geri">${icon('chevron-left', 22)}</a>
      <h1 class="page-title">Etkinlikler</h1>
      <span></span>
    </header>
    <section class="section event-list">
      ${events.length ? events.map(eventCard).join('') : '<div class="empty"><p>Şu an etkinlik yok. Yeni etkinlikler burada duyurulur.</p></div>'}
    </section>`;
}

// Sıralamadaki satır: kişi ya da oda
function entryRow(entry, unit, extraClass = '') {
  const rank = `<span class="board-rank">${entry.rank <= 3 ? ['🥇', '🥈', '🥉'][entry.rank - 1] : entry.rank}</span>`;
  const score = `<b class="board-score">${unit} ${formatCoins(entry.score)}</b>`;
  if (entry.room) {
    return `<a class="board-row ${extraClass}" href="#/room/${entry.room.id}">${rank}
      <img class="avatar avatar-md board-cover" src="${esc(entry.room.cover_url || '')}" alt="" />
      <span class="member-info"><b>${esc(entry.room.title)}</b></span>${score}</a>`;
  }
  return `
    <a class="board-row ${extraClass}" href="#/profile/${entry.user.id}">${rank}
      ${framedAvatar(entry.user, 'avatar-md')}
      <span class="member-info"><b>${esc(entry.user.display_name)}</b></span>${score}
    </a>`;
}

// Herkese açık hedef: "3 / 10 gül" çubuğu
function goalBlock(event, unit) {
  if (!event.goal || !event.goal_prize) return '';
  const mine = event.me?.score || 0;
  const share = Math.min(100, Math.round((mine / event.goal) * 100));
  const done = mine >= event.goal;
  return `
    <section class="section">
      <div class="event-goal ${done ? 'is-done' : ''}">
        <div class="event-goal-head">
          <b>${done ? '🎯 Hedefi tamamladın' : '🎯 Herkese açık hedef'}</b>
          <span>${unit} ${formatCoins(Math.min(mine, event.goal))} / ${formatCoins(event.goal)}</span>
        </div>
        <div class="event-goal-bar"><i style="width:${share}%"></i></div>
        <small>Hedefe ulaşan herkes kazanır: ${prizeText(event.goal_prize)}${done && event.status !== 'ended' ? ' · etkinlik bitince hesabına eklenir' : ''}</small>
      </div>
    </section>`;
}

export async function renderEvent(root, { params }) {
  const event = await api.getEvent(params[0]);
  const unit = unitOf(event);
  const forRooms = event.metric === 'room_gifts';
  root.innerHTML = `
    <header class="topbar">
      <a class="icon-btn icon-btn-plain" href="#/events" data-back aria-label="Geri">${icon('chevron-left', 22)}</a>
      <h1 class="page-title">Etkinlik</h1>
      <span></span>
    </header>
    <section class="event-hero event-${event.status}">
      <span class="event-emoji event-emoji-lg">${event.emoji}</span>
      <h2>${esc(event.title)}</h2>
      ${event.description ? `<p>${esc(event.description)}</p>` : ''}
      <span class="event-status">${STATUS_LABELS[event.status]} · <span id="event-time">${timeLabel(event)}</span></span>
    </section>
    ${goalBlock(event, unit)}
    <section class="section">
      <div class="section-head"><h2>Ödüller</h2><small>${esc(metricLabel(event))}</small></div>
      <div class="event-prizes">
        ${event.prizes.map((p) => `<div class="event-prize"><i>${rankLabel(p)}</i><span>${prizeText(p)}</span></div>`).join('')}
      </div>
      ${forRooms ? '<p class="demo-note">Ödül, kazanan odanın sahibine verilir.</p>' : ''}
    </section>
    <section class="section">
      <div class="section-head"><h2>Sıralama</h2></div>
      ${event.entries.length
        ? `<div class="board-list">${event.entries.map((e) => entryRow(e, unit)).join('')}</div>`
        : `<p class="member-empty">Henüz kimse yok. ${forRooms ? 'Odanda hediye toplayarak' : 'Bir odada hediye göndererek'} yarışa katıl!</p>`}
      ${event.me && event.me.rank > event.entries.length ? `<div class="board-me">${entryRow(event.me, unit, 'is-me')}</div>` : ''}
    </section>`;

  // Kalan süre dakikada bir güncellenir
  const timer = setInterval(() => {
    const el = root.querySelector('#event-time');
    if (el) el.textContent = timeLabel(event);
  }, 60000);
  return () => clearInterval(timer);
}

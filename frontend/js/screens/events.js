// Etkinlikler: süren / yaklaşan / biten kampanyalar, ödül tablosu, herkese açık hedef ve etkinlik sıralaması.
// Basamaklı ödül yolu, ilk üç için kürsü, "üsttekine şu kadar kaldı" satırı ve saniye saniye geri sayım.
// Türler (sunucu: services/event_service.py): gönderilen / alınan hediye, belirli bir hediyenin adedi,
// odaların topladığı hediye (ödül oda sahibine).
import { api } from '../api.js';
import { esc, icon, framedAvatar, formatCoins, toast } from '../ui.js';
import { posterArt, posterClass } from '../event-art.js';

const STATUS_LABELS = { active: 'Sürüyor', upcoming: 'Yakında', ended: 'Bitti' };

export function metricLabel(event) {
  return {
    gifts_sent: 'En çok hediye gönderen',
    gifts_received: 'En çok hediye alan',
    gift_count: `En çok ${event.gift ? `${event.gift.emoji} ${event.gift.name}` : 'hediye'} gönderen`,
    games_won: 'En çok maç kazanan',
    checkin_days: 'Her gün gel, ödülünü al',
    room_gifts: 'En çok hediye toplanan oda',
  }[event.metric];
}

// Puan birimi: coin, elmas ya da hediye adedi
function unitOf(event) {
  if (event.metric === 'gifts_received') return '💎';
  if (event.metric === 'gift_count') return event.gift?.emoji || '🎁';
  if (event.metric === 'games_won') return '🎮';
  if (event.metric === 'checkin_days') return '📅';
  return '🪙';
}

// Para harcamadan katılınan türler
const FREE_METRICS = ['games_won', 'checkin_days'];
// Katılmak için gidilecek yer
const JOIN = {
  gifts_sent: ['Odalara git, hediye gönder', '#/rooms'], gift_count: ['Odalara git, hediye gönder', '#/rooms'],
  gifts_received: ['Odaya gir, hediye topla', '#/rooms'], room_gifts: ['Odana git', '#/rooms?tab=mine'],
  games_won: ['Oyun seç ve oyna', '#/home'], checkin_days: ['Bugünün ödülünü al', '#/tasks'],
};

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

// Kartta öne çıkan ödül: en büyük sıra ödülü, yoksa son basamak
const topPrize = (event) => event.prizes[0] || event.steps.at(-1) || event.goal_prize;

function eventCard(event, isBig) {
  const prize = topPrize(event);
  return `
    <a class="ev-card ${posterClass(event)} ${isBig ? 'is-big' : ''} is-${event.status}" href="#/event/${event.id}">
      ${posterArt(event.theme)}
      <span class="ev-card-body">
        <span class="ev-chips"><em>${STATUS_LABELS[event.status]}</em>${FREE_METRICS.includes(event.metric) ? '<em class="is-free">Ücretsiz katıl</em>' : ''}</span>
        <b>${esc(event.title)}</b>
        <small>${esc(metricLabel(event))}</small>
        ${prize ? `<span class="ev-card-prize">${event.prizes[0] ? '1. ödül' : 'Büyük ödül'} ${prizeText(prize)}</span>` : ''}
        <span class="ev-card-time">${timeLabel(event)}</span>
      </span>
    </a>`;
}

export async function renderEvents(root) {
  const events = await api.listEvents();
  api.markInboxSeen('events').catch(() => {});   // görüldü: Mesajlar'daki "Etkinlik" rozeti sıfırlanır
  const running = events.filter((e) => e.status !== 'ended');
  const ended = events.filter((e) => e.status === 'ended');
  root.innerHTML = `
    <header class="topbar">
      <a class="icon-btn icon-btn-plain" href="#/home" data-back aria-label="Geri">${icon('chevron-left', 22)}</a>
      <h1 class="page-title">Etkinlikler</h1>
      <span></span>
    </header>
    <section class="ev-list">
      ${running.length ? running.map((e, i) => eventCard(e, i === 0)).join('') : '<div class="empty"><p>Şu an etkinlik yok. Yeni etkinlikler burada duyurulur.</p></div>'}
      ${ended.length ? `<h2 class="ev-sub">Bitenler ve kazananlar</h2>${ended.map((e) => eventCard(e, false)).join('')}` : ''}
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

// İlk üç: kürsü (ortada birinci)
function podium(entries, unit) {
  if (!entries.length) return '';
  const spot = (entry) => {
    if (!entry) return '<span class="ev-podium-spot is-empty"></span>';
    const name = entry.room ? entry.room.title : entry.user.display_name;
    const face = entry.room ? `<img class="avatar avatar-lg" src="${esc(entry.room.cover_url || '')}" alt="" />` : framedAvatar(entry.user, 'avatar-lg');
    return `<a class="ev-podium-spot is-${entry.rank}" href="${entry.room ? `#/room/${entry.room.id}` : `#/profile/${entry.user.id}`}">
      ${face}<b>${esc(name)}</b><small>${unit} ${formatCoins(entry.score)}</small><i>${entry.rank}</i></a>`;
  };
  return `<div class="ev-podium">${[entries[1], entries[0], entries[2]].map(spot).join('')}</div>`;
}

// "Bir üst sıraya 240 kaldı": sıralama puanı eşitse küçük id üstte olduğu için fark + 1 gerekir
export function gapText(event) {
  const { me, entries } = event;
  if (event.status !== 'active' || event.metric === 'room_gifts') return '';
  if (!me) return 'Henüz puanın yok. İlk puanını al, sıralamaya gir!';
  if (me.rank === 1) return 'Birincisin! Yerini koru 👑';
  const target = entries[Math.min(me.rank - 2, entries.length - 1)];
  if (!target) return '';
  const missing = formatCoins(target.score - me.score + 1);
  return me.rank - 2 < entries.length
    ? `${me.rank}. sıradasın · bir üst sıraya ${missing} kaldı`
    : `${me.rank}. sıradasın · ilk ${entries.length} için ${missing} kaldı`;
}

// Basamaklı ödül yolu
function stepRoad(event, unit) {
  if (!event.steps.length) return '';
  const mine = event.me?.score || 0;
  const isReady = (s) => mine >= s.goal && !event.claimed.includes(s.goal);
  const ready = event.status === 'active' && event.steps.some(isReady);
  return `
    <section class="section">
      <div class="section-head"><h2>Ödül yolu</h2><small>${unit} ${formatCoins(mine)}</small></div>
      <div class="ev-steps">${event.steps.map((s, i) => {
        const from = i ? event.steps[i - 1].goal : 0;
        const fill = Math.max(0, Math.min(100, ((mine - from) / (s.goal - from)) * 100));
        const state = event.claimed.includes(s.goal) ? 'is-claimed' : mine >= s.goal ? 'is-ready' : '';
        return `<div class="ev-step ${state}"><span class="ev-step-bar"><i style="height:${fill}%"></i></span>
          <span class="ev-step-dot">${state === 'is-claimed' ? icon('check', 14) : i + 1}</span>
          <span class="ev-step-text"><b>${unit} ${formatCoins(s.goal)}</b><small>${prizeText(s)}</small></span>
          <em>${state === 'is-claimed' ? 'Alındı' : state ? 'Hazır' : ''}</em></div>`;
      }).join('')}</div>
      ${ready ? '<button class="btn btn-primary btn-block" data-claim>Ödüllerimi al</button>' : ''}
    </section>`;
}

const pad = (n) => String(n).padStart(2, '0');
function countdownHtml(event) {
  const target = event.status === 'upcoming' ? event.starts_at : event.ends_at;
  const s = Math.max(0, Math.floor((new Date(target) - Date.now()) / 1000));
  return [[Math.floor(s / 86400), 'gün'], [Math.floor(s / 3600) % 24, 'saat'], [Math.floor(s / 60) % 60, 'dk'], [s % 60, 'sn']]
    .map(([n, label]) => `<span><b>${pad(n)}</b><small>${label}</small></span>`).join('');
}

export async function renderEvent(root, { params }) {
  let event = await api.getEvent(params[0]);
  const unit = unitOf(event);
  const forRooms = event.metric === 'room_gifts';

  function paint() {
    const rest = event.entries.slice(3);
    const gap = gapText(event);
    const [joinText, joinHref] = JOIN[event.metric];
    root.innerHTML = `
      <div class="ev-page ${posterClass(event)}">
        <section class="ev-hero">
          ${posterArt(event.theme)}
          <header class="topbar"><a class="icon-btn icon-btn-glass" href="#/events" data-back aria-label="Geri">${icon('chevron-left', 22)}</a><span></span></header>
          <div class="ev-hero-text">
            <h1>${esc(event.title)}</h1>
            ${event.description ? `<p>${esc(event.description)}</p>` : ''}
          </div>
        </section>
        ${event.status === 'ended'
          ? '<p class="ev-ended">Etkinlik bitti, ödüller dağıtıldı 🎉</p>'
          : `<div class="ev-count"><small>${event.status === 'upcoming' ? 'Başlamasına' : 'Bitmesine'}</small><div id="event-time">${countdownHtml(event)}</div></div>`}
        ${gap ? `<p class="ev-gap">${gap}</p>` : ''}
        ${event.status === 'active' ? `<a class="btn btn-primary ev-join" href="${joinHref}">${joinText}</a>` : ''}
        ${stepRoad(event, unit)}
        ${goalBlock(event, unit)}
        ${event.prizes.length ? `
        <section class="section">
          <div class="section-head"><h2>Sıralama ödülleri</h2><small>${esc(metricLabel(event))}</small></div>
          <div class="event-prizes">${event.prizes.map((p) => `<div class="event-prize"><i>${rankLabel(p)}</i><span>${prizeText(p)}</span></div>`).join('')}</div>
          ${forRooms ? '<p class="demo-note">Ödül, kazanan odanın sahibine verilir.</p>' : ''}
        </section>` : ''}
        <section class="section">
          <div class="section-head"><h2>${event.status === 'ended' ? 'Kazananlar' : 'Sıralama'}</h2></div>
          ${podium(event.entries, unit) || '<p class="member-empty">Henüz kimse yok. İlk sen katıl!</p>'}
          ${rest.length ? `<div class="board-list">${rest.map((e) => entryRow(e, unit)).join('')}</div>` : ''}
          ${event.me && event.me.rank > event.entries.length ? `<div class="board-me">${entryRow(event.me, unit, 'is-me')}</div>` : ''}
        </section>
      </div>`;
  }
  paint();

  const onClick = async (click) => {
    const button = click.target.closest('[data-claim]');
    if (!button) return;
    button.disabled = true;
    try {
      const result = await api.claimEvent(event.id);
      toast(`🎁 ${[result.coins ? `+${formatCoins(result.coins)} coin` : '', ...result.items].filter(Boolean).join(' + ')} hesabına eklendi`, 'success');
      event = await api.getEvent(event.id);
      paint();
    } catch (error) {
      toast(error.message, 'error');
      button.disabled = false;
    }
  };
  root.addEventListener('click', onClick);

  const timer = setInterval(() => {
    const el = root.querySelector('#event-time');
    if (el) el.innerHTML = countdownHtml(event);
  }, 1000);
  return () => { clearInterval(timer); root.removeEventListener('click', onClick); };
}

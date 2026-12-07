// "Arkadaş bul" kartları: ana sayfadaki mozaik ve "Tümü" sayfası (#/friends) aynı kartı kullanır.
// Fotoğrafı olan kişi büyük fotoğrafla, olmayan baş harfi + kişiye özel renk tonuyla çizilir
// (varsayılan maskot büyük kartta boş durur).
import { api } from '../api.js';
import { esc, toast } from '../ui.js';
import { flagEmoji } from '../countries.js';

export const DISCOVER_TABS = [
  { id: 'online', label: 'Çevrimiçi' },
  { id: 'new', label: 'Yeni gelenler' },
  { id: 'nearby', label: 'Yakınımda' },
];

const EMPTY_TEXT = {
  online: 'Şu an çevrimiçi kimse yok. Birazdan tekrar bak.',
  new: 'Henüz yeni gelen yok.',
  nearby: 'Yakınındakileri görmek için profilinde şehir ve ülkeni seç.',
};

export const discoverEmpty = (tab) => `<p class="friend-empty">${EMPTY_TEXT[tab] || ''}</p>`;

function photo(user) {
  if (user.avatar_url) return `<img src="${esc(user.avatar_url)}" alt="" loading="lazy" />`;
  const hue = ((Number(user.id) || 0) * 47) % 360;
  const letter = esc((user.display_name || '?').trim().charAt(0).toLocaleUpperCase('tr-TR'));
  return `<span class="friend-initial" style="--hue:${hue}deg">${letter}</span>`;
}

// size: 'big' (mozaikte solda uzun kart) ya da '' (normal)
export function friendCard(user, size = '') {
  const meta = [
    user.age ? `<em class="friend-age">${user.age}</em>` : '',
    user.country ? `<span>${flagEmoji(user.country)}</span>` : '',
    user.city && size === 'big' ? `<span>${esc(user.city)}</span>` : '',
  ].join('');
  return `
    <a class="friend-card ${size ? `is-${size}` : ''}" href="#/profile/${user.id}">
      ${photo(user)}
      ${user.is_online ? '<span class="friend-online"><i></i>Çevrimiçi</span>' : ''}
      <span class="friend-info">
        <span><b>${esc(user.display_name)}</b><small>${meta}</small></span>
        <span class="friend-wave" role="button" data-wave="${user.id}" aria-label="${esc(user.display_name)} ile sohbet et">👋</span>
      </span>
    </a>`;
}

// Ana sayfa mozaiği: bir uzun + iki kısa, altında üçlü sıra (en çok 6 kişi)
export function friendMosaic(users) {
  if (!users.length) return '';
  const [first, ...rest] = users;
  return `
    <div class="friend-mosaic">
      ${friendCard(first, 'big')}
      ${rest.slice(0, 2).map((u) => friendCard(u)).join('')}
    </div>
    ${rest.length > 2 ? `<div class="friend-row">${rest.slice(2, 5).map((u) => friendCard(u, 'small')).join('')}</div>` : ''}`;
}

// 👋'ye dokununca profil yerine sohbet açılır (kart bir bağlantı; dokunuşu ondan önce yakalarız)
export async function waveAt(event) {
  const wave = event.target.closest('[data-wave]');
  if (!wave) return false;
  event.preventDefault();
  try {
    location.hash = `#/chat/${await api.openConversationWith(Number(wave.dataset.wave))}`;
  } catch (error) {
    toast(error.message, 'error');
  }
  return true;
}

// Önerilen arkadaşlar: ana sayfada 4 kart, "Arkadaş ara" sayfasında (#/friends) arama + sekmeli liste.
// Kart: ortada yuvarlak profil resmi, altında ad + yaş, en altta küçük "Senin için önerilen" ya da
// "Çevrimiçi" yazısı. Dokununca profil, 👋 sohbet açar.
import { api } from '../api.js';
import { esc, avatarImg, toast } from '../ui.js';
import { flagEmoji } from '../countries.js';

export const DISCOVER_TABS = [
  { id: 'online', label: 'Çevrimiçi' },
  { id: 'new', label: 'Yeni gelenler' },
  { id: 'nearby', label: 'Yakınımda' },
];

const EMPTY_TEXT = {
  online: 'Şu an önerecek kimse yok. Birazdan tekrar bak.',
  new: 'Henüz yeni gelen yok.',
  nearby: 'Yakınındakileri görmek için profilinde şehir ve ülkeni seç.',
  search: 'Bu adla kimse bulunamadı.',
};

export const discoverEmpty = (key) => `<p class="friend-empty">${EMPTY_TEXT[key] || ''}</p>`;

export function suggestCard(user) {
  const note = user.is_online ? '<small class="suggest-note is-online"><i></i>Çevrimiçi</small>' : '<small class="suggest-note">Senin için önerilen</small>';
  return `
    <a class="suggest-card" href="#/profile/${user.id}">
      <span class="suggest-avatar">${avatarImg(user)}${user.is_online ? '<i class="suggest-dot"></i>' : ''}</span>
      <span class="suggest-name"><b>${esc(user.display_name)}</b>${user.age ? `<em>${user.age}</em>` : ''}${user.country ? `<span>${flagEmoji(user.country)}</span>` : ''}</span>
      ${note}
      <span class="suggest-wave" role="button" data-wave="${user.id}" aria-label="${esc(user.display_name)} ile sohbet et">👋</span>
    </a>`;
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

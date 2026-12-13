// Oyundaki bir oyuncunun profil paneli (tavla, okey ve diğer hızlı oyunlar ortak kullanır).
// Oyuncu kartına dokununca açılır: küçük kart — fotoğraf, ad, tek satır bilgi ve iki tuş (2026-12-13 sadeleşti).
// "Arkadaş ekle": bizde ayrı bir istek tablosu yok: istek = takip etmek; karşı taraf
// geri takip edince arkadaş olursunuz (bkz. screens/messages.js "Arkadaşlık istekleri").
import { api } from '../api.js';
import { esc, avatarImg, toast, openSheet, joinParts } from '../ui.js';
import { countryName } from '../countries.js';

const BOT_LEVEL_TEXT = { easy: 'Kolay', normal: 'Orta', hard: 'Zor' };

// Tuşun yazısı: takip ediyorsan istek gitmiş demektir
const followLabel = (following) => (following ? 'İstek gönderildi' : 'Arkadaş ekle');

export async function openPlayerSheet(player, { isMe = false } = {}) {
  if (!player) return;
  // Botun profili yok: kısa bir bilgi yeter
  if (player.is_bot) {
    toast(`${player.display_name}: Muti botu${BOT_LEVEL_TEXT[player.level] ? ` (${BOT_LEVEL_TEXT[player.level]})` : ''}`);
    return;
  }
  // Güncel profil (bayrak, rozetler, takip durumu); gelmezse elimizdeki bilgiyle gösterilir
  let user = player;
  try { user = await api.getUser(player.id); } catch { /* elimizdekiyle göster */ }
  const facts = joinParts([
    user.level ? `Seviye ${user.level}` : '', user.vip_level ? `VIP ${user.vip_level}` : '',
    user.country ? countryName(user.country) : '',
  ]);
  const sheet = openSheet(`
    <div class="gp-card">
      ${avatarImg(user, 'avatar-lg')}
      <div class="gp-info"><h2>${esc(user.display_name)}</h2><p>${esc(facts)}</p></div>
    </div>
    ${user.bio ? `<p class="gp-bio">${esc(user.bio)}</p>` : ''}
    ${isMe ? '' : `
    <div class="gp-actions">
      <button class="btn ${user.is_following ? 'btn-soft' : 'btn-primary'}" data-profile-follow>${followLabel(user.is_following)}</button>
      <a class="btn btn-soft" href="#/profile/${user.id}">Profili gör</a>
    </div>`}`, { className: 'sheet-dark gp-sheet' });
  // Arkadaşlık isteği = takip et; tekrar basınca geri alınır
  sheet.el.querySelector('[data-profile-follow]')?.addEventListener('click', async (event) => {
    const btn = event.currentTarget;
    btn.disabled = true;
    try {
      const result = await api.toggleFollow(user.id);
      const following = result?.is_following ?? !user.is_following;
      user = { ...user, is_following: following };
      btn.textContent = followLabel(following);
      btn.classList.toggle('btn-primary', !following);
      btn.classList.toggle('btn-soft', following);
      if (following) toast('Arkadaşlık isteği gönderildi', 'success');
    } catch (error) {
      toast(error.message || 'Olmadı, tekrar dene', 'error');
    } finally {
      btn.disabled = false;
    }
  });
}

// Oda / canlı yayın paylaşma paneli: linki kopyala, telefonun paylaş menüsü, arkadaşa özel mesajla gönder.
// Gönderilen mesaj düz yazıdır; sohbet ekranı içindeki linki tanıyıp "Katıl" kartı gösterir (share-link.js).
import { api } from './api.js';
import { APP_URL } from './config.js';
import { esc, icon, avatarImg, toast, openSheet } from './ui.js';
import { shareUrl } from './share-link.js';

// kind: 'live' | 'room'
export function openShareSheet({ kind, room }) {
  const url = shareUrl(APP_URL, kind, room.id);
  const text = kind === 'live'
    ? `🔴 ${room.host?.display_name || room.title} canlı yayında: ${room.title}`
    : `🎙 “${room.title}” odasına gel`;
  const sent = new Set();
  const sheet = openSheet(`
    <div class="sheet-body share-sheet">
      <h2 class="sheet-title">${kind === 'live' ? 'Yayını paylaş' : 'Odayı paylaş'}</h2>
      <div class="share-actions">
        <button class="btn btn-soft" data-share="copy">${icon('copy', 18)} Linki kopyala</button>
        ${navigator.share ? `<button class="btn btn-soft" data-share="native">${icon('share', 18)} Diğer uygulamalar</button>` : ''}
      </div>
      <b class="share-friends-title">Arkadaşlarına gönder</b>
      <ul class="share-friends"><li class="muted">Yükleniyor…</li></ul>
    </div>`, { className: 'sheet-dark' });
  const list = sheet.el.querySelector('.share-friends');

  api.listConversations().then((conversations) => {
    list.innerHTML = conversations.length ? conversations.map((c) => `
      <li>
        ${avatarImg(c.user, 'avatar-sm')}
        <span>${esc(c.user.display_name)}</span>
        <button class="btn btn-sm btn-primary" data-send="${c.id}">Gönder${c.message_price ? ` · 🪙 ${c.message_price}` : ''}</button>
      </li>`).join('') : '<li class="muted">Henüz sohbetin yok. Linki kopyalayıp gönderebilirsin.</li>';
  }).catch(() => { list.innerHTML = '<li class="muted">Sohbetler yüklenemedi.</li>'; });

  sheet.el.addEventListener('click', async (event) => {
    const action = event.target.closest('[data-share]')?.dataset.share;
    const sendBtn = event.target.closest('[data-send]');
    if (action === 'copy') {
      try {
        await navigator.clipboard.writeText(url);
        toast('Link kopyalandı', 'success');
      } catch {
        // Pano izni yoksa (http'de bazı tarayıcılar) linki göster, kullanıcı elle kopyalasın
        toast(url);
      }
    } else if (action === 'native') {
      navigator.share({ title: room.title, text, url }).catch(() => {});
    } else if (sendBtn) {
      const id = Number(sendBtn.dataset.send);
      if (sent.has(id)) return;
      sendBtn.disabled = true;
      try {
        await api.sendMessage(id, `${text}\n${url}`);
        sent.add(id);
        sendBtn.textContent = 'Gönderildi';
        sendBtn.classList.replace('btn-primary', 'btn-soft');
      } catch (error) {
        sendBtn.disabled = false;
        toast(error.message, 'error');
      }
    }
  });
  return sheet;
}

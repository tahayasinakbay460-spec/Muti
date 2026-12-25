// Birebir sohbet ekranı (#/chat/:id).
//   Üst: geri · kişi · 📞 sesli arama · 🎥 görüntülü arama · ⋯
//   Orta: mesajlar, Instagram düzeni: araya "Bugün 17:22" gibi tarih çizgisi girer, tek tek saatler sohbeti
//         sola çekince sağdan çıkar (js/chat-swipe.js). Son mesajım okunduysa altında "Görüldü" yazar.
//         Mesaja basılı tutunca: sabitle, kopyala, benden sil, geri al. Sabitlenenler üstte şerit.
//   Karşıdaki onaylı yayıncıysa yazma alanının üstünde mesaj ücreti / kalan ücretsiz mesaj görünür.
//   Alt: [🎁] [ Bir şey söyle… ] [🎤 / ➤] — kutu boşken mikrofon, yazınca gönder tuşu (WhatsApp gibi).
import { findAppLink } from '../share-link.js';
import { api, newIdempotencyKey } from '../api.js';
import { startOutgoingCall } from '../call.js';
import { onInbox, setOpenConversation, refreshUnread } from '../inbox.js';
import { attachThreadGestures } from '../chat-swipe.js';
import { clock, duration, needsSeparator, separatorLabel } from '../chat-format.js';
import { esc, icon, avatarImg, toast, openPhotoViewer, dealerBadge, formatCoins, openSheet } from '../ui.js';
import { choosePhoto } from '../photo-upload.js';
import { openGiftSheet } from './gift-sheet.js';

const VOICE_MAX_SECONDS = 60;
const CALL_LABELS = { voice: 'Sesli arama', video: 'Görüntülü arama' };

function bubbleBody(m) {
  if (m.kind === 'image') {
    // Fotoğraf token ister: önce yer tutucu çizilir, dosya api ile çekilip yerleştirilir (loadPhotos)
    return `<button class="chat-photo" data-photo="${esc(m.media_url)}" aria-label="Fotoğrafı aç"><span class="spinner"></span></button>`;
  }
  if (m.kind === 'voice') {
    return `
      <button class="voice-note" data-voice="${esc(m.media_url)}" aria-label="Sesli mesajı çal">
        <i class="voice-note-icon">${icon('play', 16)}</i>
        <span class="voice-note-bars"><span class="voice-note-progress"></span></span>
        <small>${duration(m.duration_seconds || 0)}</small>
      </button>`;
  }
  if (m.kind === 'gift' && m.gift) {
    return `<div class="gift-note"><i>${m.gift.emoji}</i><span><b>${esc(m.gift.name)}</b><small>x${m.quantity} · hediye ${m.from_me ? 'gönderdin' : 'gönderdi'}</small></span></div>`;
  }
  // Paylaşılan oda / yayın linki: altında "Katıl" kartı (bkz. share-sheet.js)
  const link = findAppLink(m.text);
  const card = link ? `<a class="chat-app-link" href="#/${link.kind}/${link.id}">${link.kind === 'live' ? '🔴 Canlı yayına katıl' : '🎙 Odaya katıl'}</a>` : '';
  return `<p>${esc(m.text)}</p>${card}`;
}

function messageHtml(m) {
  const time = clock(new Date(m.created_at));
  if (m.kind === 'call') {
    const label = CALL_LABELS[m.call_kind] || 'Arama';
    let text = `${label} · ${duration(m.duration_seconds || 0)}`;
    if (m.call_status === 'missed') text = `Cevapsız ${label.toLowerCase()}`;
    else if (m.call_status === 'declined') text = `${label} reddedildi`;
    return `<div class="msg-row is-center" data-id="${m.id}"><div class="call-note ${m.call_status !== 'ended' ? 'is-missed' : ''}">${icon(m.call_kind === 'video' ? 'video' : 'phone', 14)} ${esc(text)}</div><time class="msg-time">${time}</time></div>`;
  }
  // data-id: aynı mesaj hem POST cevabı hem de kanal üzerinden (diğer sekmeler için) gelebilir; iki kez basılmasın
  return `
    <div class="msg-row ${m.from_me ? 'is-mine' : ''}" data-id="${m.id}">
      <div class="bubble bubble-${m.kind} ${m.from_me ? 'is-mine' : ''}">${bubbleBody(m)}</div>
      <time class="msg-time">${time}</time>
    </div>`;
}

const UNSENDABLE = ['text', 'voice', 'image'];   // hediye ve arama geri alınamaz (backend ile aynı)
const PAGE = 50;

export async function renderChat(root, { params, query = {} }) {
  const conversation = await api.getConversation(params[0]);
  const { user } = conversation;
  let messages = conversation.messages;
  let hasOlder = messages.length >= PAGE;
  let pinned = conversation.pinned_messages;
  let lastAt = null;   // ekrandaki son mesajın zamanı (tarih çizgisi için)

  const withSeparator = (m) => {
    const at = new Date(m.created_at);
    const separator = needsSeparator(lastAt, at) ? `<div class="chat-date">${separatorLabel(at)}</div>` : '';
    lastAt = at;
    return separator + messageHtml(m);
  };

  root.innerHTML = `
    <div class="chat-screen">
      <header class="topbar topbar-solid">
        <a class="icon-btn" href="#/messages" data-back aria-label="Geri">${icon('chevron-left', 22)}</a>
        <a class="chat-peer" href="#/profile/${user.id}">
          ${avatarImg(user, 'avatar-sm')}
          <span><b>${esc(user.display_name)}${dealerBadge(user)}</b><small>${user.is_online ? 'Çevrimiçi' : 'Çevrimdışı'}</small></span>
        </a>
        <button class="icon-btn icon-btn-plain" data-action="call-voice" aria-label="Sesli ara">${icon('phone', 21)}</button>
        <button class="icon-btn icon-btn-plain" data-action="call-video" aria-label="Görüntülü ara">${icon('video', 22)}</button>
        <button class="icon-btn icon-btn-plain" data-action="chat-menu" aria-label="Seçenekler">${icon('more', 20)}</button>
      </header>
      <button class="chat-pinned" id="chat-pinned" data-action="pinned" hidden></button>
      <div class="chat-thread" id="thread"></div>
      <div class="chat-price" id="chat-price" hidden></div>
      <form class="chat-composer" id="composer">
        <button type="button" class="chat-composer-btn chat-composer-gift" data-action="gift" aria-label="Hediye gönder">🎁</button>
        <button type="button" class="chat-composer-btn chat-composer-photo" data-action="photo" aria-label="Fotoğraf gönder">${icon('image', 19)}</button>
        <input name="text" placeholder="Bir şey söyle…" autocomplete="off" maxlength="300" value="${esc(query.draft || '')}" />
        <button type="button" class="chat-composer-btn" data-action="record" aria-label="Sesli mesaj">${icon('mic', 20)}</button>
        <button type="submit" class="chat-composer-btn chat-composer-send" aria-label="Gönder" hidden>${icon('send', 18)}</button>
      </form>
      <div class="chat-recorder" id="recorder" hidden>
        <button type="button" class="chat-composer-btn" data-action="record-cancel" aria-label="Vazgeç">${icon('trash', 19)}</button>
        <span class="chat-recorder-dot"></span>
        <b id="record-time">0:00</b>
        <small>Kaydediliyor… en fazla ${VOICE_MAX_SECONDS} sn</small>
        <button type="button" class="chat-composer-btn chat-composer-send" data-action="record-send" aria-label="Gönder">${icon('send', 18)}</button>
      </div>
    </div>`;

  const thread = root.querySelector('#thread');
  const form = root.querySelector('#composer');
  const input = form.elements.text;
  const micButton = form.querySelector('[data-action="record"]');
  const sendButton = form.querySelector('.chat-composer-send');
  const scrollDown = () => { thread.scrollTop = thread.scrollHeight; };
  function paintThread() {
    lastAt = null;
    thread.innerHTML = messages.map(withSeparator).join('') || '<p class="chat-empty">İlk mesajı sen yaz 👋</p>';
  }
  paintThread();
  scrollDown();

  // Fotoğraflar ve sesli mesajlar token ister; bir kez indirilip tarayıcı içi adresle (blob:) gösterilir
  const mediaUrls = new Map();
  const mediaBlobUrl = async (source) => {
    if (!mediaUrls.has(source)) mediaUrls.set(source, URL.createObjectURL(await api.getMessageMedia(source)));
    return mediaUrls.get(source);
  };
  async function loadPhotos() {
    for (const holder of thread.querySelectorAll('[data-photo]:not([data-loaded])')) {
      holder.dataset.loaded = '1';
      try {
        holder.innerHTML = `<img src="${await mediaBlobUrl(holder.dataset.photo)}" alt="Fotoğraf" />`;
      } catch {
        holder.textContent = 'Fotoğraf açılamadı';
      }
    }
  }
  loadPhotos();

  // ── Görüldü ──
  // Sohbetteki son mesaj benimse ve karşı taraf okuduysa altında yalnızca "Görüldü" yazar.
  let readId = conversation.peer_read_message_id || 0;
  function paintRead() {
    thread.querySelector('.chat-seen')?.remove();
    const last = messages.at(-1);
    if (last?.from_me && last.id <= readId) thread.insertAdjacentHTML('beforeend', '<div class="chat-seen">Görüldü</div>');
  }
  paintRead();

  // ── Daha eski mesajlar, silme, sabitleme ──
  let loadingOlder = false;
  async function loadOlder() {
    if (loadingOlder || !hasOlder) return;
    loadingOlder = true;
    try {
      const { messages: older } = await api.getConversation(conversation.id, messages[0].id);
      hasOlder = older.length >= PAGE;
      const fromBottom = thread.scrollHeight - thread.scrollTop;
      messages = [...older, ...messages];
      paintThread();
      paintRead();
      loadPhotos();
      thread.scrollTop = thread.scrollHeight - fromBottom;   // okuduğu yer kaymasın
    } finally {
      loadingOlder = false;
    }
  }
  thread.addEventListener('scroll', () => { if (thread.scrollTop < 80) loadOlder().catch(() => {}); }, { passive: true });

  function removeMessage(id) {
    if (!messages.some((m) => m.id === id)) return;
    if (playing?.button.closest('[data-id]')?.dataset.id === String(id)) playing.audio.pause();
    messages = messages.filter((m) => m.id !== id);
    pinned = pinned.filter((m) => m.id !== id);
    const { scrollTop } = thread;
    paintThread();
    paintRead();
    paintPinned();
    loadPhotos();
    thread.scrollTop = scrollTop;
  }

  const pinnedEl = root.querySelector('#chat-pinned');
  function paintPinned() {
    pinnedEl.hidden = !pinned.length;
    if (pinned.length) {
      pinnedEl.innerHTML = `${icon('pin', 16)}<span><b>Sabitlenen mesaj${pinned.length > 1 ? ` · ${pinned.length}` : ''}</b><small>${esc(pinned[0].text)}</small></span>${icon('chevron-right', 16)}`;
    }
  }
  paintPinned();

  async function jumpTo(id) {
    while (hasOlder && !messages.some((m) => m.id === id)) await loadOlder();
    const row = thread.querySelector(`[data-id="${id}"]`);
    if (!row) return;
    row.scrollIntoView({ block: 'center' });
    row.classList.add('is-flash');
    setTimeout(() => row.classList.remove('is-flash'), 1200);
  }

  function openPinned() {
    if (pinned.length === 1) { jumpTo(pinned[0].id).catch((e) => toast(e.message, 'error')); return; }
    const sheet = openSheet(`<h2 class="sheet-title">Sabitlenen mesajlar</h2><div class="menu-list">
      ${pinned.map((m) => `<button data-jump="${m.id}">${icon('pin', 18)} <span class="menu-ellipsis">${esc(m.text)}</span></button>`).join('')}</div>`);
    sheet.el.addEventListener('click', (event) => {
      const item = event.target.closest('[data-jump]');
      if (!item) return;
      sheet.close();
      jumpTo(Number(item.dataset.jump)).catch((e) => toast(e.message, 'error'));
    });
  }

  function openMessageMenu(id) {
    const message = messages.find((m) => m.id === id);
    if (!message) return;
    const isPinned = pinned.some((m) => m.id === id);
    const canUnsend = message.from_me && UNSENDABLE.includes(message.kind);
    const sheet = openSheet(`<div class="menu-list message-menu">
      <p class="message-menu-time">${separatorLabel(new Date(message.created_at))}</p>
      ${message.kind === 'text' ? `<button data-do="copy">${icon('copy', 20)} Kopyala</button>` : ''}
      <button data-do="pin">${icon('pin', 20)} ${isPinned ? 'Sabitlemeyi kaldır' : 'Sabitle'}</button>
      <button data-do="me" class="is-danger">${icon('trash', 20)} Benden sil</button>
      ${canUnsend ? `<button data-do="everyone" class="is-danger">${icon('undo', 20)} <span>Mesajı geri al<small>İkinizin sohbetinden de silinir${pricing.price ? ', harcanan coin iade edilmez' : ''}</small></span></button>` : ''}
    </div>`);
    sheet.el.addEventListener('click', async (event) => {
      const action = event.target.closest('[data-do]')?.dataset.do;
      if (!action) return;
      sheet.close();
      try {
        if (action === 'copy') { await navigator.clipboard.writeText(message.text); toast('Kopyalandı'); }
        else if (action === 'pin') await api.pinMessage(conversation.id, id, !isPinned);
        else { await api.deleteMessage(conversation.id, id, action); removeMessage(id); }
      } catch (error) {
        toast(error.message || 'İşlem yapılamadı.', 'error');
      }
    });
  }
  const detachGestures = attachThreadGestures(thread, openMessageMenu);

  // ── Yayıncıya ücretli mesaj ──
  const priceEl = root.querySelector('#chat-price');
  const pricing = { price: conversation.message_price, freeLeft: conversation.free_messages_left };
  function paintPrice(isBroke = false) {
    priceEl.hidden = !pricing.price;
    priceEl.classList.toggle('is-empty', isBroke);
    if (isBroke) priceEl.innerHTML = `Coin bakiyen yetersiz · mesaj ${formatCoins(pricing.price)} coin <a href="#/wallet">Coin yükle</a>`;
    else if (pricing.freeLeft) priceEl.innerHTML = `Yayıncıya <b>${pricing.freeLeft}</b> ücretsiz mesajın kaldı, sonra mesaj başı ${formatCoins(pricing.price)} coin`;
    else priceEl.innerHTML = `<span class="coin coin-sm"></span> Yayıncıya mesaj ${formatCoins(pricing.price)} coin`;
  }
  paintPrice();

  // Gönderilen mesajın cevabı: baloncuk + kalan ücretsiz hak
  function onSent(message) {
    pricing.freeLeft = message.free_messages_left;
    paintPrice();
    appendMessage(message);
  }
  function onSendError(error) {
    if (error.code === 'insufficient_balance') paintPrice(true);
    toast(error.code === 'insufficient_balance' ? 'Coin bakiyen yetersiz.' : error.message, 'error');
  }

  const appendMessage = (message) => {
    if (messages.some((m) => m.id === message.id)) return;
    messages.push(message);
    thread.querySelector('.chat-empty')?.remove();
    thread.querySelector('.chat-seen')?.remove();
    thread.insertAdjacentHTML('beforeend', withSeparator(message));
    paintRead();
    scrollDown();
    if (message.kind === 'image') loadPhotos().then(scrollDown);
  };

  // Yazı varken gönder, yokken mikrofon tuşu görünür
  const syncButtons = () => {
    const hasText = Boolean(input.value.trim());
    sendButton.hidden = !hasText;
    micButton.hidden = hasText;
  };
  input.addEventListener('input', syncButtons);
  syncButtons();   // hazır yazı (?draft=) geldiyse gönder tuşu görünsün

  // Fotoğraf: profil/anı ile aynı akış (izin paneli → galeri/kamera → küçült), sonra mesaj olarak gider.
  // Gönderilirken tuş kilitlenir: iki kez basılıp aynı fotoğraf iki kez gitmesin.
  async function sendPhoto(button) {
    if (button?.disabled) return;
    try {
      const blob = await choosePhoto('chat');
      if (!blob) return;
      if (button) button.disabled = true;
      onSent(await api.sendConversationImage(conversation.id, blob));
    } catch (error) {
      onSendError(error);
    } finally {
      if (button) button.disabled = false;
    }
  }

  // Fotoğrafa dokununca tam ekran
  function openPhoto(src) {
    openPhotoViewer(src);   // yakınlaştırılabilir tam ekran (ui.js)
  }

  // Bu sohbet açıkken gelen mesaj anında görünür ve okundu sayılır (bildirim çıkmaz)
  setOpenConversation(conversation.id);
  refreshUnread();
  const stopListening = onInbox('message:new', ({ conversation_id: conversationId, message }) => {
    if (conversationId !== conversation.id) return;
    appendMessage(message);
    if (!message.from_me) api.markConversationRead(conversation.id).catch(() => {});
  });

  const stopReadListening = onInbox('message:read', ({ conversation_id: conversationId, message_id: messageId }) => {
    if (conversationId !== conversation.id) return;
    readId = messageId;
    paintRead();
    scrollDown();
  });
  const stopDeleteListening = onInbox('message:deleted', ({ conversation_id: conversationId, message_id: messageId }) => {
    if (conversationId === conversation.id) removeMessage(messageId);
  });
  const stopPinListening = onInbox('message:pinned', ({ conversation_id: conversationId, pinned: list }) => {
    if (conversationId !== conversation.id) return;
    pinned = list;
    paintPinned();
  });

  // Gönderilemeyen yazı aynı haliyle yeniden denenirse aynı anahtar kullanılır: ilk istek aslında sunucuya
  // ulaşmışsa mesaj iki kez gitmez, ücret iki kez kesilmez.
  let failed = null;   // { text, key }
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    syncButtons();
    const key = failed?.text === text ? failed.key : newIdempotencyKey();
    try {
      // Karşı tarafın cevabı kişiye özel kanaldan (`message:new`) gelir
      onSent(await api.sendMessage(conversation.id, text, key));
      failed = null;
    } catch (error) {
      failed = { text, key };
      input.value = text;
      syncButtons();
      onSendError(error);
    }
  });

  // ── Hediye ──
  let gifts = null;
  async function openGifts() {
    try {
      const [list, me] = await Promise.all([gifts || api.listGifts(), api.getMe()]);
      gifts = list;
      openGiftSheet({
        gifts, balance: me.coin_balance, receivers: [user],
        async send({ giftId, quantity }) {
          const result = await api.sendConversationGift(conversation.id, giftId, quantity);
          if (result.message) appendMessage(result.message);
          return { ...result, closeSheet: true };
        },
      });
    } catch (error) {
      toast(error.message, 'error');
    }
  }

  // ── Sesli mesaj kaydı ──
  // Dokun: kayıt başlar; gönder tuşu: biter ve gider; çöp kutusu: vazgeç. 60 sn dolunca kendiliğinden gider.
  const recorderBar = root.querySelector('#recorder');
  let recording = null;   // { recorder, stream, chunks, startedAt, timer, cancelled }

  async function startRecording() {
    if (recording) return;
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      toast('Bu tarayıcı ses kaydını desteklemiyor.', 'error');
      return;
    }
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch {
      toast('Mikrofon izni verilmedi.', 'error');
      return;
    }
    // Sunucunun kabul ettiği türlerden tarayıcının desteklediği ilki (Safari mp4 üretir)
    const mimeType = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4']
      .find((type) => MediaRecorder.isTypeSupported?.(type));
    const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    recording = { recorder, stream, chunks: [], startedAt: Date.now(), cancelled: false };
    recorder.addEventListener('dataavailable', (event) => { if (event.data.size) recording?.chunks.push(event.data); });
    recorder.addEventListener('stop', finishRecording);
    recorder.start();
    form.hidden = true;
    recorderBar.hidden = false;
    const timeEl = recorderBar.querySelector('#record-time');
    recording.timer = setInterval(() => {
      const seconds = Math.floor((Date.now() - recording.startedAt) / 1000);
      timeEl.textContent = duration(seconds);
      if (seconds >= VOICE_MAX_SECONDS) stopRecording(false);
    }, 250);
  }

  function stopRecording(cancel) {
    if (!recording || recording.recorder.state === 'inactive') return;
    recording.cancelled = cancel;
    recording.recorder.stop();
  }

  async function finishRecording() {
    const { stream, chunks, startedAt, timer, cancelled, recorder } = recording;
    recording = null;
    clearInterval(timer);
    stream.getTracks().forEach((track) => track.stop());
    recorderBar.hidden = true;
    form.hidden = false;
    const seconds = Math.min(VOICE_MAX_SECONDS, Math.round((Date.now() - startedAt) / 1000));
    if (cancelled) return;
    if (seconds < 1) { toast('Kayıt çok kısa.'); return; }
    const blob = new Blob(chunks, { type: (recorder.mimeType || 'audio/webm').split(';')[0] });
    try {
      onSent(await api.sendVoiceMessage(conversation.id, blob, seconds));
    } catch (error) {
      onSendError(error);
    }
  }

  // ── Sesli mesaj çalma ──
  let playing = null;   // { audio, button }

  async function toggleVoice(button) {
    if (playing?.button === button) {
      if (playing.audio.paused) playing.audio.play(); else playing.audio.pause();
      return;
    }
    playing?.audio.pause();
    const source = button.dataset.voice;
    let url;
    try {
      url = await mediaBlobUrl(source);
    } catch (error) {
      toast(error.message, 'error');
      return;
    }
    const audio = new Audio(url);
    const iconEl = button.querySelector('.voice-note-icon');
    const progress = button.querySelector('.voice-note-progress');
    audio.addEventListener('play', () => { iconEl.innerHTML = icon('pause', 16); });
    audio.addEventListener('pause', () => { iconEl.innerHTML = icon('play', 16); });
    audio.addEventListener('timeupdate', () => {
      if (Number.isFinite(audio.duration)) progress.style.width = `${(audio.currentTime / audio.duration) * 100}%`;
    });
    audio.addEventListener('ended', () => { progress.style.width = '0%'; playing = null; });
    playing = { audio, button };
    audio.play().catch(() => toast('Ses çalınamadı.', 'error'));
  }

  root.addEventListener('click', (event) => {
    const action = event.target.closest('[data-action]')?.dataset.action;
    const voice = event.target.closest('[data-voice]');
    const photo = event.target.closest('[data-photo] img');
    if (voice) toggleVoice(voice);
    else if (photo) openPhoto(photo.src);
    else if (action === 'photo') sendPhoto(event.target.closest('[data-action]'));
    else if (action === 'chat-menu') import('./messages.js').then(({ openPeerMenu }) => openPeerMenu(user, conversation, () => { location.hash = '#/messages'; }));
    else if (action === 'pinned') openPinned();
    else if (action === 'call-voice') startOutgoingCall(user, 'voice');
    else if (action === 'call-video') startOutgoingCall(user, 'video');
    else if (action === 'gift') openGifts();
    else if (action === 'record') startRecording();
    else if (action === 'record-send') stopRecording(false);
    else if (action === 'record-cancel') stopRecording(true);
  });

  return () => {
    stopListening();
    stopReadListening();
    stopDeleteListening();
    stopPinListening();
    detachGestures();
    setOpenConversation(null);
    stopRecording(true);
    playing?.audio.pause();
    mediaUrls.forEach((url) => URL.revokeObjectURL(url));
  };
}

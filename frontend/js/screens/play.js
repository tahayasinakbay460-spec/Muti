// Hızlı oyun ekranı (#/play/:oyun): lobi → rakip aranıyor → maç → sonuç.
// Bütün haberleşme kişiye özel kanaldan (/ws/me, bkz. js/inbox.js): `play:queue`, `play:move`...
// Kuralları ve kazananı sunucu belirler (backend realtime/play.py); burası yalnızca çizer ve hamleyi iletir.
import { api } from '../api.js';
import { onInbox, sendInbox } from '../inbox.js';
import { esc, icon, avatarImg, toast, goBack, openSheet, closeAllSheets } from '../ui.js';
import { GAME_VIEWS } from '../games/views.js';
import { createMatchVoice } from '../play-voice.js';

const REASON_TEXT = { forfeit: 'hükmen', win: '', draw: '', mars: 'MARS!' };
// Botun zorluğu (sunucu oyuncunun puanına göre seçer)
const BOT_LEVEL_TEXT = { easy: 'Kolay', normal: 'Orta', hard: 'Zor' };

export async function renderPlay(root, { params }) {
  const game = params[0];
  const view = GAME_VIEWS[game];
  if (!view) {
    location.hash = '#/home';
    return () => {};
  }
  const [me, games] = await Promise.all([api.getMe(), api.listGames()]);
  let info = games.find((g) => g.game === game);
  // Maçta rakiple sesli sohbet (yalnızca iki insan oyuncu varken)
  const voice = createMatchVoice({ meId: me.id, onChange: () => paintVoice() });
  let phase = 'lobby';           // lobby | searching | playing | finished
  let match = null;
  let searchStart = 0;
  let lastMode = 'human';        // son seçilen rakip türü: "Tekrar oyna" aynısıyla başlar
  let timer = null;
  let disposed = false;
  // Maç içi mesajlar (yalnızca iki insan oyuncu): liste, okunmamış sayısı, kartların üstündeki balonlar
  let chat = [];
  let unread = 0;
  let chatPanel = null;
  const bubbles = {};             // koltuk → { text, until }
  // Yatay kip (tavla): tercih hatırlanır
  let landscape = readLandscape();

  root.innerHTML = `
    <div class="play-screen">
      <header class="play-top">
        <button class="icon-btn icon-btn-glass" data-action="back" aria-label="Geri">${icon('chevron-left', 22)}</button>
        <h1>${view.icon} ${esc(info.title)}</h1>
        ${view.landscape ? `<button class="play-rotate" data-action="rotate" hidden aria-label="Yan çevir">
          <span>📱</span><b id="rotate-label">Yan çevir</b></button>` : ''}
        <span class="play-rating" id="my-rating"></span>
      </header>
      <main class="play-main" id="play-main"></main>
    </div>`;
  const mainEl = root.querySelector('#play-main');
  const ratingEl = root.querySelector('#my-rating');
  const screenEl = root.querySelector('.play-screen');
  const rotateBtn = root.querySelector('[data-action="rotate"]');

  const send = (event, payload = {}) => sendInbox(event, payload);
  const paintRating = () => { ratingEl.textContent = `🏅 ${info.stats.rating}`; };
  paintRating();

  // ── Lobi ────────────────────────────────────────────────────────────────
  async function renderLobby() {
    phase = 'lobby';
    applyLandscape();
    const s = info.stats;
    mainEl.innerHTML = `
      <section class="play-lobby">
        <div class="play-hero art-${esc(game)}"><i>${view.icon}</i></div>
        <p class="play-hint">${esc(view.hint)}</p>
        <div class="play-stats">
          <span><b>${s.played}</b>Oyun</span><span><b>${s.wins}</b>Galibiyet</span>
          <span><b>${s.played ? Math.round((s.wins / s.played) * 100) : 0}%</b>Kazanma</span>
        </div>
        <div class="play-modes">
          <button class="play-mode is-human" data-action="queue" data-mode="human">
            <i>👥</i><b>Oyuncuyla oyna</b><small>${info.searching ? `${info.searching} kişi rakip arıyor` : 'Gerçek bir rakip bulunur'}</small></button>
          <button class="play-mode is-bot" data-action="queue" data-mode="bot">
            <i>🤖</i><b>Botla oyna</b><small>Beklemeden hemen başla</small></button>
        </div>
        <small class="play-note">Oyunlar ücretsiz. Bota karşı maç puanını değiştirmez.</small>
        <h2 class="play-sub">Sıralama</h2>
        <ol class="play-board" id="leaders"><li class="play-empty">Yükleniyor…</li></ol>
      </section>`;
    try {
      const leaders = await api.gameLeaderboard(game);
      if (disposed || phase !== 'lobby') return;
      mainEl.querySelector('#leaders').innerHTML = leaders.slice(0, 20).map((l) => `
        <li class="${l.user.id === me.id ? 'is-me' : ''}"><em>${l.rank}</em>${avatarImg(l.user, 'avatar-sm')}
          <span>${esc(l.user.display_name)}<small>${l.wins} galibiyet · ${l.played} oyun</small></span><b>${l.rating}</b></li>`).join('')
        || '<li class="play-empty">Henüz kimse oynamadı. İlk sen ol!</li>';
    } catch { /* sıralama gelmese de oyun oynanır */ }
  }

  // ── Rakip aranıyor ──────────────────────────────────────────────────────
  function renderSearching(mode = 'human') {
    phase = 'searching';
    applyLandscape();
    const bot = mode === 'bot';
    mainEl.innerHTML = `
      <section class="play-search">
        <div class="play-radar">${avatarImg(me, 'avatar-xl')}<span></span><span></span></div>
        <h2>${bot ? 'Bot hazırlanıyor…' : 'Oyuncu aranıyor…'}</h2>
        ${bot ? '' : `<p class="play-clock" id="search-clock">0 sn</p>
        <small class="play-note">Seviyene yakın biri aranıyor. Rakip gelene kadar bekleyebilirsin.</small>
        <div class="play-search-actions">
          <button class="play-mode is-bot is-small" data-action="queue" data-mode="bot"><i>🤖</i><b>Beklemeden botla oyna</b></button>
          <button class="btn btn-soft" data-action="cancel">Vazgeç</button>
        </div>`}
      </section>`;
  }

  // Büyük, renkli onay paneli (yanlışlıkla çıkma / pes etme olmasın)
  function confirmSheet({ icon: emoji, title, text, stay, leave, onLeave }) {
    const sheet = openSheet(`
      <div class="play-confirm">
        <i class="play-confirm-icon">${emoji}</i>
        <h3>${title}</h3>
        <p>${text}</p>
        <button class="play-confirm-btn is-stay" data-close>${stay}</button>
        <button class="play-confirm-btn is-leave" data-confirm-leave>${leave}</button>
      </div>`, { className: 'play-confirm-sheet' });
    sheet.el.querySelector('[data-confirm-leave]').addEventListener('click', () => {
      sheet.close();
      onLeave();
    });
  }

  // ── Maç ─────────────────────────────────────────────────────────────────
  function playerCard(player, seat) {
    const active = match.status === 'playing' && match.to_move.includes(seat);
    const won = match.status === 'finished' && match.winner === seat;
    const isMe = seat === match.me;
    return `
      <div class="play-player ${isMe ? 'is-me' : ''} ${active ? 'is-turn' : ''} ${won ? 'is-winner' : ''} seat-${seat + 1}">
        ${avatarImg(player, 'avatar-md')}
        <b>${esc(isMe ? 'Sen' : player.display_name)}${player.is_bot ? ` <em class="play-bot">BOT${BOT_LEVEL_TEXT[player.level] ? ` · ${BOT_LEVEL_TEXT[player.level]}` : ''}</em>` : ''}</b>
        <span class="play-timer" data-seat="${seat}"><i></i></span>
        ${bubbles[seat] && bubbles[seat].until > Date.now() ? `<span class="play-bubble">${esc(bubbles[seat].text)}</span>` : ''}
      </div>`;
  }

  const vsHuman = () => match && !match.players.some((p) => p.is_bot);

  function paintPlayers() {
    const el = mainEl.querySelector('.play-players');
    if (!el || !match) return;
    const players = match.players.map(playerCard);
    el.innerHTML = `${players[match.me]}<span class="play-vs">VS</span>${players[1 - match.me]}`;
  }

  function statusText() {
    if (match.status === 'finished') return '';
    const myTurn = match.to_move.includes(match.me);
    if (view.statusText) return view.statusText(match);
    if (game === 'connect4') return myTurn ? '<b>Sıra sende!</b> Bir sütuna dokun.' : 'Rakibin hamlesi bekleniyor…';
    return '';
  }

  function renderMatch() {
    phase = match.status === 'finished' ? 'finished' : 'playing';
    const canMove = match.status === 'playing' && match.to_move.includes(match.me);
    const players = match.players.map(playerCard);
    mainEl.innerHTML = `
      <section class="play-match">
        <div class="play-players">${players[match.me]}<span class="play-vs">VS</span>${players[1 - match.me]}</div>
        <div class="play-voice" id="play-voice">${voiceHtml()}</div>
        <p class="play-status">${statusText()}</p>
        <div class="play-arena">${view.render(match, { canMove })}</div>
        ${match.status === 'playing' ? '<button class="play-resign" data-action="resign">🏳️ Pes et</button>' : ''}
        ${match.status === 'finished' ? resultHtml() : ''}
      </section>`;
    view.afterRender?.(mainEl, match);
    applyLandscape();
  }

  // Sesli sohbet şeridi: kapalı → "Sesli sohbet", bekliyor, bağlanıyor, açık (mikrofon / hoparlör / kapat)
  function voiceHtml() {
    if (!vsHuman()) return '';
    const chatBtn = `<button class="play-voice-btn play-chat-btn" data-action="chat">💬 Mesaj${unread ? ` <em>${unread}</em>` : ''}</button>`;
    return chatBtn + voiceButtons();
  }

  function voiceButtons() {
    const v = voice.state;
    if (v.status === 'live') {
      return `
        <button class="play-voice-btn ${v.mic ? 'is-on' : ''}" data-voice="mic">${v.mic ? '🎙️ Mikrofon açık' : '🔇 Mikrofon kapalı'}</button>
        <button class="play-voice-btn ${v.speaker ? 'is-on' : ''}" data-voice="speaker">${v.speaker ? '🔊 Hoparlör' : '🔈 Ses kapalı'}</button>
        <button class="play-voice-btn is-end" data-voice="leave" aria-label="Sesli sohbeti kapat">✕</button>`;
    }
    if (v.status === 'waiting') return '<span class="play-voice-note">🎤 Rakibin katılması bekleniyor…</span><button class="play-voice-btn" data-voice="leave">Vazgeç</button>';
    if (v.status === 'connecting') return '<span class="play-voice-note">🎤 Bağlanıyor…</span>';
    if (match.status !== 'playing') return '';
    return v.invited
      ? '<button class="play-voice-btn is-invite" data-voice="join">🎤 Rakip konuşmak istiyor · Katıl</button>'
      : '<button class="play-voice-btn" data-voice="join">🎤 Sesli sohbet</button>';
  }

  function paintVoice() {
    const el = mainEl.querySelector('#play-voice');
    if (el) el.innerHTML = voiceHtml();
  }

  function resultHtml() {
    const won = match.winner === match.me;
    const draw = match.winner === null || match.winner === undefined;
    const change = match.ratings?.[String(me.id)];
    const delta = change ? change.after - change.before : 0;
    const vsBot = match.players.some((p) => p.is_bot);
    const title = draw ? 'Berabere' : won ? 'Kazandın!' : 'Kaybettin';
    const reason = REASON_TEXT[match.reason] ? ` (${REASON_TEXT[match.reason]})` : '';
    const confetti = won ? `<div class="play-confetti">${Array.from({ length: 24 }, (_, i) => `<span style="--x:${(i * 37) % 100}%;--d:${(i % 6) * 90}ms;--h:${(i * 47) % 360}"></span>`).join('')}</div>` : '';
    return `
      <div class="play-result ${won ? 'is-win' : draw ? 'is-draw' : 'is-loss'}">
        ${confetti}
        <div class="play-result-card">
          <i>${draw ? '🤝' : won ? '🏆' : '😔'}</i>
          <h2>${title}${reason}</h2>
          ${change ? `<p class="play-delta">${vsBot ? 'Bota karşı maç puanı değiştirmez' : `${delta > 0 ? '+' : ''}${delta} puan`} · 🏅 ${change.after}</p>` : ''}
          <div class="play-result-actions">
            <button class="btn btn-primary" data-action="queue" data-mode="${lastMode}">Tekrar oyna</button>
            <button class="btn btn-soft" data-action="lobby">Lobi</button>
          </div>
        </div>
      </div>`;
  }

  // ── Maç içi mesaj ───────────────────────────────────────────────────────
  const QUICK = ['İyi oyunlar 👋', 'Güzel zar! 🎲', 'Hadi bakalım 😄', 'Şanslısın 😅', 'Tebrikler 👏', 'Bir dakika ⏳', '😂', '🔥'];

  function chatListHtml() {
    if (!chat.length) return '<p class="play-chat-empty">Henüz mesaj yok. Bir selam ver 👋</p>';
    return chat.map((m) => `<p class="play-chat-msg ${m.from === me.id ? 'is-me' : ''}">${esc(m.text)}</p>`).join('');
  }

  function openChat() {
    unread = 0;
    paintVoice();
    const sheet = openSheet(`
      <div class="play-chat">
        <h3>💬 Mesajlar</h3>
        <div class="play-chat-list" id="play-chat-list">${chatListHtml()}</div>
        <div class="play-chat-quick">${QUICK.map((q) => `<button data-quick="${esc(q)}">${esc(q)}</button>`).join('')}</div>
        <form class="play-chat-form" id="play-chat-form">
          <input name="text" maxlength="120" autocomplete="off" placeholder="Mesaj yaz…" />
          <button class="btn btn-primary" type="submit">Gönder</button>
        </form>
      </div>`, { className: 'play-chat-sheet', onClose: () => { chatPanel = null; } });
    chatPanel = sheet;
    const list = sheet.el.querySelector('#play-chat-list');
    list.scrollTop = list.scrollHeight;
    sheet.el.addEventListener('click', (event) => {
      const quick = event.target.closest('[data-quick]');
      if (quick) sendChat(quick.dataset.quick);
    });
    sheet.el.querySelector('#play-chat-form').addEventListener('submit', (event) => {
      event.preventDefault();
      const input = event.target.elements.text;
      if (sendChat(input.value)) input.value = '';
    });
  }

  function sendChat(text) {
    const clean = String(text || '').trim();
    if (!clean) return false;
    send('play:chat', { text: clean.slice(0, 120) });
    return true;
  }

  function onChatMessage(message) {
    chat = [...chat, message].slice(-30);
    const seat = match?.players.findIndex((p) => p.id === message.from);
    if (seat >= 0) {
      // Kartın üstünde 4 sn balon
      bubbles[seat] = { text: message.text, until: Date.now() + 4000 };
      paintPlayers();
      setTimeout(() => { if (!disposed) paintPlayers(); }, 4100);
    }
    if (chatPanel) {
      const list = chatPanel.el.querySelector('#play-chat-list');
      list.innerHTML = chatListHtml();
      list.scrollTop = list.scrollHeight;
    } else if (message.from !== me.id) {
      unread += 1;
      paintVoice();
    }
  }

  // ── Yatay kip ───────────────────────────────────────────────────────────
  // Android'de tam ekran + ekranı yana kilitleme denenir (gerçekten döner). Olmazsa (iPhone, otomatik
  // döndürme kapalı) oyun ekranı CSS ile 90° çevrilir; kullanıcı telefonu yan tutar. Paneller ve
  // uyarılar da çevrilmiş ekranın içine taşınır ki onlar da yan dursun.
  function readLandscape() {
    try { return localStorage.getItem('muti_play_landscape') === 'on'; } catch { return false; }
  }

  const layers = ['overlay-root', 'toast-root'].map((id) => document.getElementById(id)).filter(Boolean);
  const homes = layers.map((el) => ({ el, parent: el.parentNode, next: el.nextSibling }));

  function applyLandscape() {
    const active = landscape && view.landscape && (phase === 'playing' || phase === 'finished');
    const mode = !active ? 'off' : window.innerWidth > window.innerHeight ? 'native' : 'rotated';
    screenEl.classList.toggle('is-landscape', active);
    screenEl.classList.toggle('is-rotated', mode === 'rotated');
    if (rotateBtn) {
      rotateBtn.hidden = !view.landscape || !(phase === 'playing' || phase === 'finished');
      rotateBtn.classList.toggle('is-on', active);
      rotateBtn.querySelector('#rotate-label').textContent = active ? 'Dik çevir' : 'Yan çevir';
    }
    if (active) layers.forEach((el) => { if (el.parentNode !== screenEl) screenEl.append(el); });
    else restoreLayers();
    view.setLandscape?.(mode);
  }

  function restoreLayers() {
    [...homes].reverse().forEach(({ el, parent, next }) => {
      if (el.parentNode === parent) return;
      if (next && next.parentNode === parent) parent.insertBefore(el, next);
      else parent.append(el);
    });
  }

  async function toggleLandscape() {
    landscape = !landscape;
    try { localStorage.setItem('muti_play_landscape', landscape ? 'on' : 'off'); } catch { /* bu oturumluk */ }
    if (landscape) {
      try {
        await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' });
        await screen.orientation?.lock?.('landscape');
      } catch { /* desteklenmiyor: ekranı CSS ile çeviririz */ }
    } else {
      leaveFullscreen();
    }
    applyLandscape();
  }

  function leaveFullscreen() {
    try { screen.orientation?.unlock?.(); } catch { /* yok */ }
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
  }

  const onResize = () => applyLandscape();
  window.addEventListener('resize', onResize);

  // Süre çubukları ve arama sayacı (saniyede birkaç kez)
  function tick() {
    if (phase === 'searching') {
      const seconds = Math.floor((Date.now() - searchStart) / 1000);
      const clock = mainEl.querySelector('#search-clock');
      if (clock) clock.textContent = `${seconds} sn`;
    } else if (phase === 'playing' && match?.deadline) {
      const left = Math.max(0, new Date(match.deadline) - Date.now()) / 1000;
      const ratio = Math.min(1, left / match.move_seconds);
      mainEl.querySelectorAll('.play-timer').forEach((el) => {
        const active = match.to_move.includes(Number(el.dataset.seat));
        el.style.setProperty('--left', active ? ratio : 0);
        el.classList.toggle('is-low', active && left < 6);
      });
    }
  }

  // ── Sunucudan gelenler ──────────────────────────────────────────────────
  const offs = [
    onInbox('play:queued', (payload) => {
      if (payload.game !== game) return;
      if (phase !== 'searching') {
        searchStart = Date.now();
        renderSearching();
      }
    }),
    onInbox('play:state', (state) => {
      if (state.game !== game) {
        // Başka oyunda süren maçı var: o oyunun ekranına geç
        if (state.status === 'playing') location.hash = `#/play/${state.game}`;
        return;
      }
      const previous = match;
      // Yeni maça geçildi: önceki maçın sesli sohbeti kapanır
      if (previous && previous.match_id !== state.match_id && voice.state.status !== 'off') voice.leave();
      if (!previous || previous.match_id !== state.match_id) {
        chat = state.chat || [];
        unread = 0;
        Object.keys(bubbles).forEach((k) => delete bubbles[k]);
      }
      match = state;
      const last = state.state?.last;
      const newLast = last && JSON.stringify(last) !== JSON.stringify(previous?.state?.last);
      if (newLast && last.auto) {
        // Süre doldu, tur oyuncunun yerine oynandı (üst üste birkaç kez olursa hükmen kaybeder)
        toast(last.seat === state.me ? 'Süren doldu, hamlen otomatik oynandı' : 'Rakibin süresi doldu, hamlesi otomatik oynandı');
      } else if (newLast && last.passed) {
        toast(last.seat === state.me ? `Zar ${last.rolled.join('-')}: oynanacak hamle yok, sıra geçti` : 'Rakibin oynayacak hamlesi yok, sıra sende');
      }
      const blocked = state.state?.blocked;
      if (blocked !== null && blocked !== undefined && blocked !== previous?.state?.blocked) {
        // Hiçbir zarla oynanamıyor (ör. kırık pul ve bütün kapılar kapalı): zar atılmadan sıra geçti
        toast(blocked === state.me ? 'Kırık pulun girecek kapı yok, zar atmadan sıra geçti' : 'Rakibin girecek kapısı yok, sıra yine sende');
      }
      if (state.status === 'finished' && previous?.status !== 'finished') {
        // İstatistik değişti; lobiye dönünce güncel görünsün
        const change = state.ratings?.[String(me.id)];
        if (change) info = { ...info, stats: { ...info.stats, rating: change.after, played: info.stats.played + 1,
          wins: info.stats.wins + (change.outcome === 'win' ? 1 : 0) } };
        paintRating();
      }
      renderMatch();
      tick();
    }),
    onInbox('play:cancelled', () => { if (phase === 'searching') renderLobby(); }),
    onInbox('play:idle', () => { if (phase === 'searching' || phase === 'playing') renderLobby(); }),
    onInbox('play:chat', ({ match_id: matchId, message }) => {
      if (match?.match_id === matchId) onChatMessage(message);
    }),
    onInbox('play:error', ({ detail }) => {
      toast(detail, 'error');
      // Reddedilen hamlenin tahtadaki izi silinsin (ör. sürüklenip bırakılan pul yerine dönsün)
      if (view.onError && match && phase === 'playing') {
        view.onError();
        renderMatch();
      }
    }),
    // Bağlantı koptu ve geri geldi: kaçırdıklarımızı iste
    onInbox('connection:reopened', () => send('play:resume')),
  ];

  // ── Dokunmalar ──────────────────────────────────────────────────────────
  root.addEventListener('click', (event) => {
    const voiceAction = event.target.closest('[data-voice]')?.dataset.voice;
    if (voiceAction) {
      if (voiceAction === 'join') voice.join();
      else if (voiceAction === 'leave') voice.leave();
      else if (voiceAction === 'mic') voice.toggleMic();
      else if (voiceAction === 'speaker') voice.toggleSpeaker();
      return;
    }
    // Kendi dokunma mantığı olan oyunlar (tavla: pul seç → hedefe dokun, geri al, tamam)
    if (view.handle && phase === 'playing' && match
      && view.handle(event, match, { send: (move) => send('play:move', { move }), rerender: renderMatch })) return;
    const move = event.target.closest('[data-move]');
    if (move && !move.disabled && phase === 'playing') {
      const value = game === 'connect4' ? Number(move.dataset.move) : move.dataset.move;
      send('play:move', { move: value });
      // Hemen tepki: ikinci dokunuşu engelle (cevap birkaç ms içinde gelir)
      mainEl.querySelectorAll('[data-move]').forEach((b) => { b.disabled = true; });
      return;
    }
    const action = event.target.closest('[data-action]')?.dataset.action;
    if (action === 'chat') {
      openChat();
      return;
    }
    if (action === 'rotate') {
      toggleLandscape();
      return;
    }
    if (action === 'back') {
      if (phase === 'playing') {
        // Maçtayken geri tuşu doğrudan çıkarmaz: sorulur
        confirmSheet({
          icon: '🚪', title: 'Maçtan çıkmak mı istiyorsun?', text: 'Çıkarsan maçı hükmen kaybedersin.',
          stay: '▶ Oyuna devam et', leave: 'Pes et ve çık',
          onLeave: () => { send('play:leave'); goBack('#/home'); },
        });
        return;
      }
      if (phase === 'searching') send('play:cancel');
      goBack('#/home');
    } else if (action === 'queue') {
      voice.leave();
      lastMode = event.target.closest('[data-action]').dataset.mode === 'bot' ? 'bot' : 'human';
      send('play:queue', { game, mode: lastMode });
      searchStart = Date.now();
      renderSearching(lastMode);
    } else if (action === 'cancel') {
      send('play:cancel');
      renderLobby();
    } else if (action === 'lobby') {
      voice.leave();
      match = null;
      renderLobby();
    } else if (action === 'resign') {
      confirmSheet({
        icon: '🏳️', title: 'Pes etmek istiyor musun?', text: 'Maç rakibine yazılır.',
        stay: '💪 Vazgeç, oynamaya devam', leave: 'Pes et',
        onLeave: () => send('play:leave'),
      });
    }
  });

  // Sürükle-bırak gibi kendi dokunma dinleyicisi olan oyunlar (tavla)
  const detach = view.attach?.(root, {
    getMatch: () => (phase === 'playing' ? match : null),
    send: (move) => send('play:move', { move }),
  });

  renderLobby();
  // Süren maç ya da arama varsa (uygulama kapanıp açıldı) kaldığı yerden devam
  send('play:resume');
  timer = setInterval(tick, 250);

  return () => {
    disposed = true;
    clearInterval(timer);
    offs.forEach((off) => off());
    voice.dispose();
    closeAllSheets();
    window.removeEventListener('resize', onResize);
    restoreLayers();
    if (landscape) leaveFullscreen();
    detach?.();
    // Arama sürüyorsa bırak; süren maç sunucuda devam eder (geri dönünce resume ile açılır)
    if (phase === 'searching') send('play:cancel');
  };
}

// Hızlı oyun ekranı (#/play/:oyun): lobi → rakip aranıyor → maç → sonuç.
// Bütün haberleşme kişiye özel kanaldan (/ws/me, bkz. js/inbox.js): `play:queue`, `play:move`...
// Kuralları ve kazananı sunucu belirler (backend realtime/play.py); burası yalnızca çizer ve hamleyi iletir.
import { api } from '../api.js';
import { onInbox, sendInbox } from '../inbox.js';
import { esc, icon, avatarImg, toast, goBack, openSheet, closeAllSheets, formatCount } from '../ui.js';
import { GAME_VIEWS } from '../games/views.js';
import { createMatchVoice } from '../play-voice.js';
import { openPlayerSheet } from '../games/player-sheet.js';
import { setHtml, LOW_SECONDS, clockHtml } from '../games/table-kit.js';
import { GAME_RULES } from '../games/rules-text.js';

// Oyunun 3D görseli (kendi üretimimiz: tools/game-art)
const artUrl = (name) => `assets/games3d/${name}.webp`;
// Puana göre derece: başlangıç puanı 1000 (backend GameStat)
const RANKS = [[1500, 'Elmas', '#7de3ff'], [1300, 'Altın', '#ffc53d'], [1100, 'Gümüş', '#c9d8e2'], [0, 'Bronz', '#e0935a']];
const rankOf = (rating) => RANKS.find(([min]) => rating >= min);

const REASON_TEXT = { forfeit: 'hükmen', win: '', draw: '', mars: 'MARS!', elden: 'ELDEN!', okey: 'okeyle', pairs: 'çiftten' };
// "Oyuncuyla oyna" seçip tek başına bekleyene bu kadar saniyede bir "botlarla oynamak ister misin?" sorulur
const BOT_PROMPT_SECONDS = 30;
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
  const solo = info.players === 1;         // tek kişilik (Kelime): rakip, bot ve Elo puanı yok; sıralama çözülen bulmacayla
  // Maçta sesli sohbet (masada en az iki insan oyuncu varken; dört kişilik masada grup halinde)
  const voice = createMatchVoice({ meId: me.id, onChange: () => paintVoice() });
  let phase = 'lobby';           // lobby | searching | playing | finished
  let match = null;
  let searchStart = 0;
  let lastMode = 'human';        // son seçilen rakip türü: "Tekrar oyna" aynısıyla başlar
  let waiting = [];              // sırada masaya toplananlar (dört kişilik oyunda koltuklar dolarken)
  let nextPrompt = BOT_PROMPT_SECONDS;
  let promptSheet = null;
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
        <h1>${esc(info.title)}</h1>
        ${view.landscape ? `<button class="play-rotate" data-action="rotate" hidden aria-label="Yan çevir">
          <span>📱</span><b id="rotate-label">Yan çevir</b></button>` : ''}
        <span class="play-rating" id="my-rating"></span>
        <a class="play-coins" href="#/wallet" aria-label="Cüzdan"><img src="assets/icons3d/3d-coin.webp" alt="" /><b>${formatCount(me.coin_balance ?? 0)}</b><i>${icon('plus', 14)}</i></a>
      </header>
      <main class="play-main" id="play-main"></main>
    </div>`;
  const mainEl = root.querySelector('#play-main');
  const ratingEl = root.querySelector('#my-rating');
  const screenEl = root.querySelector('.play-screen');
  const rotateBtn = root.querySelector('[data-action="rotate"]');

  const send = (event, payload = {}) => sendInbox(event, payload);
  const paintRating = () => { ratingEl.innerHTML = `${icon('trophy', 15)}<b>${solo ? info.stats.wins : info.stats.rating}</b>`; };
  paintRating();

  // Masanın kuralı olan (sunucuya giden) lobi ayarları, ör. okeyde { folding: true }
  const tableOptions = () => Object.fromEntries((view.lobbyOptions || []).filter((o) => o.server).map((o) => [o.name, o.get()]));
  // Masa kaç kişilik? Seçenekle değişen oyunda (Ludo 2/4) görünüm söyler; sunucu `play:queued` ile de bildirir
  let queuedNeed = 0;
  const seatCount = () => queuedNeed || view.seats?.(tableOptions()) || info.players;

  // ── Lobi ────────────────────────────────────────────────────────────────
  async function renderLobby() {
    phase = 'lobby';
    applyLandscape();
    const s = info.stats;
    const [, rankName, rankColor] = rankOf(s.rating);
    mainEl.innerHTML = `
      <section class="play-lobby">
        <div class="play-stage">
          <button class="play-rank" data-lobby="leaders" style="--rank:${rankColor}" aria-label="Derece ve sıralama">
            <i>${icon('crown', 20)}</i><span><small>${solo ? 'Çözülen' : 'Derece'}</small><b>${solo ? `${s.wins} bulmaca` : rankName}</b></span></button>
          <div class="play-side">
            <a href="#/tasks"><img src="${artUrl('tasks')}" alt="" /><b>Görev</b><em id="task-badge" hidden></em></a>
            <button data-lobby="rules"><img src="${artUrl('rules')}" alt="" /><b>Kural</b></button>
            <button data-lobby="leaders"><img src="assets/icons3d/trophy.webp" alt="" /><b>Sıralama</b></button>
          </div>
          <img class="play-art" src="${artUrl(game)}" alt="" width="560" height="560" />
        </div>
        <h2 class="play-name">${esc(info.title)}</h2>
        ${optionsHtml((o) => o.open)}
        <div class="play-modes">
          <button class="play-big is-main" data-action="queue" data-mode="human">
            <b>Başla</b><small>${info.searching ? `${info.searching} kişi rakip arıyor` : esc(view.lobby?.human || 'Gerçek bir rakip bulunur')}</small></button>
          ${solo ? '' : `<button class="play-big" data-action="queue" data-mode="bot">
            <b>Botla oyna</b><small>${esc(view.lobby?.bot || 'Beklemeden hemen başla')}</small></button>`}
        </div>
        ${optionsHtml((o) => !o.open)}
        ${solo ? '' : `<p class="play-mystats"><span><b>${s.played}</b> oyun</span><span><b>${s.wins}</b> galibiyet</span><span><b>${s.played ? Math.round((s.wins / s.played) * 100) : 0}%</b> kazanma</span></p>`}
        <div id="lobby-rooms"></div>
      </section>`;
    // Oda önerileri ve görev sayısı sonradan gelir; gelmezse oyun yine oynanır
    api.listRooms({ category: 'game', limit: 5 }).then((rooms) => {
      const el = !disposed && mainEl.querySelector('#lobby-rooms');
      if (!el || !rooms.length) return;
      el.innerHTML = `<h2 class="play-sub">Önerilen odalar</h2>${rooms.map((room) => `
        <a class="play-room" href="#/room/${room.id}"><img src="${esc(room.cover_url)}" alt="" loading="lazy" />
          <span><b>${esc(room.title)}</b><small>${esc(room.host.display_name)}</small></span>
          <em><span class="eq"><i></i><i></i><i></i></span>${formatCount(room.listener_count)}</em></a>`).join('')}`;
    }).catch(() => {});
    api.listTasks().then((tasks) => {
      const ready = tasks.filter((t) => !t.claimed && t.progress >= t.target).length;
      const badge = !disposed && mainEl.querySelector('#task-badge');
      if (badge && ready) {
        badge.textContent = ready;
        badge.hidden = false;
      }
    }).catch(() => {});
  }

  // Lobi ayarı: iki seçenekli (Ludo: 4 / 2 kişilik), açık-kapalı anahtar ya da kendi panelini açan (futbol: Dizilişim)
  // Kendi panelini açan ayar "Başla"nın ÜSTÜNDE durur: altta kalınca kimse görmüyordu.
  function optionsHtml(filter) {
    const list = (view.lobbyOptions || []).filter(filter);
    return list.length ? `<div class="play-options">${list.map(optionHtml).join('')}</div>` : '';
  }

  function optionHtml(o) {
    if (o.open) {
      return `<button class="play-option is-open" data-option="${esc(o.name)}">${o.art()}<span><b>${esc(o.label)}</b><small>${esc(o.desc())}</small></span>${icon('chevron-right', 18)}</button>`;
    }
    const on = o.get();
    const attrs = `data-option="${esc(o.name)}" role="switch" aria-checked="${on}" aria-label="${esc(o.choices ? o.choices[1] : o.label)}"`;
    return o.choices
      ? `<button class="play-choice ${on ? 'is-on' : ''}" ${attrs}><span>${esc(o.choices[0])}</span><span>${esc(o.choices[1])}</span></button>`
      : `<button class="play-option ${on ? 'is-on' : ''}" ${attrs}><span><b>${esc(o.label)}</b><small>${esc(o.desc)}</small></span><i></i></button>`;
  }

  function openRules() {
    openSheet(`
      <h2 class="sheet-title">${esc(info.title)} nasıl oynanır?</h2>
      <ol class="play-rules">${(GAME_RULES[game] || [view.hint]).map((line) => `<li>${esc(line)}</li>`).join('')}</ol>
      <small class="play-note">Oyunlar ücretsiz.${solo ? '' : ' Bota karşı maç puanını değiştirmez.'}</small>`);
  }

  async function openLeaders() {
    const sheet = openSheet(`
      <h2 class="sheet-title">${esc(info.title)} sıralaması</h2>
      <p class="play-note">${solo ? `Çözdüğün bulmaca: <b>${info.stats.wins}</b>` : `Puanın: <b>${info.stats.rating}</b>`}</p>
      <ol class="play-board"><li class="play-empty">Yükleniyor…</li></ol>`);
    const list = sheet.el.querySelector('.play-board');
    try {
      const leaders = await api.gameLeaderboard(game);
      list.innerHTML = leaders.slice(0, 20).map((l) => `
        <li class="${l.user.id === me.id ? 'is-me' : ''}"><em>${l.rank}</em>${avatarImg(l.user, 'avatar-sm')}
          <span>${esc(l.user.display_name)}${solo ? '' : `<small>${l.wins} galibiyet · ${l.played} oyun</small>`}</span><b>${solo ? `${l.wins} bulmaca` : l.rating}</b></li>`).join('')
        || '<li class="play-empty">Henüz kimse oynamadı. İlk sen ol!</li>';
    } catch {
      list.innerHTML = '<li class="play-empty">Sıralama yüklenemedi. Biraz sonra tekrar dene.</li>';
    }
  }

  // ── Rakip aranıyor ──────────────────────────────────────────────────────
  function renderSearching(mode = 'human') {
    phase = 'searching';
    applyLandscape();
    const bot = mode === 'bot' || solo;         // ikisinde de bekleme yok
    const table = seatCount() > 2;
    mainEl.innerHTML = `
      <section class="play-search">
        <img class="play-art is-small" src="${artUrl(game)}" alt="" />
        ${table && !bot ? `<div class="play-seats" id="play-seats">${seatsHtml()}</div>`
          : `<div class="play-radar">${avatarImg(me, 'avatar-xl')}<span></span><span></span></div>`}
        <h2 id="search-title">${solo ? 'Bulmaca hazırlanıyor…' : bot ? 'Bot hazırlanıyor…' : table ? tableTitle() : 'Oyuncu aranıyor…'}</h2>
        ${bot ? '' : `<p class="play-clock" id="search-clock">0 sn</p>
        <small class="play-note" id="search-note">${table ? tableNote() : 'Seviyene yakın biri aranıyor. Rakip gelene kadar bekleyebilirsin.'}</small>
        <div class="play-search-actions">
          <button class="play-big is-main" data-action="queue" data-mode="bot"><b>Beklemeden botla oyna</b></button>
          <button class="play-big" data-action="cancel"><b>Vazgeç</b></button>
        </div>`}
      </section>`;
  }

  // Dört kişilik masa dolarken: dört koltuk, gelenlerin fotoğrafı, boşlar "?"
  function seatsHtml() {
    const list = waiting.length ? waiting : [me];
    return Array.from({ length: seatCount() }, (_, i) => {
      const user = list[i];
      return user
        ? `<div class="play-seat is-full">${avatarImg(user, 'avatar-lg')}<b>${esc(user.id === me.id ? 'Sen' : user.display_name)}</b></div>`
        : '<div class="play-seat"><span>?</span><b>Bekleniyor</b></div>';
    }).join('');
  }

  const tableTitle = () => `Masa doluyor ${Math.max(1, waiting.length)}/${seatCount()}`;
  const tableNote = () => (waiting.length >= 2
    ? 'Masa birazdan açılır; boş koltuklara bot oturur.'
    : 'Oyuncular bekleniyor. Kimse gelmezse botlarla oynayabilirsin.');

  function paintSeats() {
    const seats = mainEl.querySelector('#play-seats');
    if (!seats) return;
    seats.innerHTML = seatsHtml();
    mainEl.querySelector('#search-title').textContent = tableTitle();
    mainEl.querySelector('#search-note').textContent = tableNote();
  }

  // Tek başına uzun bekleyene: "Botlarla oynamak ister misin?"
  function promptBots() {
    const many = seatCount() > 2;
    promptSheet = openSheet(`
      <div class="play-confirm">
        <i class="play-confirm-icon">🤖</i>
        <h3>${many ? 'Masaya oyuncu gelmedi' : 'Rakip bulunamadı'}</h3>
        <p>${many ? 'Boş koltuklara botlar otursun mu?' : 'Şu an rakip arayan yok. Botla oynamak ister misin?'}</p>
        <button class="play-confirm-btn is-stay" data-prompt="bot">🤖 Botlarla oyna</button>
        <button class="play-confirm-btn is-wait" data-prompt="wait">⏳ Beklemeye devam</button>
      </div>`, { className: 'play-confirm-sheet', onClose: () => { promptSheet = null; } });
    promptSheet.el.addEventListener('click', (event) => {
      const choice = event.target.closest('[data-prompt]')?.dataset.prompt;
      if (!choice) return;
      promptSheet?.close();
      if (choice === 'bot' && phase === 'searching') {
        lastMode = 'bot';
        send('play:queue', { game, mode: 'bot', options: tableOptions(), setup: view.setup?.() });
        renderSearching('bot');
      }
    });
  }

  // Büyük, renkli onay paneli (yanlışlıkla çıkma / pes etme olmasın)
  function confirmSheet({ icon: emoji, title, text, stay, leave, onLeave, onStay }) {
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
    if (onStay) sheet.el.querySelector('[data-close]').addEventListener('click', () => onStay());
    return sheet;
  }

  // ── Maç ─────────────────────────────────────────────────────────────────
  function playerCard(player, seat) {
    const active = match.status === 'playing' && match.to_move.includes(seat);
    const won = match.status === 'finished' && match.winner === seat;
    const isMe = seat === match.me;
    return `
      <div class="play-player ${isMe ? 'is-me' : ''} ${active ? 'is-turn' : ''} ${won ? 'is-winner' : ''} seat-${seat + 1}"
        data-player="${seat}" role="button" aria-label="${esc(player.display_name)} profili">
        <span class="pp-avatar">${avatarImg(player, 'avatar-md')}${view.clockOnAvatar ? clockHtml(seat) : ''}</span>
        <b>${esc(isMe ? 'Sen' : player.display_name)}${player.is_bot ? ` <em class="play-bot">BOT${BOT_LEVEL_TEXT[player.level] ? ` · ${BOT_LEVEL_TEXT[player.level]}` : ''}</em>` : ''}</b>
        ${view.playerNote?.(match, seat) ?? ''}
        ${view.clockOnAvatar ? '' : `<span class="play-timer" data-seat="${seat}"><i></i></span>`}
        ${bubbles[seat] && bubbles[seat].until > Date.now() ? `<span class="play-bubble">${esc(bubbles[seat].text)}</span>` : ''}
      </div>`;
  }

  const vsHuman = () => match && !match.players.some((p) => p.is_bot);
  const humanCount = () => (match ? match.players.filter((p) => !p.is_bot).length : 0);

  function paintPlayers() {
    const el = mainEl.querySelector('.play-players');
    if (!el || !match) return;
    if (match.players.length !== 2) return;
    const players = match.players.map(playerCard);
    setHtml(el, `${players[match.me]}<span class="play-vs">VS</span>${players[1 - match.me]}`);
    tick();
  }

  function statusText() {
    if (match.status === 'finished') return '';
    if (view.statusText) return view.statusText(match);
    return '';
  }

  function renderMatch() {
    if (phase !== 'playing' && phase !== 'finished') mainEl.scrollTop = 0;      // lobide kaydırıldıysa masa yukarı kayık açılmasın
    phase = match.status === 'finished' ? 'finished' : 'playing';
    const canMove = match.status === 'playing' && match.to_move.includes(match.me);
    if (view.ownPlayers) {
      // Masayı (oyuncular, tuşlar dahil) oyun kendisi çizer (Okey, Batak, Ludo, Kelime, Bilardo).
      // Kutu aynı maç boyunca BİR KEZ kurulur; her yeni durumda yalnızca oyuna haber verilir (afterRender).
      // Neden: eskiden her hamlede (her bot ihalesinde) kutu sıfırdan yazılıyordu; masa yeni kutuya
      // taşınırken tarayıcı içindeki animasyonları baştan oynatıyordu ("ihale şeridi 4 kere kapanıp açılıyor")
      // ve tam o anda basılan tuş kayboluyordu.
      let section = mainEl.querySelector(':scope > .play-match.is-own');
      if (!section || section.dataset.match !== String(match.match_id)) {
        mainEl.innerHTML = `
          <section class="play-match is-own" data-match="${esc(String(match.match_id))}">
            <div class="play-arena">${view.render(match, { canMove })}</div>
          </section>`;
        section = mainEl.querySelector(':scope > .play-match.is-own');
      }
      // Sonuç ekranı maç bitince eklenir; yalnızca içeriği değişirse (ör. puan değişimi sonradan geldi)
      // yeniden yazılır, yoksa animasyonu her durumda tekrar oynardı
      const result = section.querySelector(':scope > .play-result');
      // `resultReady`: oyun son hamleyi hâlâ oynatıyorsa (bilardoda toplar dönüyor) sonuç paneli bekler
      const resultMarkup = match.status === 'finished' && (view.resultReady?.(match) ?? true) ? resultHtml() : '';
      if (result && result.dataset.markup !== resultMarkup) result.remove();
      if (resultMarkup && (!result || result.dataset.markup !== resultMarkup)) {
        section.insertAdjacentHTML('beforeend', resultMarkup);
        const added = section.querySelector(':scope > .play-result:last-child');
        if (added) added.dataset.markup = resultMarkup;
      }
      view.afterRender?.(mainEl, match);
      applyLandscape();
      return;
    }
    const players = match.players.map(playerCard);
    // Tahtası kalıcı olan oyun (tavla): iskelet maç başına bir kez kurulur, sonra yalnızca değişen parçalar
    // yazılır. Yoksa her hamlede bütün ekran yeniden kuruluyor, hareket takılıyor ve basılan tuş kayboluyordu.
    const kept = view.keepsArena && mainEl.querySelector(':scope > .play-match');
    if (kept && kept.dataset.match === String(match.match_id)) {
      setHtml(kept.querySelector('.play-players'), `${players[match.me]}<span class="play-vs">VS</span>${players[1 - match.me]}`);
      setHtml(kept.querySelector('.play-voice'), voiceHtml());
      setHtml(kept.querySelector('.play-status'), statusText());
      if (match.status === 'finished') {
        kept.querySelector(':scope > .play-resign')?.remove();
        if (!kept.querySelector(':scope > .play-result')) kept.insertAdjacentHTML('beforeend', resultHtml());
      }
      view.afterRender?.(mainEl, match);
      applyLandscape();
      tick();
      return;
    }
    mainEl.innerHTML = `
      <section class="play-match" data-match="${esc(String(match.match_id))}">
        <div class="play-players">${players[match.me]}<span class="play-vs">VS</span>${players[1 - match.me]}</div>
        <div class="play-voice" id="play-voice">${voiceHtml()}</div>
        <p class="play-status">${statusText()}</p>
        <div class="play-arena">${view.render(match, { canMove })}</div>
        ${match.status === 'playing' ? '<button class="play-resign" data-action="resign">🏳️ Pes et</button>' : ''}
        ${match.status === 'finished' ? resultHtml() : ''}
      </section>`;
    view.afterRender?.(mainEl, match);
    applyLandscape();
    tick();
  }

  // Sesli sohbet şeridi: kapalı → "Sesli sohbet", bekliyor, bağlanıyor, açık (mikrofon / hoparlör / kapat)
  // Mesaj + sesli sohbet tuşları: çizgi ikon + kısa yazı. Tavlada (yatay) masa tuşu (.kit-btn gibi) görünür,
  // iki kişilik dik oyunlarda hap şeklinde. Kendi masasını çizen oyunlar kendi tuşlarını çizer.
  function voiceBtn({ cls = '', attr, ic, text, badge = '' }) {
    return `<button class="play-voice-btn ${cls}" ${attr} aria-label="${text}"><span class="pv-ic">${icon(ic, 19)}${badge}</span><span class="pv-tx">${text}</span></button>`;
  }

  function voiceHtml() {
    if (match.players.length !== 2) return '';
    const html = voiceParts();
    return html && `${html}${view.dockButtons?.() ?? ''}`;
  }

  function voiceParts() {
    // Bota karşı: tuşlar yine görünür (yer belli olsun), dokununca neden kapalı olduğunu söyler
    if (humanCount() < 2) {
      return match.status === 'playing'
        ? voiceBtn({ cls: 'play-chat-btn is-off', attr: 'data-action="bot-chat"', ic: 'chat', text: 'Mesaj' })
          + voiceBtn({ cls: 'is-off', attr: 'data-action="bot-chat"', ic: 'mic-off', text: 'Sesli sohbet' })
        : '';
    }
    const chatBtn = voiceBtn({ cls: 'play-chat-btn', attr: 'data-action="chat"', ic: 'chat', text: 'Mesaj', badge: unread ? `<em>${unread > 9 ? '9+' : unread}</em>` : '' });
    return chatBtn + voiceButtons();
  }

  function voiceButtons() {
    const v = voice.state;
    if (v.status === 'live') {
      return voiceBtn({ cls: v.mic ? 'is-on' : 'is-muted', attr: 'data-voice="mic"', ic: v.mic ? 'mic' : 'mic-off', text: v.mic ? 'Mikrofon açık' : 'Mikrofon kapalı' })
        + voiceBtn({ cls: v.speaker ? 'is-on' : 'is-muted', attr: 'data-voice="speaker"', ic: v.speaker ? 'volume' : 'volume-off', text: v.speaker ? 'Hoparlör' : 'Ses kapalı' })
        + voiceBtn({ cls: 'is-end', attr: 'data-voice="leave"', ic: 'close', text: 'Kapat' });
    }
    if (v.status === 'waiting') return `<span class="play-voice-note">Rakibin katılması bekleniyor…</span>${voiceBtn({ cls: 'is-end', attr: 'data-voice="leave"', ic: 'close', text: 'Vazgeç' })}`;
    if (v.status === 'connecting') return '<span class="play-voice-note">Bağlanıyor…</span>';
    if (match.status !== 'playing') return '';
    return v.invited
      ? voiceBtn({ cls: 'is-invite', attr: 'data-voice="join"', ic: 'mic', text: 'Katıl' })
      : voiceBtn({ attr: 'data-voice="join"', ic: 'mic', text: 'Sesli sohbet' });
  }

  function paintVoice() {
    const el = mainEl.querySelector('#play-voice');
    if (el) setHtml(el, voiceHtml());
    view.onVoice?.();             // kendi masasını çizen oyun (101 Okey) mikrofon/sohbet tuşlarını yeniler
  }

  function resultHtml() {
    const won = match.winner === match.me;
    const draw = match.winner === null || match.winner === undefined;
    const change = match.ratings?.[String(me.id)];
    const delta = change ? change.after - change.before : 0;
    const vsBot = match.players.some((p) => p.is_bot);
    const title = solo ? 'Bulmaca çözüldü!' : draw ? 'Berabere' : won ? 'Kazandın!' : 'Kaybettin';
    const reason = REASON_TEXT[match.reason] ? ` (${REASON_TEXT[match.reason]})` : '';
    const confetti = won ? `<div class="play-confetti">${Array.from({ length: 24 }, (_, i) => `<span style="--x:${(i * 37) % 100}%;--d:${(i % 6) * 90}ms;--h:${(i * 47) % 360}"></span>`).join('')}</div>` : '';
    return `
      <div class="play-result ${won ? 'is-win' : draw ? 'is-draw' : 'is-loss'}">
        ${confetti}
        <div class="play-result-card">
          <i>${draw ? '🤝' : won ? '🏆' : '😔'}</i>
          <h2>${title}${reason}</h2>
          ${view.resultExtra ? view.resultExtra(match) : ''}
          ${change && !solo ? `<p class="play-delta">${vsBot ? 'Bota karşı maç puanı değiştirmez' : `${delta > 0 ? '+' : ''}${delta} puan`} · 🏅 ${change.after}</p>` : ''}
          <div class="play-result-actions">
            <button class="btn btn-primary" data-action="queue" data-mode="${lastMode}">${solo ? 'Sonraki bulmaca' : 'Tekrar oyna'}</button>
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
        <h3>Mesajlar</h3>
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
    if (seat >= 0 && view.onChat) {
      view.onChat(seat, message.text);       // konuşanın kartında balon
    } else if (seat >= 0 && view.ownPlayers) {
      if (message.from !== me.id && !chatPanel) toast(`💬 ${match.players[seat].display_name}: ${message.text}`);
    } else if (seat >= 0) {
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

  let otherMatchSheet = null;
  const layers = ['overlay-root', 'toast-root'].map((id) => document.getElementById(id)).filter(Boolean);
  const homes = layers.map((el) => ({ el, parent: el.parentNode, next: el.nextSibling }));

  function applyLandscape() {
    const inMatch = phase === 'playing' || phase === 'finished';
    screenEl.classList.toggle('is-lobby', !inMatch);
    const active = Boolean((landscape || view.forceLandscape) && view.landscape && inMatch);
    const mode = !active ? 'off' : window.innerWidth > window.innerHeight ? 'native' : 'rotated';
    screenEl.classList.toggle('is-landscape', active);
    screenEl.classList.toggle('is-rotated', mode === 'rotated');
    // Dik ekranda kendi masasını tam ekran çizen oyunlar (Ludo, Batak, Kelime): üst başlık gizlenir
    const portraitOwn = Boolean(view.ownPlayers && view.fullscreen) && inMatch && !active;
    screenEl.classList.toggle('is-own', Boolean(view.ownPlayers) && (active || portraitOwn));
    screenEl.classList.toggle('is-portrait-own', portraitOwn);
    if (rotateBtn) {
      rotateBtn.hidden = !view.landscape || view.forceLandscape || !(phase === 'playing' || phase === 'finished');
      rotateBtn.classList.toggle('is-on', active);
      rotateBtn.querySelector('#rotate-label').textContent = active ? 'Dik çevir' : 'Yan çevir';
    }
    // Paneller (çıkış onayı, sohbet, profil) ve uyarılar oyun ekranının İÇİNE taşınır: kendi masasını tam
    // ekran çizen oyunda ekran her şeyin üstündedir; dışarıda kalırlarsa masanın arkasında açılırlar ve
    // tuşlar "çalışmıyor" gibi görünür
    if (active || portraitOwn) layers.forEach((el) => { if (el.parentNode !== screenEl) screenEl.append(el); });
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
      await enterLandscape();
    } else {
      leaveFullscreen();
    }
    applyLandscape();
  }

  // Android: tam ekran + yana kilit (gerçekten döner). Olmazsa ekran CSS ile çevrilir.
  async function enterLandscape() {
    try {
      await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' });
      await screen.orientation?.lock?.('landscape');
    } catch { /* desteklenmiyor: ekranı CSS ile çeviririz */ }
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
      if (clock && lastMode === 'human' && !promptSheet && seconds >= nextPrompt && waiting.length <= 1) {
        nextPrompt = seconds + BOT_PROMPT_SECONDS;     // "beklemeye devam" derse yarım dakika sonra yine sorar
        promptBots();
      }
    } else if (phase === 'playing' && match?.deadline) {
      const left = Math.max(0, new Date(match.deadline) - Date.now()) / 1000;
      const ratio = Math.min(1, left / match.move_seconds);
      mainEl.querySelectorAll('.play-timer').forEach((el) => {
        const active = match.to_move.includes(Number(el.dataset.seat));
        el.style.setProperty('--left', active ? ratio : 0);
        el.classList.toggle('is-low', active && left < 6);
      });
      // Fotoğrafın üstünde sayı + azalan halka (tavla)
      mainEl.querySelectorAll('.play-player [data-clock]').forEach((el) => {
        const active = match.to_move.includes(Number(el.dataset.clock));
        el.hidden = !active;
        if (!active) return;
        el.style.setProperty('--left', ratio.toFixed(4));
        el.classList.toggle('is-mid', ratio <= 0.5 && left > LOW_SECONDS);
        el.classList.toggle('is-low', left <= LOW_SECONDS);
        el.firstElementChild.textContent = Math.min(match.move_seconds, Math.ceil(left));
      });
    }
  }

  // ── Sunucudan gelenler ──────────────────────────────────────────────────
  const offs = [
    onInbox('play:queued', (payload) => {
      if (payload.game !== game) return;
      waiting = payload.waiting || [];
      if (payload.need) queuedNeed = payload.need;
      if (phase !== 'searching') {
        searchStart = Date.now();
        nextPrompt = BOT_PROMPT_SECONDS;
        renderSearching();
      } else {
        paintSeats();
      }
    }),
    onInbox('play:state', (state) => {
      if (state.game !== game) {
        // Başka oyunda süren maçı var (ör. adres değiştirilerek çıkıldı): zorla oraya atmak yerine sorulur.
        // Maç sunucuda sürüyor; bırakılırsa süre kuralı işler, o yüzden "pes et" de seçilebilir.
        if (state.status === 'playing' && !otherMatchSheet) {
          otherMatchSheet = confirmSheet({
            icon: '🎲', title: 'Süren bir maçın var',
            text: 'Başka bir oyunda maçın devam ediyor. Dönebilir ya da pes edip buradan yeni oyuna başlayabilirsin.',
            stay: '▶ Maça dön', leave: 'Pes et, burada kal',
            onStay: () => { otherMatchSheet = null; location.hash = `#/play/${state.game}`; },
            onLeave: () => { otherMatchSheet = null; send('play:leave'); },
          });
        }
        return;
      }
      const previous = match;
      if (promptSheet) promptSheet.close();
      // Biten maçın sonucu zaten ekranda: aynı maçın tekrar gelen son hali sonuç ekranını baştan
      // çizip animasyonu yeniden oynatmasın (tuşlara basılırken ekran değişmesin)
      if (previous && previous.match_id === state.match_id && previous.status === 'finished' && state.status === 'finished'
        && phase === 'finished') {
        match = state;
        return;
      }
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
      if (solo && state.status === 'finished' && state.winner === null) {
        // Bulmaca bırakıldı: "kaybettin" ekranı yok, doğrudan giriş ekranı
        match = null;
        renderLobby();
        return;
      }
      renderMatch();
      tick();
    }),
    onInbox('play:cancelled', () => { if (phase === 'searching') renderLobby(); }),
    onInbox('play:idle', () => { if (phase === 'searching' || phase === 'playing') renderLobby(); }),
    onInbox('play:chat', ({ match_id: matchId, message }) => {
      if (match?.match_id === matchId) onChatMessage(message);
    }),
    onInbox('play:aim', (aim) => view.onAim?.(aim)),
    onInbox('play:error', (error) => {
      // Oyun hatayı kendisi gösterebilir (kelime oyununda "kelime yok" sallanma + ses); göstermezse uyarı
      if (!(view.onPlayError && match && view.onPlayError(error))) toast(error.detail, 'error');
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
    const lobbyAction = event.target.closest('[data-lobby]')?.dataset.lobby;
    if (lobbyAction) {
      if (lobbyAction === 'rules') openRules();
      else openLeaders();
      return;
    }
    // Lobideki ayar anahtarı (Yardımlı / Katlamalı): açılıp kapanır, seçim cihazda saklanır
    const optionBtn = event.target.closest('[data-option]');
    if (optionBtn) {
      const option = (view.lobbyOptions || []).find((o) => o.name === optionBtn.dataset.option);
      if (option?.open) {
        option.open(() => { if (optionBtn.isConnected) optionBtn.outerHTML = optionHtml(option); });
      } else if (option) {
        option.set(!option.get());
        optionBtn.classList.toggle('is-on', option.get());
        optionBtn.setAttribute('aria-checked', String(option.get()));
      }
      return;
    }
    // Oyuncu kartına dokununca profil (arkadaşlık isteği gönderilebilir)
    const playerCardEl = event.target.closest('[data-player]');
    if (playerCardEl && match) {
      const seat = Number(playerCardEl.dataset.player);
      openPlayerSheet(match.players[seat], { isMe: seat === match.me });
      return;
    }
    const action = event.target.closest('[data-action]')?.dataset.action;
    if (action === 'bot-chat') {
      toast('Botla mesaj ve sesli sohbet olmaz; oyuncuyla oynarken açılır');
      return;
    }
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
      if (view.forceLandscape) enterLandscape();   // dokunuş anında: tarayıcı tam ekranı yalnızca böyle açar
      waiting = [];
      queuedNeed = 0;
      nextPrompt = BOT_PROMPT_SECONDS;
      send('play:queue', { game, mode: lastMode, options: tableOptions(), setup: view.setup?.() });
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
      askResign();
    }
  });

  // Sürükle-bırak gibi kendi dokunma dinleyicisi olan oyunlar (tavla)
  // Pes et / oyundan çık: önce sorar (oyunların kendi ayarlar panelinden de çağrılır)
  function askResign() {
    confirmSheet({
      icon: '🏳️', title: 'Oyundan çıkmak istiyor musun?', text: solo ? 'Bu bulmacayı bırakırsın; sonra yenisiyle başlarsın.' : 'Çıkarsan maçı pes etmiş sayılırsın; maç rakibine yazılır.',
      stay: '💪 Vazgeç, oynamaya devam', leave: solo ? 'Bırak ve çık' : 'Pes et ve çık',
      onLeave: () => send('play:leave'),
    });
  }

  const detach = view.attach?.(root, {
    getMatch: () => (phase === 'playing' ? match : null),
    resign: () => askResign(),
    send: (move) => send('play:move', { move }),
    sendAim: (aim) => send('play:aim', aim),
    refresh: () => { if (!disposed && match && (phase === 'playing' || phase === 'finished')) renderMatch(); },
    // Kendi masasını çizen oyunlar mikrofon/sohbet tuşlarını kendisi gösterir
    voice,
    openChat: () => openChat(),
    unread: () => unread,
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
    if (landscape || view.forceLandscape) leaveFullscreen();
    detach?.();
    // Arama sürüyorsa bırak; süren maç sunucuda devam eder (geri dönünce resume ile açılır)
    if (phase === 'searching') send('play:cancel');
  };
}

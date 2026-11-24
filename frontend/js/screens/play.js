// Hızlı oyun ekranı (#/play/:oyun): lobi → rakip aranıyor → maç → sonuç.
// Bütün haberleşme kişiye özel kanaldan (/ws/me, bkz. js/inbox.js): `play:queue`, `play:move`...
// Kuralları ve kazananı sunucu belirler (backend realtime/play.py); burası yalnızca çizer ve hamleyi iletir.
import { api } from '../api.js';
import { onInbox, sendInbox } from '../inbox.js';
import { esc, icon, avatarImg, toast, goBack } from '../ui.js';
import { GAME_VIEWS } from '../games/views.js';

const REASON_TEXT = { forfeit: 'hükmen', win: '', draw: '' };

export async function renderPlay(root, { params }) {
  const game = params[0];
  const view = GAME_VIEWS[game];
  if (!view) {
    location.hash = '#/home';
    return () => {};
  }
  const [me, games] = await Promise.all([api.getMe(), api.listGames()]);
  let info = games.find((g) => g.game === game);
  let phase = 'lobby';           // lobby | searching | playing | finished
  let match = null;
  let searchStart = 0;
  let botAfter = 12;
  let timer = null;
  let disposed = false;

  root.innerHTML = `
    <div class="play-screen">
      <header class="play-top">
        <button class="icon-btn icon-btn-glass" data-action="back" aria-label="Geri">${icon('chevron-left', 22)}</button>
        <h1>${view.icon} ${esc(info.title)}</h1>
        <span class="play-rating" id="my-rating"></span>
      </header>
      <main class="play-main" id="play-main"></main>
    </div>`;
  const mainEl = root.querySelector('#play-main');
  const ratingEl = root.querySelector('#my-rating');

  const send = (event, payload = {}) => sendInbox(event, payload);
  const paintRating = () => { ratingEl.textContent = `🏅 ${info.stats.rating}`; };
  paintRating();

  // ── Lobi ────────────────────────────────────────────────────────────────
  async function renderLobby() {
    phase = 'lobby';
    const s = info.stats;
    mainEl.innerHTML = `
      <section class="play-lobby">
        <div class="play-hero art-${esc(game)}"><i>${view.icon}</i></div>
        <p class="play-hint">${esc(view.hint)}</p>
        <div class="play-stats">
          <span><b>${s.played}</b>Oyun</span><span><b>${s.wins}</b>Galibiyet</span>
          <span><b>${s.played ? Math.round((s.wins / s.played) * 100) : 0}%</b>Kazanma</span>
        </div>
        <button class="btn btn-primary btn-block play-cta" data-action="queue">Hızlı oyna</button>
        <small class="play-note">${info.searching ? `${info.searching} kişi rakip arıyor · ` : ''}Rakip çıkmazsa Muti Bot ile oynarsın. Oyunlar ücretsiz.</small>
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
  function renderSearching() {
    phase = 'searching';
    mainEl.innerHTML = `
      <section class="play-search">
        <div class="play-radar">${avatarImg(me, 'avatar-xl')}<span></span><span></span></div>
        <h2>Rakip aranıyor…</h2>
        <p class="play-clock" id="search-clock">0 sn</p>
        <small class="play-note" id="search-note">Seviyene yakın biri aranıyor</small>
        <button class="btn btn-soft" data-action="cancel">Vazgeç</button>
      </section>`;
  }

  // ── Maç ─────────────────────────────────────────────────────────────────
  function playerCard(player, seat) {
    const active = match.status === 'playing' && match.to_move.includes(seat);
    const won = match.status === 'finished' && match.winner === seat;
    const isMe = seat === match.me;
    return `
      <div class="play-player ${isMe ? 'is-me' : ''} ${active ? 'is-turn' : ''} ${won ? 'is-winner' : ''} seat-${seat + 1}">
        ${avatarImg(player, 'avatar-md')}
        <b>${esc(isMe ? 'Sen' : player.display_name)}${player.is_bot ? ' <em class="play-bot">BOT</em>' : ''}</b>
        <span class="play-timer" data-seat="${seat}"><i></i></span>
      </div>`;
  }

  function statusText() {
    if (match.status === 'finished') return '';
    const myTurn = match.to_move.includes(match.me);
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
        <p class="play-status">${statusText()}</p>
        <div class="play-arena">${view.render(match, { canMove })}</div>
        ${match.status === 'playing' ? '<button class="btn btn-sm btn-soft play-resign" data-action="resign">Pes et</button>' : ''}
        ${match.status === 'finished' ? resultHtml() : ''}
      </section>`;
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
            <button class="btn btn-primary" data-action="queue">Tekrar oyna</button>
            <button class="btn btn-soft" data-action="lobby">Lobi</button>
          </div>
        </div>
      </div>`;
  }

  // Süre çubukları ve arama sayacı (saniyede birkaç kez)
  function tick() {
    if (phase === 'searching') {
      const seconds = Math.floor((Date.now() - searchStart) / 1000);
      const clock = mainEl.querySelector('#search-clock');
      if (clock) clock.textContent = `${seconds} sn`;
      const note = mainEl.querySelector('#search-note');
      if (note && seconds >= botAfter / 2) note.textContent = 'Az kaldı… rakip çıkmazsa Muti Bot gelecek';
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
      botAfter = payload.bot_after || botAfter;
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
      match = state;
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
    onInbox('play:error', ({ detail }) => toast(detail, 'error')),
    // Bağlantı koptu ve geri geldi: kaçırdıklarımızı iste
    onInbox('connection:reopened', () => send('play:resume')),
  ];

  // ── Dokunmalar ──────────────────────────────────────────────────────────
  let resignArmed = false;
  root.addEventListener('click', (event) => {
    const move = event.target.closest('[data-move]');
    if (move && !move.disabled && phase === 'playing') {
      const value = game === 'connect4' ? Number(move.dataset.move) : move.dataset.move;
      send('play:move', { move: value });
      // Hemen tepki: ikinci dokunuşu engelle (cevap birkaç ms içinde gelir)
      mainEl.querySelectorAll('[data-move]').forEach((b) => { b.disabled = true; });
      return;
    }
    const action = event.target.closest('[data-action]')?.dataset.action;
    if (action === 'back') {
      if (phase === 'searching') send('play:cancel');
      goBack('#/home');
    } else if (action === 'queue') {
      send('play:queue', { game });
      searchStart = Date.now();
      renderSearching();
    } else if (action === 'cancel') {
      send('play:cancel');
      renderLobby();
    } else if (action === 'lobby') {
      match = null;
      renderLobby();
    } else if (action === 'resign') {
      // İki dokunuş: yanlışlıkla pes edilmesin
      const button = event.target.closest('[data-action]');
      if (!resignArmed) {
        resignArmed = true;
        button.textContent = 'Emin misin? Tekrar dokun';
        setTimeout(() => { resignArmed = false; if (button.isConnected) button.textContent = 'Pes et'; }, 3000);
        return;
      }
      send('play:leave');
    }
  });

  renderLobby();
  // Süren maç ya da arama varsa (uygulama kapanıp açıldı) kaldığı yerden devam
  send('play:resume');
  timer = setInterval(tick, 250);

  return () => {
    disposed = true;
    clearInterval(timer);
    offs.forEach((off) => off());
    // Arama sürüyorsa bırak; süren maç sunucuda devam eder (geri dönünce resume ile açılır)
    if (phase === 'searching') send('play:cancel');
  };
}

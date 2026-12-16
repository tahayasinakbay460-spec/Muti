// Çiz Tahmin Et (oda içi, çok kişilik). Kuralları SUNUCU uygular (backend app/realtime/draw.py): sıra, kelime,
// süre, ipucu, puan. Burası paneli çizer, parmakla çizilen çizgileri parça parça gönderir, gelenleri çizer.
//
// Panel odanın üstünde neredeyse tam ekran açılır; sesli sohbet arkada sürer (oyuncular konuşarak oynar).
// Oyun yokken de olaylar dinlenir: biri oyun açınca sohbette "Katıl" satırı çıkar.
import { esc, avatarImg, icon, toast, openSheet } from '../ui.js';

const COLORS = ['#1b2329', '#e23d4f', '#ff8a3d', '#ffd23f', '#3cc26a', '#21a7c4', '#2f63e0', '#8c6bff', '#8a5a3c', '#ffffff'];
const SIZES = [4, 8, 14, 26];
const CANVAS = 1000;              // sunucunun çizim alanı (1000 × 1000)
const SEND_MS = 50;               // çizgi parçalarını bu aralıkla gönder
const PHASE_TEXT = { choosing: 'kelime seçiyor…', drawing: 'çiziyor', reveal: 'Kelime açıklandı', finished: 'Oyun bitti' };

export function createDrawGame({ channel, me, addSystemLine }) {
  let game = null;
  let myWord = null;
  let choices = [];
  let strokes = [];               // [{ id, color, size, points }]
  let feed = [];                  // [{ user, text, correct, points, close }]
  let sheet = null;
  let canvas = null;
  let g = null;
  let tool = { color: COLORS[0], size: SIZES[1] };
  let drawing = null;             // { id, color, size, buffer: [], last }
  let sendTimer = null;
  let clockTimer = null;
  let seenPhaseKey = '';

  const isPlayer = () => Boolean(game?.players.some((p) => p.id === me.id));
  const isDrawer = () => game?.drawer_id === me.id;
  const canDraw = () => game?.phase === 'drawing' && isDrawer();
  const nameOf = (id) => (id === me.id ? 'Sen' : game?.players.find((p) => p.id === id)?.display_name || 'Biri');
  const secondsLeft = () => (game?.deadline ? Math.max(0, Math.ceil((new Date(game.deadline) - Date.now()) / 1000)) : 0);

  // ── Olaylar ───────────────────────────────────────────────────────────────
  channel
    .on('draw:updated', ({ game: next }) => {
      const before = game;
      game = next;
      if (!next) {
        myWord = null;
        choices = [];
        if (before && sheet) toast('Çiz Tahmin Et kapandı');
      } else {
        announce(before, next);
        if (next.phase !== 'drawing' && next.phase !== 'choosing') myWord = null;
        if (next.phase !== 'choosing') choices = [];
      }
      render();
    })
    .on('draw:choices', ({ words }) => { choices = words; render(); })
    .on('draw:word', ({ word }) => { myWord = word; render(); })
    .on('draw:canvas', ({ strokes: all }) => { strokes = all; paintCanvas(); })
    .on('draw:stroke', (part) => {
      if (drawing && part.id === drawing.id) return;       // kendi çizgimi zaten çizdim
      const last = strokes[strokes.length - 1];
      if (last && last.id === part.id) {
        const from = last.points[last.points.length - 1];
        last.points.push(...part.points);
        paintSegment(last, from, part.points);
      } else {
        const stroke = { id: part.id, color: part.color, size: part.size, points: [...part.points] };
        strokes.push(stroke);
        paintSegment(stroke, null, stroke.points);
      }
    })
    .on('draw:undo', ({ id }) => { strokes = strokes.filter((s) => s.id !== id); paintCanvas(); })
    .on('draw:clear', () => { strokes = []; paintCanvas(); })
    .on('draw:guess', (entry) => {
      feed = [...feed.slice(-30), entry];
      if (entry.correct && entry.user.id === me.id) toast(`Bildin! +${entry.points}`, 'success');
      renderFeed();
      renderPlayers();
    })
    .on('draw:close', ({ text }) => {
      feed = [...feed.slice(-30), { user: me, text, close: true }];
      renderFeed();
    });

  // Sohbete kısa duyurular (panel kapalıyken de oyundan haberdar olunsun)
  function announce(before, next) {
    const key = `${next.phase}:${next.round}`;
    if (key === seenPhaseKey) return;
    seenPhaseKey = key;
    if (!before && next.phase === 'lobby') {
      addSystemLine(`🎨 <b>${esc(next.host.display_name)}</b> Çiz Tahmin Et masası açtı! <button class="chat-join" data-action="draw">Katıl</button>`);
    } else if (next.phase === 'choosing' && next.round === 1) {
      feed = [];
      addSystemLine('🎨 Çiz Tahmin Et başladı');
    } else if (next.phase === 'finished') {
      const best = [...next.players].sort((a, b) => (next.scores[b.id] || 0) - (next.scores[a.id] || 0))[0];
      if (best) addSystemLine(`🎨 Çiz Tahmin Et bitti · birinci <b>${esc(best.display_name)}</b> (${next.scores[best.id] || 0} puan)`);
    }
    if (next.phase === 'choosing' && next.drawer_id === me.id && !sheet) {
      toast('Çiz Tahmin Et: çizme sırası sende!');
      open();
    }
  }

  // ── Panel ─────────────────────────────────────────────────────────────────
  function open() {
    if (sheet) return;
    sheet = openSheet(`
      <div class="dg">
        <header class="dg-head">
          <h2 class="sheet-title">🎨 Çiz Tahmin Et</h2>
          <span class="dg-round" data-dg="round"></span>
          <span class="dg-clock" data-dg="clock"></span>
          <button class="icon-btn" data-close aria-label="Kapat">${icon('close', 20)}</button>
        </header>
        <div class="dg-word" data-dg="word"></div>
        <div class="dg-paper">
          <canvas class="dg-canvas" width="${CANVAS}" height="${CANVAS}" aria-label="Çizim alanı"></canvas>
          <div class="dg-over" data-dg="over"></div>
        </div>
        <div class="dg-tools" data-dg="tools"></div>
        <div class="dg-players" data-dg="players"></div>
        <div class="dg-feed" data-dg="feed"></div>
        <form class="dg-guess" data-dg="guess" autocomplete="off">
          <input name="text" maxlength="40" placeholder="Tahminini yaz…" enterkeyhint="send" />
          <button class="btn btn-primary" type="submit">Gönder</button>
        </form>
      </div>`, { className: 'sheet-dark dg-sheet', onClose: () => { sheet = null; canvas = g = null; clearInterval(clockTimer); } });
    canvas = sheet.el.querySelector('.dg-canvas');
    g = canvas.getContext('2d');
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    sheet.el.addEventListener('click', onClick);
    sheet.el.querySelector('[data-dg="guess"]').addEventListener('submit', onGuess);
    clockTimer = setInterval(renderClock, 250);
    render();
    paintCanvas();
    channel.send('draw:sync', {});
  }

  const part = (name) => sheet?.el.querySelector(`[data-dg="${name}"]`);

  function render() {
    if (!sheet) return;
    renderClock();
    const round = part('round');
    round.textContent = game && game.phase !== 'lobby' ? `Tur ${Math.min(game.round, game.rounds)}/${game.rounds}` : '';
    part('word').innerHTML = wordHtml();
    part('over').innerHTML = overlayHtml();
    part('tools').innerHTML = canDraw() ? toolsHtml() : '';
    part('tools').hidden = !canDraw();
    renderPlayers();
    renderFeed();
    const guessing = game?.phase === 'drawing' && isPlayer() && !isDrawer() && !game.guessed.includes(me.id);
    part('guess').hidden = !guessing;
    sheet.el.querySelector('.dg-paper').classList.toggle('can-draw', canDraw());
  }

  function renderClock() {
    const el = part('clock');
    if (!el) return;
    const show = game && ['choosing', 'drawing'].includes(game.phase);
    const left = secondsLeft();
    el.textContent = show ? String(left) : '';
    el.classList.toggle('is-low', show && left <= 10);
  }

  function wordHtml() {
    if (!game) return '<p>Odada oyun yok. Bir masa aç, odadakiler katılsın.</p>';
    if (game.phase === 'lobby') return `<p><b>${game.players.length}</b> oyuncu · ${isPlayer() ? 'başlatılmasını bekliyorsunuz' : 'katılmak için aşağıya dokun'}</p>`;
    if (game.phase === 'choosing') return isDrawer() ? '<p><b>Bir kelime seç</b></p>' : `<p><b>${esc(nameOf(game.drawer_id))}</b> ${PHASE_TEXT.choosing}</p>`;
    if (game.phase === 'drawing') {
      if (myWord) return `<p class="dg-secret">${isDrawer() ? 'Çiz: ' : 'Bildin: '}<b>${esc(myWord.toLocaleUpperCase('tr-TR'))}</b></p>`;
      return `<p class="dg-hint">${game.hint.map((ch) => (ch === ' ' ? '<i class="is-space"></i>' : `<i>${ch === '_' ? '' : esc(ch)}</i>`)).join('')}<small>${game.hint.filter((c) => c !== ' ').length} harf</small></p>`;
    }
    if (game.phase === 'reveal') return `<p>Kelime: <b class="dg-reveal">${esc((game.word || '').toLocaleUpperCase('tr-TR'))}</b></p>`;
    return '<p><b>Oyun bitti!</b></p>';
  }

  function overlayHtml() {
    if (!game) return `<div class="dg-card"><p>Herkes sırayla çizer, diğerleri tahmin eder.</p><button class="btn btn-primary" data-dg-act="open">Masa aç</button></div>`;
    if (game.phase === 'lobby') {
      const host = game.host.id === me.id;
      return `<div class="dg-card">
        <h3>Oyuncular bekleniyor</h3>
        <div class="dg-lobby">${game.players.map((p) => `<span>${avatarImg(p, 'avatar-sm')}<b>${esc(p.id === me.id ? 'Sen' : p.display_name)}</b></span>`).join('')}</div>
        ${isPlayer() ? '' : '<button class="btn btn-primary" data-dg-act="join">Katıl</button>'}
        ${host ? `<button class="btn btn-primary" data-dg-act="start" ${game.players.length < 2 ? 'disabled' : ''}>Başlat</button><small>${game.players.length < 2 ? 'En az 2 oyuncu gerekli' : ''}</small>` : ''}
        ${isPlayer() ? '<button class="btn btn-soft" data-dg-act="leave">Ayrıl</button>' : ''}
      </div>`;
    }
    if (game.phase === 'choosing') {
      if (isDrawer() && choices.length) {
        return `<div class="dg-card"><h3>Ne çizeceksin?</h3><div class="dg-choices">${choices.map((w, i) => `<button class="btn btn-primary" data-dg-pick="${i}">${esc(w.toLocaleUpperCase('tr-TR'))}</button>`).join('')}</div></div>`;
      }
      return `<div class="dg-card is-small"><p><b>${esc(nameOf(game.drawer_id))}</b> kelime seçiyor…</p></div>`;
    }
    if (game.phase === 'reveal') {
      const who = game.guessed.map(nameOf);
      return `<div class="dg-card is-small"><h3>${esc((game.word || '').toLocaleUpperCase('tr-TR'))}</h3><p>${who.length ? `Bilenler: ${esc(who.join(', '))}` : 'Kimse bilemedi'}</p></div>`;
    }
    if (game.phase === 'finished') {
      const order = [...game.players].sort((a, b) => (game.scores[b.id] || 0) - (game.scores[a.id] || 0));
      return `<div class="dg-card"><h3>Sonuç</h3><ol class="dg-podium">${order.map((p, i) => `
        <li class="${p.id === me.id ? 'is-me' : ''}"><em>${['🥇', '🥈', '🥉'][i] || i + 1}</em>${avatarImg(p, 'avatar-sm')}<span>${esc(p.id === me.id ? 'Sen' : p.display_name)}</span><b>${game.scores[p.id] || 0}</b></li>`).join('')}</ol>
        <button class="btn btn-primary" data-dg-act="open">Yeni oyun</button></div>`;
    }
    return '';
  }

  function toolsHtml() {
    return `
      <div class="dg-colors">${COLORS.map((c) => `<button class="${tool.color === c ? 'is-on' : ''}" data-dg-color="${c}" style="--c:${c}" aria-label="Renk"></button>`).join('')}</div>
      <div class="dg-sizes">
        ${SIZES.map((s) => `<button class="${tool.size === s ? 'is-on' : ''}" data-dg-size="${s}" aria-label="Kalınlık"><i style="--s:${Math.max(4, s * 0.7)}px"></i></button>`).join('')}
        <button data-dg-act="undo" aria-label="Geri al">${icon('undo', 18)}</button>
        <button data-dg-act="clear" aria-label="Temizle">${icon('trash', 18)}</button>
      </div>`;
  }

  function renderPlayers() {
    const el = part('players');
    if (!el) return;
    if (!game || game.phase === 'lobby') {
      el.innerHTML = '';
      return;
    }
    const order = [...game.players].sort((a, b) => (game.scores[b.id] || 0) - (game.scores[a.id] || 0));
    el.innerHTML = order.map((p) => {
      const drawer = p.id === game.drawer_id;
      const got = game.guessed.includes(p.id);
      const gained = game.gained?.[p.id];
      return `<span class="dg-player ${drawer ? 'is-drawer' : ''} ${got ? 'is-got' : ''} ${p.id === me.id ? 'is-me' : ''}">
        ${avatarImg(p, 'avatar-sm')}${drawer ? '<em>✏️</em>' : got ? '<em>✔</em>' : ''}
        <b>${esc(p.id === me.id ? 'Sen' : p.display_name)}</b><small>${game.scores[p.id] || 0}${gained ? ` <i>+${gained}</i>` : ''}</small></span>`;
    }).join('');
  }

  function renderFeed() {
    const el = part('feed');
    if (!el) return;
    el.innerHTML = feed.slice(-6).map((f) => {
      if (f.correct) return `<p class="is-correct"><b>${esc(f.user.id === me.id ? 'Sen' : f.user.display_name)}</b> bildi! +${f.points}</p>`;
      if (f.close) return `<p class="is-close">“${esc(f.text)}” — çok yaklaştın!</p>`;
      return `<p><b>${esc(f.user.id === me.id ? 'Sen' : f.user.display_name)}:</b> ${esc(f.text)}</p>`;
    }).join('');
    el.scrollTop = el.scrollHeight;
  }

  // ── Kağıt ─────────────────────────────────────────────────────────────────
  function paintCanvas() {
    if (!g) return;
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, CANVAS, CANVAS);
    for (const s of strokes) paintSegment(s, null, s.points);
  }

  function paintSegment(stroke, from, points) {
    if (!g || !points.length) return;
    g.strokeStyle = stroke.color;
    g.fillStyle = stroke.color;
    g.lineWidth = stroke.size;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    const all = from ? [from, ...points] : points;
    if (all.length === 1) {
      g.beginPath();
      g.arc(all[0][0], all[0][1], stroke.size / 2, 0, Math.PI * 2);
      g.fill();
      return;
    }
    g.beginPath();
    g.moveTo(all[0][0], all[0][1]);
    for (let k = 1; k < all.length; k++) g.lineTo(all[k][0], all[k][1]);
    g.stroke();
  }

  function toCanvas(e) {
    const rect = canvas.getBoundingClientRect();
    const x = Math.round(((e.clientX - rect.left) / rect.width) * CANVAS);
    const y = Math.round(((e.clientY - rect.top) / rect.height) * CANVAS);
    return [Math.max(0, Math.min(CANVAS, x)), Math.max(0, Math.min(CANVAS, y))];
  }

  function onDown(e) {
    if (!canDraw()) return;
    e.preventDefault();
    canvas.setPointerCapture?.(e.pointerId);
    const point = toCanvas(e);
    drawing = { id: Math.random().toString(36).slice(2, 10), color: tool.color, size: tool.size, buffer: [point], last: point };
    const stroke = { id: drawing.id, color: drawing.color, size: drawing.size, points: [point] };
    strokes.push(stroke);
    paintSegment(stroke, null, [point]);
    clearInterval(sendTimer);
    sendTimer = setInterval(flush, SEND_MS);
  }

  function onMove(e) {
    if (!drawing) return;
    const point = toCanvas(e);
    if (Math.hypot(point[0] - drawing.last[0], point[1] - drawing.last[1]) < 4) return;   // titreşimi at
    const stroke = strokes[strokes.length - 1];
    paintSegment(stroke, drawing.last, [point]);
    stroke.points.push(point);
    drawing.buffer.push(point);
    drawing.last = point;
    if (drawing.buffer.length >= 60) flush();
  }

  function onUp() {
    if (!drawing) return;
    flush();
    clearInterval(sendTimer);
    drawing = null;
  }

  function flush() {
    if (!drawing || !drawing.buffer.length) return;
    channel.send('draw:stroke', { id: drawing.id, color: drawing.color, size: drawing.size, points: drawing.buffer });
    drawing.buffer = [];
  }

  // ── Tuşlar ────────────────────────────────────────────────────────────────
  function onClick(e) {
    const act = e.target.closest('[data-dg-act]')?.dataset.dgAct;
    if (act) {
      if (act === 'open') channel.send('draw:open', {});
      else if (act === 'join') channel.send('draw:join', {});
      else if (act === 'leave') channel.send('draw:leave', {});
      else if (act === 'start') channel.send('draw:start', {});
      else if (act === 'undo') channel.send('draw:undo', {});
      else if (act === 'clear') channel.send('draw:clear', {});
      return;
    }
    const pick = e.target.closest('[data-dg-pick]');
    if (pick) {
      channel.send('draw:pick', { index: Number(pick.dataset.dgPick) });
      return;
    }
    const color = e.target.closest('[data-dg-color]')?.dataset.dgColor;
    if (color) {
      tool.color = color;
      part('tools').innerHTML = toolsHtml();
      return;
    }
    const size = e.target.closest('[data-dg-size]')?.dataset.dgSize;
    if (size) {
      tool.size = Number(size);
      part('tools').innerHTML = toolsHtml();
    }
  }

  function onGuess(e) {
    e.preventDefault();
    const input = e.target.elements.text;
    const text = input.value.trim();
    if (!text) return;
    channel.send('draw:guess', { text });
    input.value = '';
  }

  return {
    open,
    dispose() {
      clearInterval(sendTimer);
      clearInterval(clockTimer);
      sheet?.close();
    },
  };
}

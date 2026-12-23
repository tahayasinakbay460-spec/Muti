// Kendi masasını çizen oyunların (Ludo, Batak, Kelime, Bilardo) ortak HTML parçaları: üst satır + ⚙ Ayarlar
// (ses, şikâyet, oyundan çık), sohbet + mikrofon tuşları, oyuncu kartı (avatar + süre halkası + isim + rozetler), konuşma balonu.
// Görünüş 101 Okey'deki kartlarla aynı ailedendir (okx-* sınıfları); her oyun yalnızca yerleşimi kendisi verir.
//
// play.js bu tuşları zaten tanır: data-action="back" / "resign", data-voice="...", data-player="koltuk" (profil).
// Buradaki data-kit-* tuşlarını `kitClick` karşılar.
import { esc, avatarImg, icon, openSheet, toast } from '../ui.js';
import { openReportSheet } from '../screens/report.js';
import { flagEmoji } from '../countries.js';
import { soundOn, toggleSound, unlock } from './sound.js';

export const BUBBLE_MS = 4500;
export const BOT_LEVEL_TEXT = { easy: 'Kolay', normal: 'Orta', hard: 'Zor' };

// Katmanı yalnızca içerik gerçekten değiştiyse yeniden yazar. Neden: her yeniden yazışta tuşlar silinip
// yeniden oluşur; parmak tuşa basılıyken tuş değişirse dokunma kaybolur ("tuş çalışmıyor") ve açılış
// animasyonları (panel, tablo) her seferinde baştan oynar (ekran "üst üste geliyor" gibi titrer).
export function setHtml(el, html) {
  if (!el || el.__html === html) return false;
  el.__html = html;
  el.innerHTML = html;
  return true;
}

export const humanCount = (match) => (match ? match.players.filter((p) => !p.is_bot).length : 0);

// Oyuncu kartı. `tags`: ek rozetler (HTML), `style`: konum, `cls`: ek sınıflar, `active`: sırası onda mı
export function seatCard({ match, ctx, seat, style = '', cls = '', tags = '', active = false, bubbles = {}, accent = '' }) {
  const player = match.players[seat];
  const isMe = seat === match.me;
  const inVoice = !player.is_bot && (ctx?.voice?.state.joined || []).includes(player.id);
  const bubble = bubbles[seat] && bubbles[seat].until > Date.now() ? bubbles[seat].text : '';
  const away = (match.state.away || []).includes(seat);
  const flag = player.country ? `${flagEmoji(player.country)} ` : '';
  return `
    <button class="kit-seat ${active ? 'is-turn' : ''} ${player.is_bot ? 'is-bot' : ''} ${cls}" style="${style}${accent ? `;--accent:${accent}` : ''}"
      data-player="${seat}" aria-label="${esc(player.display_name)} profili">
      <span class="okx-avatar kit-avatar">
        ${avatarImg(player, 'avatar-sm')}
        <span class="play-timer okx-ring" data-seat="${seat}"><i></i></span>
        ${inVoice ? `<em class="bt-mic">${icon('mic', 11)}</em>` : ''}
      </span>
      <span class="kit-seat-info">
        <b>${flag}${esc(isMe ? 'Sen' : player.display_name)}</b>
        <span class="okx-tags">
          ${player.is_bot ? `<em class="okx-bot">BOT${BOT_LEVEL_TEXT[player.level] ? ` · ${BOT_LEVEL_TEXT[player.level]}` : ''}</em>` : ''}
          ${away && !player.is_bot ? '<em class="okx-away">Uzakta</em>' : ''}
          ${tags}
        </span>
      </span>
      ${bubble ? `<span class="okx-bubble kit-bubble">${esc(bubble)}</span>` : ''}
    </button>`;
}

// Sırası olanın fotoğrafının üstünde sayı + azalan halka (bilardo, batak). Saniyede 10 kez çağrılır; yalnızca
// iki değer değişir, HTML yeniden yazılmaz: halka bu yüzden akarak azalır. Kalan saniyeyi döner (gizliyse 0).
export const LOW_SECONDS = 8;
export const clockHtml = (seat) => `<span class="bi-clock" data-clock="${seat}" hidden><b></b></span>`;
export function paintClocks(layer, match, show) {
  const total = match.move_seconds;
  const left = show ? Math.max(0, Math.min(total, (new Date(match.deadline) - Date.now()) / 1000)) : 0;
  layer.querySelectorAll('[data-clock]').forEach((el) => {
    const on = Boolean(show) && Number(el.dataset.clock) === match.state.turn;
    if (el.hidden === on) el.hidden = !on;
    if (!on) return;
    el.style.setProperty('--left', (left / total).toFixed(4));
    el.classList.toggle('is-mid', left <= total / 2 && left > LOW_SECONDS);
    el.classList.toggle('is-low', left <= LOW_SECONDS);
    const text = String(Math.ceil(left));
    if (el.firstElementChild.textContent !== text) el.firstElementChild.textContent = text;
  });
  return left;
}

// ── Masa tuşları ──────────────────────────────────────────────────────────────
// Emoji yerine çizgi ikon, koyu cam zemin + turkuaz halka (uygulamanın teması; kahverengi yok). Üstte yalnızca Ayarlar;
// sohbet ve mikrofon oyuncunun kendi plakasının yanında (parmak oraya yakın).

export function settingsButton(style = '') {
  return `<button class="kit-btn kit-settings" data-kit-settings style="${style}" aria-label="Ayarlar">${icon('settings', 21)}</button>`;
}

// Mikrofonun durumuna göre tuş(lar): kapalı, katıl, bağlanıyor, açık + diğerlerinin sesi
function micButtons(ctx, match) {
  const v = ctx?.voice?.state;
  let mic;
  if (!v || humanCount(match) < 2) {
    mic = `<button class="kit-btn is-idle" data-kit-novoice aria-label="Sesli sohbet">${icon('mic-off', 19)}</button>`;
  } else if (v.status === 'live') {
    mic = `<button class="kit-btn ${v.mic ? 'is-live' : 'is-muted'}" data-voice="mic" aria-label="${v.mic ? 'Mikrofonu kapat' : 'Mikrofonu aç'}">${icon(v.mic ? 'mic' : 'mic-off', 19)}</button>
      <button class="kit-btn ${v.speaker ? '' : 'is-muted'}" data-voice="speaker" aria-label="Diğerlerinin sesi">${icon(v.speaker ? 'volume' : 'volume-off', 19)}</button>`;
  } else if (v.status === 'waiting' || v.status === 'connecting') {
    mic = `<button class="kit-btn is-wait" data-voice="leave" aria-label="Bağlanıyor, vazgeç">${icon('mic', 19)}</button>`;
  } else {
    mic = `<button class="kit-btn ${v.invited ? 'is-invite' : ''}" data-voice="join" aria-label="Sesli sohbete katıl">${icon('mic', 19)}</button>`;
  }
  return mic;
}

const unreadBadge = (ctx) => {
  const unread = ctx?.unread?.() || 0;
  return unread ? `<em>${unread > 9 ? '9+' : unread}</em>` : '';
};

// Ekranın altındaki çubuk: oyun sesi, mikrofon ve sohbet kutusu (dokununca mesaj paneli açılır)
export function bottomBar(ctx, match, style = '') {
  return `
    <div class="kit-bar" style="${style}">
      <button class="kit-btn ${soundOn() ? '' : 'is-muted'}" data-kit-sound aria-label="${soundOn() ? 'Oyun sesini kapat' : 'Oyun sesini aç'}">${icon(soundOn() ? 'volume' : 'volume-off', 20)}</button>
      ${micButtons(ctx, match)}
      <button class="kit-say" data-kit-chat><span>Bir şey söyle…</span>${icon('smile', 20)}${unreadBadge(ctx)}</button>
    </div>`;
}

// Benim plakamın yanındaki tuşlar: sohbet (okunmamış sayısıyla) ve mikrofon durumu
export function seatActions(ctx, match, style = '') {
  return `
    <div class="kit-actions" style="${style}">
      <button class="kit-btn" data-kit-chat aria-label="Sohbet">${icon('chat', 19)}${unreadBadge(ctx)}</button>
      ${micButtons(ctx, match)}
    </div>`;
}

// Üst satır (üst şeridin yerini alır): solda/sağda istenen parçalar. Sohbet+mikrofon burada `seatActions(..., 'position:static')`.
export function cornerTop({ height = 52, left = '', right = settingsButton() } = {}) {
  return `
    <div class="okx-top kit-top kit-corner" style="height:${height}px">
      <div class="okx-top-left">${left}</div>
      <div class="okx-top-right">${right}</div>
    </div>`;
}

// `items`: oyunun kendi satırları [{ label, desc, run }] (futbolda Dizilişim)
// Ayarlar paneli: oyun sesi, gerçek rakibi şikâyet et, oyundan çık (= pes et; tek çıkış yolu burası)
export function openTableSettings({ match, ctx, repaint, items = [] }) {
  const rivals = match.players.filter((p, seat) => seat !== match.me && !p.is_bot);
  const html = () => `
    <h2 class="sheet-title">Ayarlar</h2>
    <div class="bg-settings-list">
      <button class="bg-setting" data-set="sound" role="switch" aria-checked="${soundOn()}">
        <span><b>Oyun sesi</b><small>Oyun, sıra ve süre sesleri</small></span><i class="${soundOn() ? 'is-on' : ''}"></i></button>
      ${items.map((it, i) => `<button class="bg-setting is-action" data-set="item" data-index="${i}">
        <span><b>${esc(it.label)}</b><small>${esc(it.desc)}</small></span><em>›</em></button>`).join('')}
      ${rivals.map((p) => `<button class="bg-setting is-action" data-set="report" data-id="${p.id}">
        <span><b>Şikâyet et: ${esc(p.display_name)}</b><small>Kurallara ya da sohbet adabına uymuyorsa bildir</small></span><em>›</em></button>`).join('')}
      ${match.status === 'playing' ? `<button class="bg-setting is-danger" data-set="leave">
        <span><b>Oyundan çık</b><small>${match.players.length === 1 ? 'Bulmacayı bırakırsın' : 'Maçı pes etmiş sayılırsın'}</small></span><em>›</em></button>` : ''}
    </div>`;
  const sheet = openSheet(html(), { className: 'sheet-dark bg-settings-sheet' });
  sheet.el.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-set]');
    if (!btn) return;
    unlock();
    const what = btn.dataset.set;
    if (what === 'item') {
      sheet.close();
      items[Number(btn.dataset.index)]?.run();
      return;
    }
    if (what === 'report') {
      const p = rivals.find((r) => String(r.id) === btn.dataset.id);
      sheet.close();
      if (p) openReportSheet('user', p.id, p.display_name);
      return;
    }
    if (what === 'leave') {
      sheet.close();
      ctx?.resign?.();
      return;
    }
    if (what === 'sound') toggleSound();
    sheet.el.querySelector('.bg-settings-list').outerHTML = html().split('</h2>')[1];
    repaint?.();
  });
  return sheet;
}

// Ortak tuşlar: ses aç/kapa, sohbet, (bota karşı) mikrofon uyarısı. İşlendiyse true döner.
export function kitClick(event, { match, ctx, repaint, items }) {
  unlock();
  if (event.target.closest('[data-kit-settings]')) {
    openTableSettings({ match, ctx, repaint, items });
    return true;
  }
  if (event.target.closest('[data-kit-sound]')) {
    toggleSound();
    repaint?.();
    return true;
  }
  if (event.target.closest('[data-kit-chat]')) {
    if (humanCount(match) < 2) toast('Masada başka gerçek oyuncu yok; botlara mesaj gitmez.');
    else ctx?.openChat?.();
    return true;
  }
  if (event.target.closest('[data-kit-novoice]')) {
    toast('Sesli sohbet için masada başka gerçek oyuncu olmalı.');
    return true;
  }
  return false;
}

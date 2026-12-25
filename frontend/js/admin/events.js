// Panel → Etkinlikler: hazır paketler, etkinlik listesi (kopyala / düzenle / sil) ve canlı afiş önizlemeli form.
import { api } from '../api.js';
import { esc, formatCoins } from '../ui.js';
import { EVENT_THEMES, posterArt, posterClass } from '../event-art.js';
import { PACKS, fromTemplate, rankTotal, stepTotal } from './event-templates.js';

const METRICS = {
  gifts_sent: 'En çok hediye gönderen kişi',
  gifts_received: 'En çok hediye alan kişi / yayıncı',
  gift_count: 'Belirli bir hediyeden en çok gönderen',
  room_gifts: 'En çok hediye toplanan oda (ödül oda sahibine)',
  games_won: 'En çok maç kazanan (ücretsiz katılım)',
  checkin_days: 'Günlük ödülünü en çok gün alan (ücretsiz katılım)',
};
const STATUS = { active: ['Sürüyor', 'tag-green'], upcoming: ['Yakında', 'tag-gold'], ended: ['Bitti', ''] };
// <input type="datetime-local"> yerel saat ister; sunucuya ISO (UTC) gider
const toLocalInput = (iso) => {
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

// Sunucudan gelen etkinlik → form taslağı. Eski "tek hedef" aynı anlama gelen tek basamağa çevrilir.
function toDraft(e) {
  const prize = (p) => ({ coins: p.coins, item_id: p.item?.id ?? null, item_days: p.item?.days ?? 7 });
  const steps = e.steps.map((s) => ({ goal: s.goal, ...prize(s) }));
  if (e.goal && !steps.length) steps.push({ goal: e.goal, ...prize(e.goal_prize) });
  return { title: e.title, description: e.description, emoji: e.emoji, theme: e.theme, metric: e.metric, gift_id: e.gift_id ?? e.gift?.id ?? null,
    starts_at: e.starts_at, ends_at: e.ends_at, steps, prizes: e.prizes.map((p) => ({ rank_from: p.rank_from, rank_to: p.rank_to, ...prize(p) })) };
}

export async function eventsPage(main, { toast, confirmTap, dateTime }) {
  const [gifts, items] = await Promise.all([api.adminGifts(), api.adminRewardItems()]);
  let events = [];
  let editingId = null;
  let draft = null;      // null = form kapalı

  const blank = () => ({ title: '', description: '', emoji: '🎉', theme: 'default', metric: 'gifts_sent', gift_id: null,
    starts_at: new Date().toISOString(), ends_at: new Date(Date.now() + 7 * 86400000).toISOString(),
    steps: [], prizes: [{ rank_from: 1, rank_to: 1, coins: 5000 }, { rank_from: 2, rank_to: 3, coins: 2000 }] });

  const input = (key, value, label, attrs = '') => `<label class="mini-field">${label}<input class="input" type="number" data-k="${key}" value="${value ?? ''}" ${attrs} /></label>`;
  const rewardFields = (p) => `
    ${input('coins', p.coins || 0, 'Coin', 'min="0"')}
    <label class="mini-field is-wide">Eşya<select class="input" data-k="item_id"><option value="">Yok</option>${items.map((i) => `
      <option value="${i.id}" ${i.id === p.item_id ? 'selected' : ''}>${esc(i.emoji || '')} ${esc(i.name)}${i.is_sold ? '' : ' (yalnızca ödül)'}</option>`).join('')}</select></label>
    ${input('item_days', p.item_days || 7, 'Eşya günü', 'min="1" max="365"')}
    <button type="button" class="btn btn-sm" data-remove-row aria-label="Satırı sil">✕</button>`;
  const stepRow = (s = {}) => `<div class="tier-row" data-step>${input('goal', s.goal, 'Hedef puan', 'min="1" required')}${rewardFields(s)}</div>`;
  const tierRow = (t = {}) => `<div class="tier-row" data-tier>${input('rank_from', t.rank_from, 'Sıradan', 'min="1" max="100" required')}${input('rank_to', t.rank_to, 'Sıraya', 'min="1" max="100" required')}${rewardFields(t)}</div>`;

  const poster = (e) => `<div class="ev-card ${posterClass(e)}">${posterArt(e.theme)}<span class="ev-card-body"><b>${esc(e.title || 'Etkinlik başlığı')}</b><small>${esc(e.description || 'Açıklama')}</small></span></div>`;

  const formHtml = () => `
    <form class="card event-form" id="event-form">
      <h2>${editingId ? 'Etkinliği düzenle' : 'Yeni etkinlik'} <small><button type="button" class="btn btn-sm" data-close-form>Kapat</button></small></h2>
      <div class="event-form-cols">
        <div class="grid" style="gap:10px;align-content:start">
          <div id="poster">${poster(draft)}</div>
          <div class="theme-dots">${Object.entries(EVENT_THEMES).map(([id, t]) => `<label class="ev-${id}"><input type="radio" name="theme" value="${id}" ${draft.theme === id ? 'checked' : ''} /><i></i>${t.name}</label>`).join('')}</div>
          <label class="field-label">Başlık<input class="input" name="title" minlength="2" maxlength="80" value="${esc(draft.title)}" required /></label>
          <label class="field-label">Açıklama<textarea class="input" name="description" maxlength="500" rows="2">${esc(draft.description)}</textarea></label>
          <input type="hidden" name="emoji" value="${esc(draft.emoji)}" />
        </div>
        <div class="grid" style="gap:10px;align-content:start">
          <label class="field-label">Neye göre yarışılıyor?<select class="input" name="metric">${Object.entries(METRICS).map(([id, label]) => `<option value="${id}" ${draft.metric === id ? 'selected' : ''}>${label}</option>`).join('')}</select></label>
          <select class="input" name="gift_id" ${draft.metric === 'gift_count' ? '' : 'hidden'}>${gifts.map((g) => `<option value="${g.id}" ${draft.gift_id === g.id ? 'selected' : ''}>${g.emoji} ${esc(g.name)} · ${g.price} coin</option>`).join('')}</select>
          <div class="grid grid-even" style="gap:8px;margin:0">
            <label class="field-label">Başlangıç<input class="input" type="datetime-local" name="starts_at" value="${toLocalInput(draft.starts_at)}" required /></label>
            <label class="field-label">Bitiş<input class="input" type="datetime-local" name="ends_at" value="${toLocalInput(draft.ends_at)}" required /></label>
          </div>
          <div data-steps-block ${draft.metric === 'room_gifts' ? 'hidden' : ''}>
            <b>Ödül yolu</b> <small class="is-muted">puana ulaşan herkes alır</small>
            <div id="steps">${draft.steps.map(stepRow).join('')}</div>
            <button type="button" class="btn btn-sm" data-add-step>+ Basamak</button>
          </div>
          <div><b>Sıralama ödülleri</b> <small class="is-muted">bitince ilk sıralara verilir</small>
            <div id="tiers">${draft.prizes.map(tierRow).join('')}</div>
            <button type="button" class="btn btn-sm" data-add-tier>+ Sıra ödülü</button></div>
          <p class="privacy-note" id="event-cost" style="margin:0"></p>
          <button class="btn btn-primary">${editingId ? 'Kaydet' : 'Etkinliği aç'}</button>
        </div>
      </div>
    </form>`;

  function collect() {
    const form = main.querySelector('#event-form');
    const data = Object.fromEntries(new FormData(form));
    const read = (row) => Object.fromEntries([...row.querySelectorAll('[data-k]')].map((el) => [el.dataset.k, el.value === '' ? null : Number(el.value)]));
    const clean = (p) => ({ ...p, coins: p.coins || 0, item_days: p.item_days || 7 });
    const iso = (value, fallback) => (value ? new Date(value).toISOString() : fallback);
    return {
      title: data.title, description: data.description, emoji: data.emoji || '🎉', theme: data.theme, metric: data.metric,
      gift_id: data.metric === 'gift_count' ? Number(data.gift_id) : null,
      starts_at: iso(data.starts_at, draft.starts_at), ends_at: iso(data.ends_at, draft.ends_at),
      steps: data.metric === 'room_gifts' ? [] : [...form.querySelectorAll('[data-step]')].map((row) => clean(read(row))),
      prizes: [...form.querySelectorAll('[data-tier]')].map((row) => clean(read(row))),
    };
  }

  function refreshForm() {
    if (!main.querySelector('#event-form')) return;
    const now = collect();
    main.querySelector('#poster').innerHTML = poster(now);
    main.querySelector('[name="gift_id"]').hidden = now.metric !== 'gift_count';
    main.querySelector('[data-steps-block]').hidden = now.metric === 'room_gifts';
    main.querySelector('#event-cost').textContent = `Dağıtılacak coin: sıralamaya en çok ${formatCoins(rankTotal(now))}${now.steps.length ? ` + yolu bitiren kişi başına ${formatCoins(stepTotal(now))}` : ''}.`;
  }

  const rewards = (e) => [
    e.prizes.length ? `Sıralama ${formatCoins(rankTotal(e))} coin` : '',
    e.steps.length ? `${e.steps.length} basamak, kişi başı ${formatCoins(stepTotal(e))} coin` : '',
    e.goal ? `Hedef ${formatCoins(e.goal)} puan` : '',
  ].filter(Boolean).join('<br>');

  function paint() {
    main.innerHTML = `
      ${draft ? formHtml() : '<div class="toolbar"><button class="btn btn-primary" data-new>+ Yeni etkinlik</button></div>'}
      <div class="grid grid-even">${PACKS.map((pack) => `
        <div class="card"><h2>${pack.name} <small>${pack.note}</small></h2>
          <div class="pack">${pack.events.map((t, i) => `<button data-template="${pack.id}:${i}" class="${posterClass(t)}"><i>${posterArt(t.theme)}</i><span><b>${esc(t.title)}</b><small>${esc(METRICS[t.metric])}</small></span></button>`).join('')}</div>
          <button class="btn" data-pack="${pack.id}">${pack.events.length} etkinliği birden aç</button></div>`).join('')}</div>
      <div class="card table-wrap"><h2>Bütün etkinlikler</h2><table>
        <thead><tr><th>Etkinlik</th><th>Durum</th><th>Tarih</th><th>Ödüller</th><th></th></tr></thead>
        <tbody>${events.map((e) => `
          <tr data-event="${e.id}"><td><div class="event-cell ${posterClass(e)}"><i>${posterArt(e.theme)}</i><span><b>${esc(e.title)}</b><small>${esc(METRICS[e.metric])}</small></span></div></td>
          <td><span class="tag ${STATUS[e.status][1]}">${STATUS[e.status][0]}</span>${e.finalized_at ? '<br><small>ödül dağıtıldı</small>' : ''}</td>
          <td><small>${dateTime(e.starts_at)}<br>${dateTime(e.ends_at)}</small></td><td><small>${rewards(e)}</small></td>
          <td class="num"><button class="btn btn-sm" data-copy-event>Kopyala</button>
            ${e.finalized_at ? '' : '<button class="btn btn-sm" data-edit-event>Düzenle</button> <button class="btn btn-sm btn-danger" data-delete-event>Sil</button>'}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">Etkinlik yok. Yukarıdan bir paket açabilirsin.</td></tr>'}</tbody>
      </table></div>`;
    refreshForm();
  }

  function openForm(next, id = null) {
    draft = next;
    editingId = id;
    paint();
    main.querySelector('#event-form').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function reload() {
    events = await api.adminListEvents();
    paint();
  }

  async function openPack(button, pack) {
    if (!confirmTap(button)) return;
    button.disabled = true;
    let opened = 0;
    try {
      for (const template of pack.events) {
        // Aynı paket iki kez açılmasın: adı aynı, süren/yaklaşan etkinlik varsa atla
        if (events.some((e) => e.title === template.title && e.status !== 'ended')) continue;
        await api.adminCreateEvent(fromTemplate(pack, template, { gifts, items }));
        opened += 1;
      }
      toast(opened ? `${opened} etkinlik açıldı` : 'Bu paketteki etkinlikler zaten açık', opened ? 'success' : 'info');
    } catch (error) {
      toast(`${opened} etkinlik açıldı, sonra durdu: ${error.message}`, 'error');
    }
    await reload();
  }

  main.oninput = refreshForm;
  main.onchange = refreshForm;
  main.onclick = async (event) => {
    const hit = (selector) => event.target.closest(selector);
    if (hit('[data-new]')) return openForm(blank());
    if (hit('[data-close-form]')) { draft = null; editingId = null; return paint(); }
    if (hit('[data-add-step]')) { main.querySelector('#steps').insertAdjacentHTML('beforeend', stepRow()); return refreshForm(); }
    if (hit('[data-add-tier]')) { main.querySelector('#tiers').insertAdjacentHTML('beforeend', tierRow()); return refreshForm(); }
    if (hit('[data-remove-row]')) { hit('.tier-row').remove(); return refreshForm(); }
    if (hit('[data-pack]')) return openPack(hit('[data-pack]'), PACKS.find((p) => p.id === hit('[data-pack]').dataset.pack));
    if (hit('[data-template]')) {
      const [packId, index] = hit('[data-template]').dataset.template.split(':');
      const pack = PACKS.find((p) => p.id === packId);
      return openForm(fromTemplate(pack, pack.events[index], { gifts, items }));
    }
    const row = hit('tr[data-event]');
    const target = row && events.find((e) => e.id === Number(row.dataset.event));
    if (!target) return;
    if (hit('[data-edit-event]')) return openForm(toDraft(target), target.id);
    if (hit('[data-copy-event]')) {
      const length = new Date(target.ends_at) - new Date(target.starts_at);
      return openForm({ ...toDraft(target), starts_at: new Date().toISOString(), ends_at: new Date(Date.now() + length).toISOString() });
    }
    if (hit('[data-delete-event]') && confirmTap(event.target)) {
      try {
        await api.adminDeleteEvent(target.id);
        toast('Etkinlik silindi', 'success');
        if (editingId === target.id) { draft = null; editingId = null; }
        await reload();
      } catch (error) {
        toast(error.message, 'error');
      }
    }
  };
  main.onsubmit = async (event) => {
    if (event.target.id !== 'event-form') return;
    event.preventDefault();
    try {
      const body = collect();
      if (editingId) await api.adminUpdateEvent(editingId, body);
      else await api.adminCreateEvent(body);
      toast(editingId ? 'Etkinlik güncellendi' : 'Etkinlik açıldı; kullanıcılar Etkinlikler ekranında görür', 'success');
      draft = null;
      editingId = null;
      await reload();
    } catch (error) {
      toast(error.message, 'error');
    }
  };
  await reload();
  return () => { main.oninput = null; };
}

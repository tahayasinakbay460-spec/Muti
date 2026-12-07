// Arkadaş ara (#/friends): üstte ad / kullanıcı adı / ID araması, altında Çevrimiçi / Yeni gelenler /
// Yakınımda sekmeleri; kartlar ana sayfadaki "Önerilen arkadaşlar" kartlarıyla aynı.
import { api } from '../api.js';
import { icon } from '../ui.js';
import { DISCOVER_TABS, discoverEmpty, suggestCard, waveAt } from './friend-cards.js';

export async function renderFriends(root, { query } = {}) {
  let tab = DISCOVER_TABS.some((t) => t.id === query?.tab) ? query.tab : 'online';
  let request = 0;     // geç gelen eski cevap yeni listeyi ezmesin

  root.innerHTML = `
    <header class="topbar">
      <a class="icon-btn icon-btn-plain" href="#/home" data-back aria-label="Geri">${icon('chevron-left', 22)}</a>
      <h1 class="page-title">Arkadaş ara</h1>
    </header>
    <label class="friend-search">${icon('search', 18)}<input type="search" placeholder="Ad, kullanıcı adı ya da ID" autocomplete="off" enterkeyhint="search" /></label>
    <div class="seg-tabs" role="tablist">
      ${DISCOVER_TABS.map((t) => `<button class="seg-tab" data-friend-tab="${t.id}" role="tab">${t.label}</button>`).join('')}
    </div>
    <div class="suggest-grid is-page" id="friend-grid"></div>`;

  const grid = root.querySelector('#friend-grid');
  const input = root.querySelector('.friend-search input');

  async function show(load, emptyKey) {
    const mine = ++request;
    grid.innerHTML = '<span class="suggest-skeleton"></span>'.repeat(4);
    try {
      const users = await load();
      if (mine !== request) return;
      grid.innerHTML = users.map(suggestCard).join('') || discoverEmpty(emptyKey);
    } catch {
      if (mine === request) grid.innerHTML = '<p class="friend-empty">Liste yüklenemedi. Sayfayı yenileyip tekrar dene.</p>';
    }
  }
  function setTab(next) {
    tab = next;
    root.querySelectorAll('[data-friend-tab]').forEach((b) => b.classList.toggle('is-active', b.dataset.friendTab === tab));
    show(() => api.discoverUsers(tab, 40), tab);
  }
  setTab(tab);

  let timer;
  input.addEventListener('input', () => {
    clearTimeout(timer);
    const text = input.value.trim();
    timer = setTimeout(() => {
      if (text.length < 2) return setTab(tab);       // arama silinince sekmeye dön
      root.querySelectorAll('[data-friend-tab]').forEach((b) => b.classList.remove('is-active'));
      show(() => api.searchUsers(text), 'search');
    }, 300);
  });

  root.addEventListener('click', async (event) => {
    const next = event.target.closest('[data-friend-tab]')?.dataset.friendTab;
    if (next) {
      input.value = '';
      return setTab(next);
    }
    await waveAt(event);
  });
}

// Arkadaş bul — "Tümü" sayfası (#/friends). Ana sayfadaki üç sekmenin geniş hali: iki sütun kişi kartı.
import { api } from '../api.js';
import { icon } from '../ui.js';
import { DISCOVER_TABS, discoverEmpty, friendCard, waveAt } from './friend-cards.js';

export async function renderFriends(root, { query } = {}) {
  let tab = DISCOVER_TABS.some((t) => t.id === query?.tab) ? query.tab : 'online';

  root.innerHTML = `
    <header class="topbar">
      <a class="icon-btn icon-btn-plain" href="#/home" data-back aria-label="Geri">${icon('chevron-left', 22)}</a>
      <h1 class="page-title">Arkadaş bul</h1>
    </header>
    <div class="seg-tabs" role="tablist">
      ${DISCOVER_TABS.map((t) => `<button class="seg-tab" data-friend-tab="${t.id}" role="tab">${t.label}</button>`).join('')}
    </div>
    <div class="friend-grid" id="friend-grid"></div>`;

  const grid = root.querySelector('#friend-grid');
  async function load(next) {
    tab = next;
    root.querySelectorAll('[data-friend-tab]').forEach((b) => b.classList.toggle('is-active', b.dataset.friendTab === tab));
    grid.innerHTML = '<span class="friend-skeleton"></span>'.repeat(4);
    try {
      const users = await api.discoverUsers(tab, 40);
      if (next !== tab) return;
      grid.innerHTML = users.map((u) => friendCard(u)).join('') || discoverEmpty(tab);
    } catch {
      grid.innerHTML = '<p class="friend-empty">Liste yüklenemedi. Sayfayı yenileyip tekrar dene.</p>';
    }
  }
  load(tab);

  root.addEventListener('click', async (event) => {
    const next = event.target.closest('[data-friend-tab]')?.dataset.friendTab;
    if (next) return load(next);
    await waveAt(event);
  });
}

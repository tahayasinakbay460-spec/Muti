// Panel → Uygulama Teması: bütün kullanıcıların gördüğü renk ve ekrana yağan süs.
// Tema adları backend schemas/settings.py AppearanceSettings, renkler css/themes.css ile aynı kalmalı.
import { api } from '../api.js';

const THEMES = {
  turquoise: ['Turkuaz (Muti)', '#08192a', '#103d52', '#27cfd8'],
  newyear: ['Yılbaşı', '#17070f', '#5a1220', '#ff5a6e'],
  violet: ['Mor', '#110a26', '#38206b', '#a585ff'],
  rose: ['Pembe', '#1c0a17', '#6b1f48', '#ff7ab0'],
  gold: ['Altın', '#141007', '#4f3a10', '#f0b93a'],
  forest: ['Yeşil', '#06170f', '#12513a', '#3fd694'],
};
const EFFECTS = { none: 'Süs yok', snow: '❄️ Kar yağsın', hearts: '💗 Kalp yağsın', confetti: '🎊 Konfeti yağsın' };

export async function appearancePage(main, { toast }) {
  let current = await api.adminAppearance();
  let draft = { ...current };
  const paint = () => {
    const isSame = draft.theme === current.theme && draft.effect === current.effect;
    main.innerHTML = `
      <p class="hint">Seçtiğin görünüm bütün kullanıcılara uygulanır; açık olan uygulamalarda birkaç dakika içinde ya da yeniden açılınca değişir. Oyun masaları kendi renginde kalır.</p>
      <div class="theme-grid">${Object.entries(THEMES).map(([id, [name, bg, top, accent]]) => `
        <button class="card theme-card ${draft.theme === id ? 'is-on' : ''}" data-theme-id="${id}" aria-pressed="${draft.theme === id}">
          <span class="theme-phone" style="background:linear-gradient(${top}, ${bg} 60%)"><i style="background:${accent}"></i><u></u><u></u><b style="background:${accent}"></b></span>
          <strong>${name}</strong>${current.theme === id ? '<span class="tag tag-green">Yayında</span>' : ''}</button>`).join('')}</div>
      <div class="card" style="margin-top:16px"><h2>Ekran süsü</h2>
        <div class="toolbar" style="margin:0">${Object.entries(EFFECTS).map(([id, name]) => `<button class="btn ${draft.effect === id ? 'btn-primary' : ''}" data-effect="${id}" aria-pressed="${draft.effect === id}">${name}</button>`).join('')}</div></div>
      <div class="toolbar" style="margin-top:16px">
        <button class="btn btn-primary" data-save ${isSame ? 'disabled' : ''}>Bütün kullanıcılara uygula</button>
      </div>`;
  };
  main.onclick = async (event) => {
    const theme = event.target.closest('[data-theme-id]');
    const effect = event.target.closest('[data-effect]');
    if (theme) draft.theme = theme.dataset.themeId;
    else if (effect) draft.effect = effect.dataset.effect;
    else if (event.target.closest('[data-save]')) {
      try {
        current = await api.adminSaveAppearance(draft);
        draft = { ...current };
        toast('Tema uygulandı', 'success');
      } catch (error) {
        return toast(error.message, 'error');
      }
    } else return;
    paint();
  };
  paint();
}

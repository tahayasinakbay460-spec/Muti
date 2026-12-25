// Uygulamanın renk teması ve ekrana yağan süs (panel: Uygulama Teması). Sunucu `/app-info` içinde söyler.
// Son seçim telefonda saklanır: açılışta önce eski renk görünüp sonra değişmesin.
// Renkler css/themes.css `html[data-theme=...]`. Oyun, oda, yayın ve sohbette süs gösterilmez.
import { api } from './api.js';

const KEY = 'muti_appearance';
const REFRESH_MS = 5 * 60 * 1000;
const PARTICLES = { snow: ['❄', '•', '•'], hearts: ['♥', '♥', '♡'], confetti: ['■', '●', '▲'] };
const COLORS = { confetti: ['#ffd54a', '#ff6b8b', '#67e3f0', '#8affc1'], hearts: ['#ff6b8b', '#ff9ac0'], snow: ['#ffffff'] };
let loadedAt = 0;

function paintEffect(effect) {
  document.getElementById('fx-fall')?.remove();
  const glyphs = PARTICLES[effect];
  if (!glyphs || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const layer = document.createElement('div');
  layer.id = 'fx-fall';
  layer.setAttribute('aria-hidden', 'true');
  layer.innerHTML = Array.from({ length: 22 }, (_, i) => `<i style="left:${(i * 37) % 100}%;font-size:${7 + (i * 5) % 11}px;color:${COLORS[effect][i % COLORS[effect].length]};animation-duration:${9 + (i * 3) % 9}s;animation-delay:-${(i * 1.7) % 16}s">${glyphs[i % glyphs.length]}</i>`).join('');
  document.querySelector('.device')?.append(layer);
}

function apply({ theme, effect }) {
  document.documentElement.dataset.theme = theme;
  paintEffect(effect);
}

function saved() {
  try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; }
}

async function refresh() {
  if (Date.now() - loadedAt < REFRESH_MS) return;
  loadedAt = Date.now();
  try {
    const { appearance } = await api.getAppInfo();
    const text = JSON.stringify(appearance);
    if (text === localStorage.getItem(KEY)) return;
    localStorage.setItem(KEY, text);
    apply(appearance);
  } catch {
    loadedAt = 0;   // tema kritik değil; uygulamaya dönünce yeniden denenir
  }
}

export function startTheme() {
  const last = saved();
  if (last) apply(last);
  refresh();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
}

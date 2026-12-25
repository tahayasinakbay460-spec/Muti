// Etkinlik afişleri: her tema için kodla çizilmiş sahne (dış görsel yok, telif derdi yok).
// Tema adları backend schemas/engagement.py EventTheme ile aynı; renkler css/events.css `.ev-<tema>`.
import { esc } from './ui.js';

export const EVENT_THEMES = {
  default: { name: 'Muti (turkuaz)', icon: 'trophy' },
  newyear: { name: 'Yılbaşı', icon: 'gift' },
  love: { name: 'Aşk', icon: 'heart' },
  gold: { name: 'Altın', icon: 'crown' },
  ocean: { name: 'Okyanus', icon: 'star' },
  night: { name: 'Gece', icon: 'mic' },
  game: { name: 'Oyun', icon: 'puzzle' },
  launch: { name: 'Açılış', icon: 'fire' },
};

// Yılbaşı: ay, karlı tepeler, ışıklı ağaç
const tree = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})">
  <path d="M0-92 26-50H13L36-14H20L46 24H-46L-20-14h-16L-13-50h-13z" fill="#0f7a5a"/>
  <path d="M0-92 26-50H13L36-14H20L46 24H0z" fill="#0a5c46"/><rect x="-7" y="24" width="14" height="14" fill="#6b3d1e"/>
  <path d="m0-108 5 11 12 1-9 8 3 12-11-6-11 6 3-12-9-8 12-1z" fill="#ffd54a"/>
  ${[[-8, -52, '#ff5b6e'], [9, -34, '#ffd54a'], [-16, -20, '#6fe3ff'], [4, -8, '#ff5b6e'], [22, 8, '#ffd54a'], [-26, 12, '#ff9ad5'], [-2, 14, '#6fe3ff']]
    .map(([cx, cy, c], i) => `<circle class="ev-light" style="animation-delay:${i * 0.23}s" cx="${cx}" cy="${cy}" r="4.500" fill="${c}"/>`).join('')}
</g>`;
const NEWYEAR = `<svg viewBox="0 0 400 200" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
  <circle cx="330" cy="46" r="24" fill="#fff3c9"/><circle cx="330" cy="46" r="40" fill="#fff3c9" opacity=".12"/>
  ${Array.from({ length: 26 }, (_, i) => `<circle cx="${(i * 61) % 400}" cy="${(i * 37) % 130}" r="${1 + (i % 3) * 0.7}" fill="#fff" opacity="${0.35 + (i % 4) * 0.15}"/>`).join('')}
  <path d="M0 152c60-34 120-30 190-8s150 8 210-18v74H0z" fill="#bfe0f5"/>
  ${tree(300, 146, 1)}${tree(364, 152, 0.62)}${tree(246, 150, 0.5)}
  <path d="M0 176c80-22 170-20 240-6s120 4 160-8v38H0z" fill="#fff"/></svg>`;

export function posterArt(theme) {
  if (theme === 'newyear') return `<span class="ev-scene">${NEWYEAR}</span>`;
  const { icon } = EVENT_THEMES[theme] || EVENT_THEMES.default;
  return `<span class="ev-scene"><i class="ev-ring"></i><i class="ev-ring is-2"></i><img class="ev-icon" src="assets/icons3d/${icon}.webp" alt="" /></span>`;
}

export const posterClass = (event) => `ev-${EVENT_THEMES[event.theme] ? event.theme : 'default'}`;

// Küçük afiş (ana sayfa kartı): sahne + başlık
export const posterTile = (event, text) => `
  <a class="ev-tile ${posterClass(event)}" href="#/event/${event.id}">
    ${posterArt(event.theme)}<b>${esc(event.title)}</b><small>${esc(text)}</small></a>`;

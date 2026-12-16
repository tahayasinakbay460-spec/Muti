// Ana sayfa oyun kartlarının çizimleri (2026-12-07). Kullanıcının kendi taslağındaki "oyun kutusu" görünümü:
// üstte düz renkli, kalın konturlu bir çizim (SVG), altında altın renkli kalın oyun yazısı (CSS: .game-logo).
// Hepsi kendi çizimimiz: dışarıdan görsel yok, her ekranda keskin.
const INK = '#3b1d0e';   // çizimlerin kontur rengi (yazının gölgesiyle aynı aile)

const tile = (x, n, color, rot) => `
  <g transform="rotate(${rot} ${x + 13} 40)">
    <rect x="${x}" y="18" width="26" height="38" rx="5" fill="#fff8e6" stroke="${INK}" stroke-width="2.5"/>
    <text x="${x + 13}" y="38" text-anchor="middle" font-size="17" font-weight="900" font-family="Lilita One, sans-serif" fill="${color}">${n}</text>
    <circle cx="${x + 13}" cy="48" r="3" fill="${color}"/>
  </g>`;

const die = (x, y, size, rot, pips) => {
  const p = size / 4;
  const spots = pips.map(([c, r]) => `<circle cx="${x + p * c}" cy="${y + p * r}" r="${size / 11}" fill="${INK}"/>`).join('');
  return `<g transform="rotate(${rot} ${x + size / 2} ${y + size / 2})"><rect x="${x}" y="${y}" width="${size}" height="${size}" rx="${size / 5}" fill="#fff" stroke="${INK}" stroke-width="2.5"/>${spots}</g>`;
};

const card = (x, y, rot, rank, suit, color) => `
  <g transform="rotate(${rot} ${x + 15} ${y + 21})">
    <rect x="${x}" y="${y}" width="30" height="42" rx="4" fill="#fff" stroke="${INK}" stroke-width="2.5"/>
    <text x="${x + 6}" y="${y + 13}" font-size="11" font-weight="900" font-family="Lilita One, sans-serif" fill="${color}">${rank}</text>
    <text x="${x + 15}" y="${y + 32}" text-anchor="middle" font-size="17" fill="${color}">${suit}</text>
  </g>`;

const ball = (cx, cy, r, color, n, striped = false) => `
  <circle cx="${cx}" cy="${cy}" r="${r}" fill="${striped ? '#fff' : color}" stroke="${INK}" stroke-width="2.5"/>
  ${striped ? `<clipPath id="ball-${n}"><circle cx="${cx}" cy="${cy}" r="${r - 1.2}"/></clipPath><rect x="${cx - r}" y="${cy - r * 0.5}" width="${2 * r}" height="${r}" fill="${color}" clip-path="url(#ball-${n})"/>` : ''}
  <circle cx="${cx}" cy="${cy}" r="${r * 0.48}" fill="#fff"/>
  <text x="${cx}" y="${cy + r * 0.2}" text-anchor="middle" font-size="${r * 0.62}" font-weight="900" font-family="Lilita One, sans-serif" fill="${INK}">${n}</text>
  <ellipse cx="${cx - r * 0.35}" cy="${cy - r * 0.45}" rx="${r * 0.22}" ry="${r * 0.12}" fill="#fff" opacity=".55"/>`;

const pawn = (x, color) => `
  <path d="M${x} 62 q0 -16 10 -20 a9 9 0 1 1 10 0 q10 4 10 20 z" fill="${color}" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>
  <ellipse cx="${x + 11}" cy="31" rx="3" ry="2" fill="#fff" opacity=".6"/>`;

const svg = (body) => `<svg viewBox="0 0 100 70" aria-hidden="true">${body}</svg>`;

export const GAME_ART = {
  okey101: svg(`<path d="M14 20 l2 -5 l2 5 l5 2 l-5 2 l-2 5 l-2 -5 l-5 -2 z M86 26 l1.5 -4 l1.5 4 l4 1.5 l-4 1.5 l-1.5 4 l-1.5 -4 l-4 -1.5 z" fill="#fff3b0"/>
    ${tile(15, 7, '#e0812a', -10)}${tile(37, 8, '#1f8fd8', 0)}${tile(59, 9, '#e23d4f', 10)}`),
  backgammon: svg(`<rect x="16" y="12" width="68" height="48" rx="6" fill="#fff1cf" stroke="${INK}" stroke-width="3"/>
    <path d="M20 16 l5 16 l5 -16 z M32 16 l5 16 l5 -16 z M58 16 l5 16 l5 -16 z M70 16 l5 16 l5 -16 z" fill="#d94a3a"/>
    <path d="M26 16 l5 16 l5 -16 z M64 16 l5 16 l5 -16 z" fill="#2f8f6a"/>
    <line x1="50" y1="12" x2="50" y2="60" stroke="${INK}" stroke-width="2.5"/>
    ${die(27, 34, 20, -10, [[1, 1], [3, 3], [2, 2]])}${die(52, 33, 20, 8, [[1, 1], [3, 1], [1, 3], [3, 3]])}`),
  batak: svg(`${card(22, 16, -14, 'K', '♥', '#e23d4f')}${card(48, 12, 10, 'A', '♠', '#1d1d2b')}
    <path d="M56 8 l4 4 l4 -6 l4 6 l4 -4 l-2 8 h-12 z" fill="#ffd84d" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>`),
  billiards: svg(`<line x1="12" y1="62" x2="44" y2="42" stroke="#f3d48a" stroke-width="5" stroke-linecap="round"/>
    <line x1="12" y1="62" x2="20" y2="57" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>
    ${ball(28, 32, 12, '#f2b51f', 9, true)}${ball(72, 32, 12, '#2fb38a', 6)}${ball(50, 30, 16, '#1d1d2b', 8)}`),
  ludo: svg(`${pawn(16, '#3cc26a')}${pawn(54, '#ef4f5a')}${die(36, 8, 26, 12, [[1, 1], [3, 1], [2, 2], [1, 3], [3, 3]])}`),
  wordconnect: svg(`<circle cx="50" cy="38" r="27" fill="#fff8e6" stroke="${INK}" stroke-width="3"/>
    <path d="M38 26 L62 26 L50 50" fill="none" stroke="#21a7c4" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
    ${[['K', 38, 26], ['E', 62, 26], ['L', 50, 50]].map(([l, x, y]) => `<circle cx="${x}" cy="${y}" r="9" fill="#21a7c4" stroke="${INK}" stroke-width="2"/><text x="${x}" y="${y + 4.5}" text-anchor="middle" font-size="13" font-family="Lilita One, sans-serif" fill="#fff">${l}</text>`).join('')}`),
  connect4: svg(`<rect x="20" y="12" width="60" height="48" rx="6" fill="#2f63e0" stroke="${INK}" stroke-width="3"/>
    ${[0, 1, 2].flatMap((r) => [0, 1, 2, 3].map((c) => {
      const color = ['..yr', '.ryr', 'ryyr'][r][c];
      const fill = color === 'r' ? '#ef4f5a' : color === 'y' ? '#ffd84d' : '#163a9c';
      return `<circle cx="${30 + c * 13.3}" cy="${23 + r * 13.5}" r="5.2" fill="${fill}" stroke="${INK}" stroke-width="1.5"/>`;
    })).join('')}`),
  soccer: svg(`<rect x="14" y="14" width="72" height="46" rx="6" fill="#169a8a" stroke="${INK}" stroke-width="3"/>
    <line x1="50" y1="14" x2="50" y2="60" stroke="#e9fffb" stroke-width="2"/><circle cx="50" cy="37" r="9" fill="none" stroke="#e9fffb" stroke-width="2"/>
    <circle cx="30" cy="30" r="8" fill="#3fe0dc" stroke="${INK}" stroke-width="2"/><circle cx="70" cy="44" r="8" fill="#ffc53d" stroke="${INK}" stroke-width="2"/>
    <circle cx="52" cy="36" r="5" fill="#fff" stroke="${INK}" stroke-width="2"/>`),
  draw: svg(`<rect x="18" y="12" width="56" height="46" rx="5" fill="#fffdf6" stroke="${INK}" stroke-width="3"/>
    <path d="M26 46 q10 -22 20 -6 t20 -10" fill="none" stroke="#e23d4f" stroke-width="4" stroke-linecap="round"/>
    <path d="M70 18 l12 12 l-26 26 l-14 3 l3 -14 z" fill="#ffd84d" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>`),
  more: svg(`<rect x="22" y="22" width="56" height="34" rx="17" fill="#8c6bff" stroke="${INK}" stroke-width="3"/>
    <path d="M36 33 v12 M30 39 h12" stroke="#fff" stroke-width="4" stroke-linecap="round"/>
    <circle cx="62" cy="35" r="3.5" fill="#ffd84d"/><circle cx="68" cy="42" r="3.5" fill="#ef4f5a"/>`),
};

// Kartın üstündeki kalın oyun yazısı ("OKEY 101", "TAVLA")
export const GAME_LOGO = {
  okey101: 'OKEY 101', backgammon: 'TAVLA', batak: 'BATAK', billiards: 'BİLARDO', ludo: 'LUDO',
  wordconnect: 'KELİME', connect4: 'DÖRT BAĞLA', soccer: 'FUTBOL', draw: 'ÇİZ TAHMİN', more: 'DAHA FAZLA',
};

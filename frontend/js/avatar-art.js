// Fotoğrafı olmayan kullanıcının çizim avatarı ve botların robot yüzü. Resim dosyası yok: SVG metni kurulur,
// `data:` adresi olarak <img>'e verilir. Kimin hangi çizimi alacağı numarasından (id) çıkar: kişi hep aynı görünür.

const BACKGROUNDS = [['#2fb9c9', '#12607d'], ['#f2a65a', '#b8552f'], ['#6f9bf0', '#2f4f9e'], ['#e98a9a', '#9c3d5c'], ['#7cc48a', '#2c7a5b'], ['#e7c36a', '#a4752a'], ['#8fa6b8', '#445b70']];
const SKINS = ['#f6d0b1', '#eab98f', '#d29a6c', '#a56e46'];
const HAIRS = ['#2b1c17', '#4a2c1a', '#7a4a24', '#1b1d24', '#b8793a'];
const SHIRTS = ['#f4f6f8', '#1f2f3f', '#d9534f', '#2f6fb0', '#e8b04a', '#3a8f72'];

// Saçın başın arkasında kalan parçası (uzun saç) ve önündeki parçası
const HAIR_STYLES = [
  { front: 'M37 52c-2-20 9-30 24-30s25 10 22 29c-3-8-7-12-11-14-9 5-20 5-27 2-4 3-7 7-8 13z' },
  { back: 'M34 54c0-22 11-33 26-33s26 11 26 33v30c0 5-8 7-12 7H46c-4 0-12-2-12-7z', front: 'M38 53c0-17 8-26 22-26s22 9 22 26c-4-9-12-14-19-16-5 7-15 12-25 16z' },
  { front: 'M37 50c-5-9 1-19 8-20 3-7 13-9 18-5 8-2 17 4 17 11 6 3 6 11 3 15-3-6-6-8-9-9-5 3-10 1-13-1-4 4-10 4-13 1-5 1-9 4-11 8z' },
  { back: 'M52 20a9 9 0 1 1 17 0z', front: 'M37 52c-1-20 9-29 23-29s24 9 23 29c-4-10-12-16-23-16s-19 6-23 16z' },
  { front: 'M36 46c1-16 11-24 24-24s23 8 24 24l8 3c1 2 0 4-3 4H38c-2 0-3-3-2-7z' },
];

const cache = new Map();
const pick = (list, n) => list[n % list.length];
const toUri = (svg) => `data:image/svg+xml,${encodeURIComponent(svg)}`;
const wrap = (id, [a, b], body) => toUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><defs><radialGradient id="${id}" cx=".35" cy=".25" r="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></radialGradient></defs><rect width="120" height="120" fill="url(#${id})"/>${body}</svg>`);

function person(n) {
  const skin = pick(SKINS, Math.floor(n / 3));
  const hair = pick(HAIRS, Math.floor(n / 2));
  const style = pick(HAIR_STYLES, n);
  return wrap('p', pick(BACKGROUNDS, n), `
    ${style.back ? `<path d="${style.back}" fill="${hair}"/>` : ''}
    <path d="M14 122c2-25 20-35 46-35s44 10 46 35z" fill="${pick(SHIRTS, Math.floor(n / 5) + n)}"/>
    <path d="M50 72h20v14c0 13-20 13-20 0z" fill="${skin}"/><path d="M50 79c6 5 14 5 20 0v-5H50z" fill="#000" opacity=".14"/>
    <ellipse cx="60" cy="55" rx="21.500" ry="25" fill="${skin}"/>
    <path d="${style.front}" fill="${hair}"/>
    <path d="M47 50q4-3 8 0M65 50q4-3 8 0" fill="none" stroke="${hair}" stroke-width="2.200" stroke-linecap="round"/>
    <circle cx="51" cy="57" r="2.700" fill="#23201f"/><circle cx="69" cy="57" r="2.700" fill="#23201f"/>
    <path d="M52 67q8 7 16 0" fill="none" stroke="#7c3b2c" stroke-width="2.600" stroke-linecap="round"/>`);
}

const BOT_COLORS = [['#2a5f78', '#0d2938'], ['#7a4a2c', '#341a0c'], ['#4a5f8f', '#1b2748'], ['#3d7560', '#12332a']];
function robot(n) {
  return wrap('r', pick(BOT_COLORS, n), `
    <path d="M60 30V17" stroke="#c9d6dd" stroke-width="4"/><circle cx="60" cy="15" r="6" fill="#ffcf5a"/>
    <path d="M22 122c0-20 14-30 38-30s38 10 38 30z" fill="#aebfc9"/><path d="M48 84h24v12H48z" fill="#7f939f"/>
    <rect x="18" y="50" width="9" height="20" rx="4" fill="#8fa3ae"/><rect x="93" y="50" width="9" height="20" rx="4" fill="#8fa3ae"/>
    <rect x="26" y="30" width="68" height="57" rx="20" fill="#eaf1f4"/><rect x="34" y="41" width="52" height="33" rx="14" fill="#10222d"/>
    <circle cx="48" cy="55" r="5.500" fill="#6ff0e6"/><circle cx="72" cy="55" r="5.500" fill="#6ff0e6"/>
    <path d="M52 65q8 5 16 0" fill="none" stroke="#6ff0e6" stroke-width="2.600" stroke-linecap="round"/>`);
}

export function avatarArt(user) {
  const n = Math.abs(Number(user?.id) || 0);
  const key = `${user?.is_bot ? 'bot' : 'p'}${n}`;
  if (!cache.has(key)) cache.set(key, user?.is_bot ? robot(n) : person(n));
  return cache.get(key);
}

// Parmak Futbolu dizilişi: hazır düzenler, oyuncunun kendi kurduğu düzen ve sahada sürükleyerek düzenleme paneli.
// Koordinat oyuncunun kendi gözünden: x soldan sağa (0-1000), y kendi kale çizgisinden ileriye uzaklık.
// Liste ve kurallar sunucudakiyle aynı olmalı (backend app/games/soccer_formations.py; test karşılaştırır);
// son sözü sunucu söyler, buradaki denetim yalnızca oyuncuya hemen göstermek için.
import { openSheet, toast } from '../ui.js';

export const PRESETS = [
  { id: 'box', name: 'Kutu', desc: 'Dengeli', spots: [[500, 110], [375, 300], [625, 300], [270, 600], [730, 600]] },
  { id: 'wings', name: 'Kanatlar', desc: 'Yanlar kapalı', spots: [[500, 110], [375, 300], [625, 300], [150, 520], [850, 520]] },
  { id: 'attack', name: 'Hücum', desc: 'İki forvet önde', spots: [[500, 110], [375, 300], [625, 300], [250, 680], [750, 680]] },
  { id: 'diagonal', name: 'Çapraz', desc: 'Şaşırtmalı', spots: [[500, 110], [375, 300], [625, 300], [250, 560], [700, 640]] },
  { id: 'chain', name: 'Zincir', desc: 'Dörtlü savunma', spots: [[500, 100], [200, 300], [400, 300], [600, 300], [800, 300]] },
  { id: 'twin', name: 'Çift kaleci', desc: 'Kalede iki pul', spots: [[400, 110], [600, 110], [500, 330], [280, 600], [720, 600]] },
  { id: 'hammer', name: 'Çekiç', desc: 'Ortadan baskı', spots: [[500, 110], [375, 300], [625, 300], [375, 560], [625, 560]] },
];

const W = 1000;
const HALF = 790;
const RP = 68;
const MIN_GAP = 138;
const BALL_GAP = 210;
const BOX_W = 780;
const BOX_H = 270;
const MAX_IN_BOX = 2;

const CHOICE_KEY = 'muti_soccer_formation';     // seçili düzen: hazır düzenin id'si ya da 'custom'
const CUSTOM_KEY = 'muti_soccer_custom';        // kendi kurduğum düzen

const copy = (spots) => spots.map((s) => [...s]);
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
export const clampSpot = ([x, y]) => [Math.round(clamp(x, RP, W - RP)), Math.round(clamp(y, RP, HALF - RP))];

// Diziliş kurala uygun mu? Uygunsa null, değilse oyuncuya gösterilecek sebep
export function formationProblem(spots) {
  if (!Array.isArray(spots) || spots.length !== 5 || spots.some((s) => !Array.isArray(s) || s.length !== 2 || !s.every(Number.isFinite))) return 'Dizilişte 5 pul olmalı';
  if (spots.some((s) => clampSpot(s).some((v, i) => v !== s[i]))) return 'Pullar kendi yarı sahanda olmalı';
  if (spots.some(([x, y]) => Math.hypot(x - W / 2, y - HALF) < BALL_GAP)) return 'Pullar topa bu kadar yakın başlayamaz';
  if (spots.some((a, i) => spots.some((b, k) => k > i && Math.hypot(a[0] - b[0], a[1] - b[1]) < MIN_GAP))) return 'Pullar üst üste gelemez';
  if (spots.filter(([x, y]) => Math.abs(x - W / 2) < BOX_W / 2 && y < BOX_H).length > MAX_IN_BOX) return 'Ceza sahasında en fazla 2 pul durabilir';
  return null;
}

function savedCustom() {
  try {
    const spots = JSON.parse(localStorage.getItem(CUSTOM_KEY));
    return formationProblem(spots) ? null : spots;
  } catch { return null; }
}

export function savedFormation() {
  let id = null;
  try { id = localStorage.getItem(CHOICE_KEY); } catch { /* depolama kapalı: varsayılan */ }
  const custom = id === 'custom' && savedCustom();
  if (custom) return { id, name: 'Kendi dizilişim', spots: custom };
  const preset = PRESETS.find((p) => p.id === id) || PRESETS[0];
  return { ...preset, spots: copy(preset.spots) };
}

function save(id, spots) {
  try {
    localStorage.setItem(CHOICE_KEY, id);
    if (id === 'custom') localStorage.setItem(CUSTOM_KEY, JSON.stringify(spots));
  } catch { /* bu maçlık */ }
}

// Küçük önizleme (seçim kartı ve giriş ekranındaki tuş)
export function miniPitch(spots) {
  return `<svg class="scf-mini" viewBox="0 0 1000 790" aria-hidden="true"><rect width="1000" height="790" rx="60"/>
    <path d="M110 790V520H890V790"/>${spots.map(([x, y]) => `<circle cx="${x}" cy="${HALF - y}" r="84"/>`).join('')}</svg>`;
}

// Düzenleme paneli. `onSave(spots)`: kaydedince; `note`: üstteki açıklama
export function openFormationSheet({ onSave, note = 'Hazır bir düzen seç ya da pulları sürükleyip kendin diz.' } = {}) {
  const start = savedFormation();
  let id = start.id;
  let spots = start.spots;
  let custom = savedCustom();
  let drag = null;                 // { index, from, dx, dy }

  const sheet = openSheet(`
    <h2 class="sheet-title">Dizilişim</h2>
    <p class="scf-note">${note}</p>
    <svg class="scf-pitch" viewBox="-14 -60 1028 920" role="img" aria-label="Kendi yarı saham">
      <rect class="scf-grass" x="0" y="0" width="1000" height="790"/>
      <path class="scf-line" d="M0 0H1000V790H0Z M110 790V520H890V790 M200 790V675H800V790 M350 0A150 150 0 0 0 650 0"/>
      <path class="scf-goal" d="M240 790V850H760V790"/>
      <circle class="scf-ball" cx="500" cy="0" r="40"/>
      ${spots.map((_, i) => `<g class="scf-disc" data-disc="${i}"><circle r="${RP}"/><circle class="scf-ring" r="48"/></g>`).join('')}
    </svg>
    <p class="scf-msg" role="status"></p>
    <div class="scf-list"></div>
    <button class="play-big is-main scf-save" data-scf-save><b>Kaydet</b></button>`, { className: 'sheet-dark scf-sheet' });

  const svg = sheet.el.querySelector('.scf-pitch');
  const msg = sheet.el.querySelector('.scf-msg');
  const list = sheet.el.querySelector('.scf-list');

  const paintDiscs = () => {
    const bad = formationProblem(spots);
    svg.querySelectorAll('[data-disc]').forEach((el, i) => {
      el.setAttribute('transform', `translate(${spots[i][0]} ${HALF - spots[i][1]})`);
      el.classList.toggle('is-drag', drag?.index === i);
      el.classList.toggle('is-bad', drag?.index === i && Boolean(bad));
    });
    msg.textContent = bad || '';
  };
  const paintList = () => {
    const cards = [...PRESETS, ...(custom ? [{ id: 'custom', name: 'Kendi dizilişim', desc: 'Senin düzenin', spots: custom }] : [])];
    list.innerHTML = cards.map((c) => `<button class="scf-card ${c.id === id ? 'is-on' : ''}" data-scf="${c.id}" aria-pressed="${c.id === id}">
      ${miniPitch(c.spots)}<b>${c.name}</b><small>${c.desc}</small></button>`).join('');
  };
  const showChosen = () => list.querySelector('.is-on')?.scrollIntoView({ block: 'nearest', inline: 'center' });

  const at = (event) => {
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse());
    return [p.x, HALF - p.y];
  };
  svg.addEventListener('pointerdown', (event) => {
    if (drag) return;
    const [x, y] = at(event);
    const near = spots.map((s, i) => [Math.hypot(s[0] - x, s[1] - y), i]).sort((a, b) => a[0] - b[0])[0];
    if (near[0] > RP * 1.6) return;
    event.preventDefault();
    svg.setPointerCapture?.(event.pointerId);
    const s = spots[near[1]];
    drag = { index: near[1], from: [...s], dx: s[0] - x, dy: s[1] - y };
    paintDiscs();
  });
  svg.addEventListener('pointermove', (event) => {
    if (!drag) return;
    const [x, y] = at(event);
    spots[drag.index] = clampSpot([x + drag.dx, y + drag.dy]);
    paintDiscs();
  });
  const drop = () => {
    if (!drag) return;
    const { index, from } = drag;
    const bad = formationProblem(spots);
    if (bad) spots[index] = from;                 // olmaz bir yere bıraktı: pul eski yerine döner
    const moved = spots[index][0] !== from[0] || spots[index][1] !== from[1];
    drag = null;
    paintDiscs();
    msg.textContent = bad || '';
    if (!moved) return;
    id = 'custom';
    custom = copy(spots);
    paintList();
    showChosen();
  };
  svg.addEventListener('pointerup', drop);
  svg.addEventListener('pointercancel', drop);

  sheet.el.addEventListener('click', (event) => {
    const card = event.target.closest('[data-scf]');
    if (card) {
      id = card.dataset.scf;
      spots = copy(id === 'custom' ? custom : PRESETS.find((p) => p.id === id).spots);
      paintDiscs();
      paintList();
      return;
    }
    if (!event.target.closest('[data-scf-save]')) return;
    save(id, spots);
    sheet.close();
    if (onSave) onSave(copy(spots));
    else toast('Dizilişin kaydedildi');
  });

  paintDiscs();
  paintList();
  requestAnimationFrame(showChosen);
  return sheet;
}

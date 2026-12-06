// Oyun tahtalarının çizimi (yalnızca HTML üretir; kurallar sunucuda). Hızlı oyun ekranı kullanır;
// oda masaları ileride buna geçecek. Yeni oyun = buraya bir çizim fonksiyonu + GAME_VIEWS kaydı.
import { esc } from '../ui.js';
import { backgammonView } from './backgammon.js';
import { okeyView } from './okey.js';
import { ludoView } from './ludo.js';
import { batakView } from './batak.js';
import { wordView } from './wordconnect.js';
import { billiardsView } from './billiards.js';

export const RPS_OPTIONS = [
  { id: 'rock', emoji: '✊', label: 'Taş' },
  { id: 'paper', emoji: '✋', label: 'Kağıt' },
  { id: 'scissors', emoji: '✌️', label: 'Makas' },
];
const RPS_EMOJI = Object.fromEntries(RPS_OPTIONS.map((o) => [o.id, o.emoji]));

// Dört Bağla: 6×7. Son atılan taş "düşme" animasyonuyla gelir, kazanan dörtlü parlar.
// Tahtaya dokunulan hücrenin SÜTUNUNA oynanır (taş en alta düşer).
function connect4(match, { canMove }) {
  const { board, last, line } = match.state;
  const winCells = new Set((line || []).map(([r, c]) => `${r}:${c}`));
  const mine = match.me;
  return `
    <div class="c4-board play-c4 ${canMove ? 'can-play' : ''}" style="--rows:${board.length}">
      ${board.map((row, r) => row.map((cell, c) => {
        const isLast = last && last[0] === r && last[1] === c;
        const cls = [
          `c4-cell c4-${cell}`,
          isLast ? 'c4-drop' : '',
          winCells.has(`${r}:${c}`) ? 'c4-win' : '',
        ].join(' ');
        return `<button class="${cls}" data-move="${c}" style="--drop:${r + 1}" ${canMove ? '' : 'disabled'} aria-label="${c + 1}. sütun"></button>`;
      }).join('')).join('')}
    </div>
    <p class="play-legend"><i class="c4-dot c4-${mine + 1}"></i> senin taşın</p>`;
}

// Taş-Kağıt-Makas: skor, son turun açılan seçimleri, benim seçimim, seçim düğmeleri
function rps(match, { canMove }) {
  const { scores, last_round: last, chosen, my_choice: myChoice } = match.state;
  const me = match.me;
  const rival = 1 - me;
  const reveal = last ? `
    <div class="rps-reveal" data-key="${match.state.round}">
      <i>${RPS_EMOJI[last.choices[me]]}</i><span>VS</span><i>${RPS_EMOJI[last.choices[rival]]}</i>
      <small>${last.winner === null ? 'Berabere' : last.winner === me ? 'Bu turu aldın!' : 'Bu tur rakibin'}</small>
    </div>` : '<div class="rps-reveal is-empty"><small>Üç turdan ikisini alan kazanır</small></div>';
  return `
    <div class="play-rps">
      <div class="rps-score"><b>${scores[me]}</b><span>—</span><b>${scores[rival]}</b></div>
      ${reveal}
      <p class="rps-wait">${match.status !== 'playing' ? '' : myChoice
        ? `Seçimin: ${RPS_EMOJI[myChoice]} · ${chosen[rival] ? 'açılıyor…' : 'rakip düşünüyor…'}`
        : chosen[rival] ? '<b>Rakip seçti!</b> Sıra sende.' : 'Seçimini yap'}</p>
      <div class="rps-choices play-rps-choices">
        ${RPS_OPTIONS.map((o) => `<button data-move="${o.id}" ${canMove ? '' : 'disabled'} class="${myChoice === o.id ? 'is-picked' : ''}"><i>${o.emoji}</i>${esc(o.label)}</button>`).join('')}
      </div>
    </div>`;
}

export const GAME_VIEWS = {
  connect4: { render: connect4, icon: '🔴', hint: 'Yatay, dikey ya da çapraz dört taşını yan yana getir.' },
  rps: { render: rps, icon: '✂️', hint: 'Aynı anda seçersiniz; üç turdan ikisini alan kazanır.' },
  backgammon: backgammonView,
  okey101: okeyView,
  ludo: ludoView,
  batak: batakView,
  wordconnect: wordView,
  billiards: billiardsView,
};

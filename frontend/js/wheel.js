// Şans çarkı paneli: çarkı çizer, çevirince sonucu SUNUCU çeker (backend services/wheel_service.py),
// çark o dilimde duracak şekilde döner. Coin ve eşya kazancı sunucuda hesaba yazılır.
import { api } from './api.js';
import { esc, toast, openSheet, formatCoins } from './ui.js';

const COLORS = ['#7a63ff', '#ff5fae', '#3ee8b0', '#ffb347', '#4fd1ff', '#b14bff', '#ff6a5f', '#ffcf3d'];

function wheelSvg(prizes) {
  const step = 360 / prizes.length;
  const point = (deg, r) => {
    const rad = ((deg - 90) * Math.PI) / 180;
    return `${(100 + r * Math.cos(rad)).toFixed(2)} ${(100 + r * Math.sin(rad)).toFixed(2)}`;
  };
  return `<svg viewBox="0 0 200 200" class="wheel-disc" aria-hidden="true">
    ${prizes.map((p, i) => {
      const start = i * step;
      const end = start + step;
      const mid = start + step / 2;
      const [lx, ly] = point(mid, 64).split(' ');
      return `<path d="M100 100 L${point(start, 96)} A96 96 0 0 1 ${point(end, 96)} Z" fill="${COLORS[i % COLORS.length]}" stroke="#1f1c30" stroke-width="1.5"/>
        <text x="${lx}" y="${ly}" text-anchor="middle" dominant-baseline="middle" font-size="18" transform="rotate(${mid} ${lx} ${ly})">${p.emoji}</text>`;
    }).join('')}
    <circle cx="100" cy="100" r="16" fill="#1f1c30" stroke="#fff" stroke-width="3"/>
  </svg>`;
}

export async function openWheelSheet({ me }) {
  let wheel;
  try {
    wheel = await api.getWheel();
  } catch (error) {
    toast(error.message, 'error');
    return null;
  }
  let rotation = 0;
  let spinning = false;
  const sheet = openSheet(`
    <div class="sheet-body wheel-sheet">
      <h2 class="sheet-title">🎡 Şans çarkı</h2>
      <div class="wheel-wrap"><i class="wheel-pointer"></i><div class="wheel-rotor">${wheelSvg(wheel.prizes)}</div></div>
      <p class="wheel-result" aria-live="polite">Çevir ve kazan: coin ya da çerçeve!</p>
      <button class="btn btn-primary btn-block" data-spin>Çevir · <span class="coin coin-sm"></span> ${formatCoins(wheel.cost)}</button>
      <small class="muted wheel-balance">Bakiyen: ${formatCoins(me.coin_balance)} coin</small>
      <details class="wheel-odds"><summary>Ödüller</summary>${wheel.prizes.map((p) => `<span>${p.emoji} ${esc(p.label)}</span>`).join('')}</details>
    </div>`, { className: 'sheet-dark' });
  const rotor = sheet.el.querySelector('.wheel-rotor');
  const resultEl = sheet.el.querySelector('.wheel-result');
  sheet.el.querySelector('[data-spin]').addEventListener('click', async (event) => {
    if (spinning) return;
    spinning = true;
    const button = event.currentTarget;
    button.disabled = true;
    try {
      const result = await api.spinWheel();
      const step = 360 / wheel.prizes.length;
      // Dilimin ortası üstteki oka gelsin: birkaç tam tur + hedef açı
      const target = 360 - (result.prize_index * step + step / 2);
      rotation += 360 * 5 + ((target - (rotation % 360)) + 360) % 360;
      rotor.style.transform = `rotate(${rotation}deg)`;
      await new Promise((resolve) => setTimeout(resolve, 4200));
      me.coin_balance = result.coin_balance;
      resultEl.textContent = result.coins_won || result.prize.label.includes('çerçeve')
        ? `${result.prize.emoji} ${result.prize.label} kazandın!`
        : '🍀 Bu sefer olmadı, tekrar dene!';
      sheet.el.querySelector('.wheel-balance').textContent = `Bakiyen: ${formatCoins(me.coin_balance)} coin`;
    } catch (error) {
      toast(error.code === 'insufficient_balance' ? 'Coin bakiyen yetersiz.' : error.message, 'error');
    } finally {
      spinning = false;
      button.disabled = false;
    }
  });
  return sheet;
}

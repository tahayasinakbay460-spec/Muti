// Kırmızı zarf (coin yağmuru): odada/yayında sağ kenarda duran zarflar ve zarf bırakma paneli.
// Parayı sunucu yönetir (backend services/red_packet_service.py): bırakırken coin düşer, açılınca odadakiler
// kapar, payı sunucu rastgele seçer; süresi dolan zarfın kalanı gönderene döner.
import { api } from './api.js';
import { esc, icon, toast, openSheet, formatCoins, avatarImg } from './ui.js';
import { clockOffset } from './music-sync.js';

// Odaya bağlanan zarf yığını. stackEl: zarfların çizileceği kutu, addLine: sohbete sistem satırı.
export function mountRedPackets({ roomId, channel, stackEl, me, addLine }) {
  const packets = new Map();   // id → zarf
  const claimed = new Set();   // bu cihazdan kaptıklarım
  let offset = 0;
  let timer = null;

  const secondsToOpen = (p) => Math.ceil((new Date(p.opens_at).getTime() - (Date.now() - offset)) / 1000);

  function paint() {
    const visible = [...packets.values()].filter((p) => p.remaining_count > 0 && !claimed.has(p.id)
      && new Date(p.expires_at).getTime() > Date.now() - offset);
    stackEl.hidden = !visible.length;
    stackEl.innerHTML = visible.map((p) => {
      const wait = secondsToOpen(p);
      return `
        <button class="red-packet ${wait > 0 ? 'is-waiting' : 'is-open'}" data-packet="${p.id}" aria-label="Kırmızı zarf">
          <span class="red-packet-face">${avatarImg(p.sender, 'avatar-xs')}<b>${wait > 0 ? wait : 'Aç'}</b></span>
          <small>${p.remaining_count}/${p.count}</small>
        </button>`;
    }).join('');
    clearTimeout(timer);
    if (visible.some((p) => secondsToOpen(p) > 0) || visible.length) timer = setTimeout(paint, 1000);
  }

  function add(packet) {
    offset = clockOffset(packet.server_time);
    packets.set(packet.id, packet);
    paint();
  }

  stackEl.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-packet]');
    if (!button) return;
    const packet = packets.get(Number(button.dataset.packet));
    if (!packet) return;
    if (secondsToOpen(packet) > 0) return toast(`Zarf ${secondsToOpen(packet)} saniye sonra açılacak`);
    button.disabled = true;
    try {
      const result = await api.claimRedPacket(roomId, packet.id);
      claimed.add(packet.id);
      me.coin_balance = result.coin_balance;
      toast(`🧧 ${formatCoins(result.coins)} coin kaptın!`, 'success');
    } catch (error) {
      if (['already_claimed', 'packet_empty', 'packet_expired'].includes(error.code)) claimed.add(packet.id);
      toast(error.message, 'error');
    }
    paint();
  });

  const onNew = ({ packet }) => {
    add(packet);
    addLine?.(`🧧 <b>${esc(packet.sender.display_name)}</b> odaya ${formatCoins(packet.total_coins)} coinlik kırmızı zarf bıraktı! (${packet.count} kişi kapabilir)`);
  };
  const onClaimed = ({ packet_id: id, user, coins, remaining_count: left }) => {
    const packet = packets.get(id);
    if (packet) packet.remaining_count = left;
    addLine?.(`🧧 <b>${esc(user.display_name)}</b> zarftan ${formatCoins(coins)} coin kaptı`);
    paint();
  };
  channel.on('room:red_packet', onNew).on('room:red_packet_claimed', onClaimed);
  const load = () => api.listRedPackets(roomId).then((list) => list.forEach(add)).catch(() => {});
  channel.on('connection:reopened', load);
  load();

  return {
    dispose() {
      clearTimeout(timer);
      channel.off?.('room:red_packet', onNew);
      channel.off?.('room:red_packet_claimed', onClaimed);
      channel.off?.('connection:reopened', load);
    },
  };
}

// Zarf bırakma paneli
export function openRedPacketSheet({ roomId, me }) {
  let coins = 1000;
  let count = 10;
  const sheet = openSheet(`
    <div class="sheet-body red-packet-sheet">
      <h2 class="sheet-title">🧧 Kırmızı zarf bırak</h2>
      <p class="muted">Odadakiler 5 saniye sonra kapmaya başlar, coin rastgele bölünür. 3 dakikada kapılmayan kısım sana geri döner.</p>
      <b>Toplam coin</b>
      <div class="chips" data-pick="coins">${[500, 1000, 5000, 10000].map((c) => `<button class="chip ${c === coins ? 'is-active' : ''}" data-value="${c}">${formatCoins(c)}</button>`).join('')}</div>
      <b>Kaç kişi kapabilir</b>
      <div class="chips" data-pick="count">${[5, 10, 20, 50].map((c) => `<button class="chip ${c === count ? 'is-active' : ''}" data-value="${c}">${c} kişi</button>`).join('')}</div>
      <p class="muted">Bakiyen: ${formatCoins(me.coin_balance)} coin</p>
      <button class="btn btn-primary btn-block" data-send>${icon('gift', 18)} Zarfı bırak</button>
    </div>`, { className: 'sheet-dark' });
  sheet.el.addEventListener('click', async (event) => {
    const chip = event.target.closest('[data-value]');
    if (chip) {
      const group = chip.closest('[data-pick]');
      if (group.dataset.pick === 'coins') coins = Number(chip.dataset.value);
      else count = Number(chip.dataset.value);
      group.querySelectorAll('.chip').forEach((el) => el.classList.toggle('is-active', el === chip));
      return;
    }
    const send = event.target.closest('[data-send]');
    if (!send) return;
    send.disabled = true;
    try {
      await api.sendRedPacket(roomId, coins, count);
      me.coin_balance -= coins;
      sheet.close();
      toast('Zarf odaya bırakıldı 🧧', 'success');
    } catch (error) {
      send.disabled = false;
      toast(error.code === 'insufficient_balance' ? 'Coin bakiyen yetersiz.' : error.message, 'error');
    }
  });
  return sheet;
}

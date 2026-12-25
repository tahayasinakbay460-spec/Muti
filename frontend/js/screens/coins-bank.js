// Coins Bank (#/coins-bank): resmi bayiler. Miktar seç → bayiye hazır mesajla yaz → bayi coin'i ID'ne gönderir.
//
// NEDEN AYRI SAYFA? App Store ve Google Play, uygulama içinde dijital coin'in kendi ödemeleri dışında
// satılmasına izin vermez. Bu yüzden mağaza uygulamalarında (config.js IS_STORE_APP) bu sayfa, menü tuşu
// ve bayi paneli HİÇ yoktur; yalnızca web sitesinde açılır. Cüzdanda yalnızca paketler durur.
import { api } from '../api.js';
import { esc, icon, avatarImg, formatCoins, toast, dealerBadge } from '../ui.js';
import { countryName, flagEmoji } from '../countries.js';

const AMOUNTS = [1000, 5000, 10000, 25000, 50000, 100000];

export async function renderCoinsBank(root) {
  const [me, dealers] = await Promise.all([api.getMe(), api.listDealers()]);
  let amount = AMOUNTS[1];
  let country = '';
  const countries = [...new Set(dealers.map((d) => d.user.country).filter(Boolean))];

  root.innerHTML = `
    <header class="topbar">
      <a class="icon-btn icon-btn-plain" href="#/profile" data-back aria-label="Geri">${icon('chevron-left', 22)}</a>
      <h1 class="page-title">Coins Bank</h1><span></span>
    </header>
    <section class="bank-hero"><img src="assets/icons3d/3d-coin.webp" alt="" />
      <h2>Resmi bayiler</h2><p>Miktarı seç, bayine yaz. Coin doğrudan ID'ne gelir.</p>
      <button class="bank-id" data-copy-id>ID ${me.id} ${icon('copy', 14)}</button>
    </section>
    <section class="section"><div class="section-head"><h2>Ne kadar coin?</h2></div>
      <div class="bank-amounts">${AMOUNTS.map((n) => `<button data-amount="${n}" class="${n === amount ? 'is-on' : ''}">${formatCoins(n)}</button>`).join('')}</div>
    </section>
    <section class="section"><div class="section-head"><h2>Bayiler</h2></div>
      ${countries.length > 1 ? `<div class="chips"><button class="chip is-active" data-country="">🌐 Hepsi</button>${countries.map((c) => `<button class="chip" data-country="${c}">${flagEmoji(c)} ${esc(countryName(c))}</button>`).join('')}</div>` : ''}
      <div id="bank-dealers"></div>
      <p class="demo-note"><b>Yalnızca “Resmi bayi” rozeti olanlara güven.</b> Rozeti Muti verir; başkasına para gönderme.</p>
    </section>`;

  const listEl = root.querySelector('#bank-dealers');
  function paint() {
    const shown = dealers.filter((d) => !country || d.user.country === country)
      .sort((a, b) => Number(b.user.is_online) - Number(a.user.is_online));
    listEl.innerHTML = shown.map((d) => `
      <div class="member-row">
        ${avatarImg(d.user, 'avatar-md')}
        <span class="member-info">
          <b>${d.user.country ? `${flagEmoji(d.user.country)} ` : ''}${esc(d.user.display_name)} ${dealerBadge(d.user)}</b>
          <small>${d.user.is_online ? '<i class="is-on">Çevrimiçi</i> · ' : ''}ID ${d.user.id}${d.note ? ` · ${esc(d.note)}` : ''}</small>
        </span>
        <button class="btn btn-sm btn-primary" data-dealer-chat="${d.user.id}">Yaz</button>
      </div>`).join('') || '<p class="member-empty">Şu an açık bayi yok. Biraz sonra tekrar bak.</p>';
  }
  paint();

  const mark = (selector, button) => root.querySelectorAll(selector).forEach((b) => b.classList.toggle(selector === '[data-amount]' ? 'is-on' : 'is-active', b === button));
  root.addEventListener('click', async (event) => {
    const amountButton = event.target.closest('[data-amount]');
    const countryButton = event.target.closest('[data-country]');
    const chat = event.target.closest('[data-dealer-chat]');
    if (event.target.closest('[data-copy-id]')) {
      navigator.clipboard?.writeText(String(me.id)).then(() => toast('ID kopyalandı', 'success')).catch(() => {});
    } else if (amountButton) {
      amount = Number(amountButton.dataset.amount);
      mark('[data-amount]', amountButton);
    } else if (countryButton) {
      country = countryButton.dataset.country;
      mark('[data-country]', countryButton);
      paint();
    } else if (chat) {
      chat.disabled = true;
      try {
        const id = await api.openConversationWith(Number(chat.dataset.dealerChat));
        location.hash = `#/chat/${id}?draft=${encodeURIComponent(`Merhaba, ${formatCoins(amount)} coin istiyorum. ID: ${me.id}`)}`;
      } catch (error) {
        toast(error.message, 'error');
        chat.disabled = false;
      }
    }
  });
}

// Panel (hazır etkinlik paketi, tema, finans küresi) ve kullanıcının gördüğü sonuç: etkinlik sayfası,
// ödül alma, tema rengi, Coins Bank.
import { test, expect } from '@playwright/test';

const API = '/api/v1';
const SHOTS = '.tmp';

async function guest(request, country) {
  const { access_token: access, refresh_token: refresh, user } = await (await request.post(`${API}/auth/guest`)).json();
  const headers = { Authorization: `Bearer ${access}` };
  if (country) expect((await request.patch(`${API}/users/me`, { headers, data: { country } })).ok()).toBeTruthy();
  return { access, refresh, id: user.id, headers };
}

async function signIn(page, { access, refresh }) {
  await page.addInitScript(([a, r]) => {
    localStorage.setItem('muti_access_token', a);
    localStorage.setItem('muti_refresh_token', r);
  }, [access, refresh]);
}

async function openPanel(browser, baseURL, hash) {
  const context = await browser.newContext({ baseURL, viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  page.on('pageerror', (error) => { throw error; });
  await page.goto(`/admin.html#${hash}`);
  await page.fill('[name="username"]', 'e2eadmin');
  await page.fill('[name="password"]', process.env.E2E_ADMIN_PASSWORD);
  await page.click('#login-form .btn-primary');
  await expect(page.locator('#page-title')).toBeVisible();
  return page;
}

test('Yılbaşı paketi panelden açılır; kullanıcı etkinliği görür, basamağa ulaşınca ödülünü alır', async ({ browser, page, request, baseURL }) => {
  const panel = await openPanel(browser, baseURL, 'events');
  for (const pack of ['newyear', 'launch']) {
    const button = panel.locator(`[data-pack="${pack}"]`);
    await button.click();
    await button.click();   // iki dokunuşlu onay
    await expect(panel.locator('tr[data-event]')).toHaveCount(pack === 'newyear' ? 4 : 9);
  }
  // İkinci kez basınca aynı etkinlikler yeniden açılmaz
  await panel.locator('[data-pack="newyear"]').click();
  await panel.locator('[data-pack="newyear"]').click();
  await expect(panel.locator('.toast').last()).toContainText('zaten açık');
  await expect(panel.locator('tr[data-event]')).toHaveCount(9);
  await panel.locator('tr', { hasText: 'Yılın Son Hediyesi' }).locator('[data-edit-event]').click();
  await expect(panel.locator('[data-step]')).toHaveCount(4);
  await panel.fill('[name="title"]', 'Yılın En Son Hediyesi');
  await expect(panel.locator('#poster b')).toHaveText('Yılın En Son Hediyesi');
  await panel.waitForTimeout(800);   // yumuşak kaydırma bitsin
  await panel.screenshot({ path: `${SHOTS}/panel-events.png` });
  await panel.locator('#event-form .btn-primary').click();
  await expect(panel.locator('tr', { hasText: 'Yılın En Son Hediyesi' })).toBeVisible();

  const sender = await guest(request);
  const receiver = await guest(request);
  await signIn(page, sender);
  page.on('pageerror', (error) => { throw error; });
  await page.goto('/#/home');
  await expect(page.locator('.ev-tile').first()).toBeVisible();
  await page.locator('.ev-tile').first().scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SHOTS}/home-events.png` });
  await page.goto('/#/events');
  await expect(page.locator('.ev-card')).toHaveCount(9);
  await page.screenshot({ path: `${SHOTS}/events.png` });
  await page.locator('.ev-card', { hasText: 'Yılın En Son Hediyesi' }).click();
  await expect(page.locator('.ev-gap')).toContainText('Henüz puanın yok');
  await expect(page.locator('[data-claim]')).toHaveCount(0);

  await request.post(`${API}/wallet/purchase`, { headers: sender.headers, data: { package_id: 6 } });
  const gifts = await (await request.get(`${API}/gifts`, { headers: sender.headers })).json();
  const gift = gifts.filter((g) => g.price >= 500).sort((a, b) => a.price - b.price)[0];
  const sent = await request.post(`${API}/gifts/send`, { headers: sender.headers, data: { receiver_id: receiver.id, gift_id: gift.id } });
  expect(sent.ok()).toBeTruthy();
  await page.reload();
  await expect(page.locator('.ev-podium-spot.is-1')).toBeVisible();
  await page.locator('[data-claim]').click();
  await expect(page.locator('.ev-step.is-claimed').first()).toBeVisible();
  await expect(page.locator('[data-claim]')).toHaveCount(0);
  await page.screenshot({ path: `${SHOTS}/event.png`, fullPage: false });
});

test('Tema panelden değişir, uygulama yeni rengi alır; finans küresi ülkeleri gösterir; Coins Bank bayiyi listeler', async ({ browser, page, request, baseURL }) => {
  for (const [country, times] of [['TR', 3], ['DE', 2], ['SA', 1], ['US', 1]]) {
    const buyer = await guest(request, country);
    for (let i = 0; i < times; i += 1) {
      expect((await request.post(`${API}/wallet/purchase`, { headers: buyer.headers, data: { package_id: 6 } })).ok()).toBeTruthy();
    }
  }
  const panel = await openPanel(browser, baseURL, 'finance');
  await expect(panel.locator('[data-country="TR"]')).toContainText('Türkiye');
  // Küre gerçekten çizildi ve dönüyor: iki an arasında resim değişir
  const picture = () => panel.locator('#globe').evaluate((c) => c.toDataURL());
  const first = await picture();
  await expect.poll(async () => (await picture()) !== first).toBeTruthy();
  await panel.locator('[data-country="DE"]').click();
  await expect(panel.locator('#globe-tip')).toContainText('Almanya');
  await panel.waitForTimeout(1500);
  await panel.screenshot({ path: `${SHOTS}/panel-finance.png` });

  // Misafir hesap bayi olamaz: kayıtlı hesap açılır
  const name = `bayi_${Date.now() % 1e8}`;
  const registered = await request.post(`${API}/auth/register`, { data: { username: name, email: `${name}@example.com`, password: 'demo1234', display_name: 'Muti Bayi' } });
  expect(registered.ok()).toBeTruthy();
  const dealer = (await registered.json()).user;
  await panel.evaluate(async (id) => {
    const { api } = await import('/js/api.js');
    await api.adminCreateDealer({ user_id: id, note: '7/24' });
    await api.adminLoadDealerStock(id, { coins: 100000, paid_kurus: 1000000, payment_ref: 'test-1' }, 'e2e-dealer-stock');
  }, dealer.id);

  await panel.locator('[data-page="appearance"]').click();
  try {
    await panel.locator('[data-theme-id="newyear"]').click();
    await panel.locator('[data-effect="snow"]').click();
    await panel.screenshot({ path: `${SHOTS}/panel-theme.png` });
    await panel.locator('[data-save]').click();
    await expect(panel.locator('[data-theme-id="newyear"]')).toContainText('Yayında');

    await signIn(page, await guest(request, 'TR'));
    page.on('pageerror', (error) => { throw error; });
    await page.goto('/#/home');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'newyear');
    await expect(page.locator('#fx-fall i').first()).toBeAttached();
    await page.screenshot({ path: `${SHOTS}/home-newyear.png` });

    await page.goto('/#/wallet');
    await expect(page.locator('[data-package]').first()).toBeVisible();
    await expect(page.getByText('Resmi bayiler')).toHaveCount(0);   // mağaza kuralı: cüzdanda bayi yok
    await page.goto('/#/profile');
    await page.locator('[data-action="menu"]').click();
    await page.locator('.menu-list a[href="#/coins-bank"]').click();
    await page.locator('[data-amount="10000"]').click();
    await page.screenshot({ path: `${SHOTS}/coins-bank.png` });
    await page.locator(`[data-dealer-chat="${dealer.id}"]`).click();
    await expect(page.locator('.chat-screen [name="text"]')).toHaveValue(/10\.000 coin istiyorum\. ID: \d+/);
  } finally {
    await panel.evaluate(async () => {
      const { api } = await import('/js/api.js');
      await api.adminSaveAppearance({ theme: 'turquoise', effect: 'none' });
    });
  }
});

test('Mağaza uygulamasında Coins Bank yok', async ({ page, request }) => {
  await page.addInitScript(() => { window.Capacitor = { isNativePlatform: () => true }; });
  await signIn(page, await guest(request));
  await page.goto('/#/profile');
  await page.locator('[data-action="menu"]').click();
  await expect(page.locator('.menu-list a[href="#/wallet"]')).toBeVisible();
  await expect(page.locator('.menu-list a[href="#/coins-bank"], .menu-list a[href="#/dealer"]')).toHaveCount(0);
  await page.goto('/#/coins-bank');
  await expect(page.locator('.bank-hero')).toHaveCount(0);
});

// Çiz Tahmin Et (oda içi): iki kişi aynı odaya girer; biri masa açar, öbürü sohbetteki "Katıl"la katılır,
// çizen kelime seçip çizer, çizgi öbür ekranda görünür, doğru tahmin puan getirir.
import { test, expect } from '@playwright/test';

async function guestPage(browser, request) {
  const res = await request.post('/api/v1/auth/guest');
  const tokens = await res.json();
  const context = await browser.newContext({ viewport: { width: 412, height: 860 } });
  await context.addInitScript(([a, r]) => {
    localStorage.setItem('muti_access_token', a);
    localStorage.setItem('muti_refresh_token', r);
  }, [tokens.access_token, tokens.refresh_token]);
  const page = await context.newPage();
  page.on('pageerror', (error) => { throw error; });
  return { page, context, token: tokens.access_token };
}

// Tuvalin içindeki bir noktada parmak gezdir
async function scribble(page) {
  const box = await page.locator('.dg-canvas').boundingBox();
  await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.3);
  await page.mouse.down();
  for (let k = 1; k <= 10; k++) await page.mouse.move(box.x + box.width * (0.2 + k * 0.06), box.y + box.height * (0.3 + (k % 2) * 0.1));
  await page.mouse.up();
}

test('çiz tahmin et: masa açılır, katılınır, çizilir, doğru tahmin puan alır', async ({ browser, request }) => {
  const host = await guestPage(browser, request);
  const guest = await guestPage(browser, request);
  const room = await (await request.post('/api/v1/rooms', {
    headers: { Authorization: `Bearer ${host.token}` }, data: { title: 'Çizim odası' },
  })).json();

  await host.page.goto(`/#/room/${room.id}`);
  await guest.page.goto(`/#/room/${room.id}`);
  await expect(host.page.locator('#room-bar')).toBeVisible({ timeout: 15000 });
  await expect(guest.page.locator('#room-bar')).toBeVisible({ timeout: 15000 });

  // Oyunlar → Çiz Tahmin Et → Masa aç
  await host.page.locator('[data-action="game"]').first().click();
  await host.page.locator('[data-game-tab="draw"]').click();
  await host.page.locator('[data-dg-act="open"]').click();
  await expect(host.page.locator('.dg-card h3', { hasText: 'Oyuncular bekleniyor' })).toBeVisible();

  // Öbürü sohbetteki "Katıl" ile paneli açıp katılır
  await guest.page.locator('.chat-join[data-action="draw"]').click();
  await guest.page.locator('[data-dg-act="join"]').click();
  await expect(host.page.locator('.dg-lobby span')).toHaveCount(2);

  await host.page.locator('[data-dg-act="start"]').click();
  const choice = host.page.locator('[data-dg-pick]').first();
  await expect(choice).toBeVisible();
  const word = (await choice.textContent()).trim();
  await choice.click();
  await expect(host.page.locator('.dg-secret b')).toHaveText(word);
  await expect(guest.page.locator('.dg-hint i').first()).toBeVisible();

  // Çizgi öbür ekranda görünür (beyaz olmayan piksel)
  await scribble(host.page);
  await expect.poll(() => guest.page.evaluate(() => {
    const c = document.querySelector('.dg-canvas');
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let ink = 0;
    for (let k = 0; k < d.length; k += 16) if (d[k] < 200) ink++;
    return ink;
  })).toBeGreaterThan(50);
  await guest.page.screenshot({ path: 'test-results/draw-guess.png' });

  // Yanlış sonra doğru tahmin
  const input = guest.page.locator('.dg-guess input');
  await input.fill('yanlış bir şey');
  await input.press('Enter');
  await expect(host.page.locator('.dg-feed p', { hasText: 'yanlış bir şey' })).toBeVisible();
  await input.fill(word.toLocaleLowerCase('tr-TR'));
  await input.press('Enter');
  await expect(host.page.locator('.dg-feed p.is-correct')).toBeVisible();
  await expect(guest.page.locator('.dg-card h3', { hasText: word })).toBeVisible();
  await host.page.screenshot({ path: 'test-results/draw-reveal.png' });

  await host.context.close();
  await guest.context.close();
});

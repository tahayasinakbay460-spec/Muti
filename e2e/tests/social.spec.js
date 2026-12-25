// Profil, Anılar ve Mesajlar (2026-12-09 yenilendi): sekmeler açılıyor mu, CP teklif paneli çıkıyor mu,
// Mesajlar'da arama ve kısayollar görünüyor mu.
import { test, expect } from '@playwright/test';

async function newGuest(request) {
  const res = await request.post('/api/v1/auth/guest');
  expect(res.ok()).toBeTruthy();
  return res.json();
}

test.beforeEach(async ({ page, request }) => {
  const { access_token: access, refresh_token: refresh } = await newGuest(request);
  await page.addInitScript(([a, r]) => {
    localStorage.setItem('muti_access_token', a);
    localStorage.setItem('muti_refresh_token', r);
  }, [access, refresh]);
  page.on('pageerror', (error) => { throw error; });
});

test('Profil sekmesi benim profilim: düzenle, menüde cüzdan / mağaza / ayarlar, ajans ve yayın odası yok', async ({ page }) => {
  await page.goto('/#/profile');
  await expect(page.locator('.pf-counts > *')).toHaveCount(3);
  await expect(page.locator('[data-back]')).toHaveCount(0);
  await page.locator('[data-action="menu"]').click();
  for (const href of ['#/wallet', '#/store', '#/tasks', '#/settings']) {
    await expect(page.locator(`.menu-list a[href="${href}"]`)).toBeVisible();
  }
  await expect(page.locator('.pf a[href="#/agency"], .menu-list a[href="#/agency"], .menu-list a[href="#/my-rooms"]')).toHaveCount(0);
  await page.locator('[data-menu="items"]').click();
  await expect(page.locator('.frame-shop')).toBeVisible();
  await page.locator('[data-action="edit"]').click();
  await expect(page.locator('#edit-profile-form')).toBeVisible();
});

test('Profil: üç sekme; ID üstte, eşyalar Hakkında sekmesinde', async ({ page }) => {
  await page.goto('/#/profile');
  await expect(page.locator('#profile-tabs button')).toHaveCount(3);
  for (const tab of ['gifts', 'posts', 'about']) {
    await page.locator(`#profile-tabs [data-tab="${tab}"]`).click();
    await expect(page.locator(`#profile-tabs [data-tab="${tab}"]`)).toHaveClass(/is-active/);
  }
  await expect(page.locator('[data-action="copy-id"]')).toBeVisible();
  await expect(page.locator('.frame-shop')).toBeVisible();
});

test('Başkasının profili: hediye tuşu, CP teklifi menüde', async ({ page, request }) => {
  const other = await newGuest(request);
  await page.goto(`/#/profile/${other.user.id}`);
  await expect(page.locator('[data-action="gift"]').first()).toBeVisible();
  // CP durumu sayfa açıldıktan sonra gelir: menüyü satır görünene kadar yeniden aç
  await expect(async () => {
    await page.locator('[data-action="menu"]').click();
    await expect(page.locator('[data-menu="cp"]')).toBeVisible({ timeout: 800 });
  }).toPass({ timeout: 10_000 });
  await page.locator('[data-menu="cp"]').click();
  await expect(page.locator('[data-confirm-propose]')).toBeVisible();
});

test('Takip et → Takiptesin; kendi profilimdeki CP seçimi teklif panelini açar', async ({ page, request }) => {
  const other = await newGuest(request);
  await page.goto(`/#/profile/${other.user.id}`);
  await page.locator('[data-action="follow"]').click();
  await expect(page.locator('.pf-follow.is-on')).toBeVisible();
  await page.goto('/#/profile');
  await page.locator('[data-action="find-cp"]').click();
  await page.locator(`.sheet a[href="#/profile/${other.user.id}?cp=1"]`).click();
  await expect(page.locator('[data-confirm-propose]')).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`#/profile/${other.user.id}$`));
});

test('Mesajlar: arama, dört kısayol; Anılar: paylaş tuşu', async ({ page }) => {
  await page.goto('/#/messages');
  await expect(page.locator('#inbox-search')).toBeVisible();
  await expect(page.locator('.inbox-shortcut')).toHaveCount(4);
  await expect(page.locator('#conversation-list .profile-empty')).toBeVisible();
  await page.goto('/#/moments');
  await expect(page.locator('.fab-compose')).toBeVisible();
});

test('Mesaj görüldü: karşı taraf sohbeti açınca yalnızca "Görüldü" yazar', async ({ page, request }) => {
  const other = await newGuest(request);
  await page.goto(`/#/profile/${other.user.id}`);
  await page.locator('[data-action="message"]').click();
  await page.locator('#composer input[name="text"]').fill('Selam!');
  await page.locator('#composer .chat-composer-send').click();
  await expect(page.locator('.bubble.is-mine')).toHaveText('Selam!');
  await expect(page.locator('.chat-seen')).toHaveCount(0);
  await expect(page.locator('#chat-price')).toBeHidden();      // yayıncı olmayana yazmak ücretsiz

  const chatId = page.url().split('/chat/')[1];
  const opened = await request.get(`/api/v1/conversations/${chatId}`, { headers: { Authorization: `Bearer ${other.access_token}` } });
  expect(opened.ok()).toBeTruthy();
  await expect(page.locator('.chat-seen')).toHaveText('Görüldü');

  // Sola çekince saat görünür, bırakınca gizlenir
  const time = page.locator('.msg-time').first();
  const box = await page.locator('#thread').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + 60);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 - 90, box.y + 62, { steps: 6 });
  const inside = async () => { const t = await time.boundingBox(); return t.x + t.width <= box.x + box.width; };
  await expect.poll(inside).toBe(true);
  await page.screenshot({ path: '.tmp/chat-times.png' });
  await page.mouse.up();
  await expect.poll(inside).toBe(false);

  // Basılı tut → sabitle; sonra geri al: iki taraftan da gider
  const hold = async () => { await page.locator('.bubble.is-mine').first().click({ delay: 600 }); };
  await hold();
  await page.locator('[data-do="pin"]').click();
  await expect(page.locator('#chat-pinned')).toContainText('Selam!');
  await page.screenshot({ path: '.tmp/chat-pinned.png' });
  await hold();
  await page.locator('[data-do="everyone"]').click();
  await expect(page.locator('.msg-row')).toHaveCount(0);
  await expect(page.locator('#chat-pinned')).toBeHidden();
  const after = await request.get(`/api/v1/conversations/${chatId}`, { headers: { Authorization: `Bearer ${other.access_token}` } });
  expect((await after.json()).messages).toHaveLength(0);

  // Sohbeti sabitle ve sil
  await page.locator('#composer input[name="text"]').fill('Tekrar selam');
  await page.locator('#composer .chat-composer-send').click();
  await page.goto('/#/messages');
  await page.locator('[data-conversation-menu]').click();
  await page.locator('[data-menu="pin"]').click();
  await expect(page.locator('.conversation-meta small svg')).toHaveCount(1);
  await page.locator('[data-conversation-menu]').click();
  await page.locator('[data-menu="clear"]').click();
  await page.locator('[data-clear]').click();
  await expect(page.locator('.conversation')).toHaveCount(0);
});

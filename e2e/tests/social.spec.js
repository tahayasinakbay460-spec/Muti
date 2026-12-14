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

test('Ben sayfası: üst kart, biyografi, düzenle, menü; Anılarım herkese açık profili açar', async ({ page }) => {
  await page.goto('/#/profile');
  await expect(page.locator('.me-card')).toBeVisible();
  await expect(page.locator('.me-counts > *')).toHaveCount(4);
  await expect(page.locator('.me-tile')).toHaveCount(4);
  await expect(page.locator('.me-mini.is-vip')).toBeVisible();
  await page.locator('.me-actions [data-action="edit"]').click();
  await expect(page.locator('#edit-profile-form')).toBeVisible();
  await page.reload();
  await page.locator('.me-rows a', { hasText: 'Anılarım' }).click();
  await expect(page).toHaveURL(/#\/profile\/\d+$/);
  await expect(page.locator('#profile-tabs')).toBeVisible();
});

test('Profil: üç sekme; ID üstte, eşyalar Hakkında sekmesinde', async ({ page }) => {
  await page.goto('/#/profile');
  await page.locator('.me-rows a', { hasText: 'Anılarım' }).click();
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

test('Takip et tuşu işarete döner; Ben sayfasındaki CP seçimi teklif panelini açar', async ({ page, request }) => {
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

test('Ben sayfası: günlük ödül alınır, CP şeridi kapatılınca geri gelmez', async ({ page }) => {
  await page.goto('/#/profile');
  await page.locator('[data-action="checkin"]').click();
  await expect(page.locator('.me-mini.is-daily')).toContainText('Bugün alındı');
  await page.locator('[data-action="close-cp"]').click();
  await page.reload();
  await expect(page.locator('.me-card')).toBeVisible();
  await expect(page.locator('.cp-strip')).toHaveCount(0);
});

test('Mesajlar: arama, dört kısayol; Anılar: paylaş tuşu', async ({ page }) => {
  await page.goto('/#/messages');
  await expect(page.locator('#inbox-search')).toBeVisible();
  await expect(page.locator('.inbox-shortcut')).toHaveCount(4);
  await expect(page.locator('#conversation-list .profile-empty')).toBeVisible();
  await page.goto('/#/moments');
  await expect(page.locator('.fab-compose')).toBeVisible();
});

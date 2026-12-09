// Odalar sekmesinin Ben ve Canlı görünümleri (2026-12-09 yenilendi): kısayollar dokunulabilir mi,
// Son girdiklerim / Takip ettiklerim arasında geçiş çalışıyor mu, Canlı boşken boş ekran çıkıyor mu.
import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page, request }) => {
  const res = await request.post('/api/v1/auth/guest');
  expect(res.ok()).toBeTruthy();
  const { access_token: access, refresh_token: refresh } = await res.json();
  await page.addInitScript(([a, r]) => {
    localStorage.setItem('muti_access_token', a);
    localStorage.setItem('muti_refresh_token', r);
  }, [access, refresh]);
  page.on('pageerror', (error) => { throw error; });
});

test('Ben: oda aç kartı, üç kısayol ve liste sekmeleri', async ({ page }) => {
  await page.goto('/#/rooms?tab=mine');
  await expect(page.locator('.my-room-create')).toBeVisible();
  await expect(page.locator('.mine-shortcut')).toHaveCount(3);
  await expect(page.locator('.mine-shortcut img').first()).toHaveJSProperty('complete', true);

  // Misafir başvuramaz: "Yayıncı ol" dokununca panel değil kısa bildirim çıkar
  await page.locator('[data-action="host-tile"]').click();
  await expect(page.getByText('Misafir hesaplar başvuramaz', { exact: false })).toBeVisible();

  await expect(page.locator('#mine-list')).toContainText('Henüz bir odaya girmedin');
  await page.locator('[data-mine-list="followed"]').click();
  await expect(page.locator('[data-mine-list="followed"]')).toHaveClass(/is-active/);
  await expect(page.locator('#mine-list')).toContainText('Henüz bir oda takip etmiyorsun');
});

test('Canlı: yayın yokken boş ekran ve yayın aç tuşu', async ({ page }) => {
  await page.goto('/#/rooms?tab=live');
  await expect(page.locator('.go-live-btn')).toBeVisible();
  await expect(page.locator('.live-empty')).toBeVisible();
  // Sesli oda açılsa bile Canlı'da görünmez (yalnızca kameralı yayın)
  await expect(page.locator('.live-card')).toHaveCount(0);
});

// Hızlı oyunların ekran testleri: her oyun bota karşı açılır, kullanıcının bastığı tuşlara basılır ve
// açılan panelin GERÇEKTEN görünür ve dokunulabilir olduğu denetlenir (başka bir katmanın arkasında
// kalmasın: 2026-12-05'te dik oyunlarda çıkış/pes et panelleri masanın arkasında açılıyordu).
import { test, expect } from '@playwright/test';

const GAMES = ['ludo', 'batak', 'wordconnect', 'billiards', 'backgammon', 'okey101'];

// Her test kendi misafir hesabıyla başlar: önceki testin süren maçı karışmasın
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

// Öğe görünür mü ve ortasına dokunulunca dokunuş ona mı gidiyor (üstünde başka katman yok mu)
async function expectOnTop(locator, what) {
  await expect(locator, `${what} görünmüyor`).toBeVisible();
  // Panel aşağıdan kayarak açılır: animasyon bitene kadar birkaç kez bakılır
  await expect.poll(() => locator.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (hit && (hit === el || el.contains(hit))) return 'üstte';
    return hit ? `${hit.tagName.toLowerCase()}.${[...hit.classList].join('.')}` : 'hiçbir şey (ekran dışı)';
  }), { message: `${what} başka bir katmanın altında kalıyor` }).toBe('üstte');
}

async function startBotMatch(page, game) {
  await page.goto(`/#/play/${game}`);
  const bot = page.locator('[data-action="queue"][data-mode="bot"]').first();
  await expectOnTop(bot, 'Botla oyna tuşu');
  await bot.click();
  await expect(page.locator('.play-match')).toBeVisible();
}

const visible = (page, selector) => page.locator(`${selector}:visible`).first();

// Ahşap masa düzenine geçen oyunlar: geri / pes et tuşu yok, tek çıkış yolu Ayarlar → Oyundan çık
const SETTINGS_GAMES = ['batak', 'ludo', 'wordconnect', 'billiards'];

for (const game of SETTINGS_GAMES) {
  test(`${game}: Ayarlar → Oyundan çık → vazgeç / onayla`, async ({ page }) => {
    await startBotMatch(page, game);
    const sheet = page.locator('.play-confirm');
    const leave = async () => {
      await visible(page, '[data-kit-settings]').click();
      const item = page.locator('.bg-settings-sheet [data-set="leave"]');
      await expectOnTop(item, 'Oyundan çık');
      await item.click();
      await expectOnTop(sheet.locator('[data-confirm-leave]'), 'çıkış onayı');
    };
    await leave();
    await sheet.locator('[data-close]').click();
    await expect(sheet).toHaveCount(0);
    await expect(page.locator('.play-match')).toBeVisible();
    await leave();
    await sheet.locator('[data-confirm-leave]').click();
    const result = page.locator('.play-result');
    const lobby = page.locator('[data-action="queue"][data-mode="bot"]').first();
    await expect(result.or(lobby).first()).toBeVisible();
  });
}

for (const game of GAMES.filter((g) => !SETTINGS_GAMES.includes(g))) {
  test(`${game}: geri, devam et, pes et, sonuç, lobi`, async ({ page }) => {
    await startBotMatch(page, game);

    // Geri → "Maçtan çıkmak mı istiyorsun?" → Oyuna devam et
    await visible(page, '[data-action="back"]').click();
    const sheet = page.locator('.play-confirm');
    await expectOnTop(sheet.locator('[data-confirm-leave]'), 'çıkış onayı');
    await sheet.locator('[data-close]').click();
    await expect(sheet).toHaveCount(0);
    await expect(page.locator('.play-match')).toBeVisible();

    // Pes et → onay → maç biter: iki kişilikte sonuç ekranı, dört kişilikte (yerime bot geçer) lobi
    const resign = page.locator('[data-action="resign"]:visible');
    if (await resign.count()) {
      await resign.first().click();
      await expectOnTop(sheet.locator('[data-confirm-leave]'), 'pes et onayı');
      await sheet.locator('[data-confirm-leave]').click();
      const result = page.locator('.play-result');
      const lobby = page.locator('[data-action="queue"][data-mode="bot"]').first();
      await expect(result.or(lobby).first()).toBeVisible();
      if (await result.isVisible()) {
        await expectOnTop(result.locator('[data-action="lobby"]'), 'sonuç ekranındaki Lobi tuşu');
        await result.locator('[data-action="lobby"]').click();
      }
      await expectOnTop(lobby, 'lobi');
    } else {
      // Pes et tuşu ayarlar panelinde olan oyunlar: geri tuşuyla çıkılır
      await visible(page, '[data-action="back"]').click();
      await sheet.locator('[data-confirm-leave]').click();
      await expect(page).not.toHaveURL(new RegExp(`#/play/${game}$`));
    }
  });
}

test('başka oyunda maç sürerken: zorla yönlendirmez, sorar', async ({ page }) => {
  await startBotMatch(page, 'batak');
  // Kullanıcı adres çubuğundan başka oyuna geçti (geri tuşuna basmadan)
  await page.goto('/#/play/ludo');
  const sheet = page.locator('.play-confirm');
  await expect(sheet).toContainText('Süren bir maçın var');
  await expectOnTop(sheet.locator('[data-confirm-leave]'), '"pes et, burada kal" tuşu');
  await sheet.locator('[data-confirm-leave]').click();
  await expect(sheet).toHaveCount(0);
  await expect(page).toHaveURL(/#\/play\/ludo$/);
  // Artık süren maç yok: sayfa yenilenince soru tekrar çıkmaz, Ludo lobisi kalır
  await page.reload();
  await expectOnTop(page.locator('[data-action="queue"][data-mode="bot"]').first(), 'Ludo lobisi');
  await expect(page.locator('.play-confirm')).toHaveCount(0);
});

test('başka oyunda maç sürerken: "maça dön" o maça götürür', async ({ page }) => {
  await startBotMatch(page, 'wordconnect');
  await page.goto('/#/play/ludo');
  const sheet = page.locator('.play-confirm');
  await expect(sheet).toContainText('Süren bir maçın var');
  await sheet.locator('[data-close]').click();
  await expect(page).toHaveURL(/#\/play\/wordconnect$/);
  await expect(page.locator('.play-match')).toBeVisible();
});

test('batak: ihale paneli dokunulabilir, Pas çalışır', async ({ page }) => {
  await startBotMatch(page, 'batak');
  const pass = page.locator('[data-bt-bid="0"]');
  await expect(pass).toBeVisible({ timeout: 30_000 });   // sıra bana gelince (önce botlar ihale verebilir)
  await expectOnTop(pass, 'Pas tuşu');
  await pass.click();
  await expect(pass, 'Pas sunucuya gitmedi: panel kapanmadı').toHaveCount(0);
});

test('batak: oyuncu kartım elimdeki kartların (kalkmış halinin bile) üstüne binmez', async ({ page }) => {
  await startBotMatch(page, 'batak');
  const seat = page.locator('.bt-seat.pos-0');
  await expect(seat).toBeVisible();
  const gap = await page.evaluate(async () => {
    const { batakLayout } = await import('/js/games/batak-board.js');
    const table = document.querySelector('.bt-table').getBoundingClientRect();
    const L = batakLayout(table.width, table.height);
    const card = document.querySelector('.bt-seat.pos-0').getBoundingClientRect();
    const status = document.querySelector('.bt-status').getBoundingClientRect();
    const raisedTop = L.handTop - L.ch * 0.28;       // seçilip kalkan kartın üst kenarı
    return { seat: raisedTop - (card.bottom - table.top), status: card.top - status.bottom };
  });
  expect(gap.seat, 'oyuncu kartı kalkan kartın üstüne biniyor').toBeGreaterThanOrEqual(0);
  expect(gap.status, 'durum yazısı oyuncu kartının üstüne biniyor').toBeGreaterThanOrEqual(-2);
});

test('batak: sohbet ve ses tuşları tepki verir', async ({ page }) => {
  await startBotMatch(page, 'batak');
  await visible(page, '[data-kit-chat]').click();
  // Uyarılar dokunulmaz (pointer-events: none); görünür olması yeter
  await expect(page.locator('.toast')).toContainText('botlara mesaj gitmez');
  // Oyun sesi Ayarlar panelinde: anahtar değişir
  await visible(page, '[data-kit-settings]').click();
  const sound = page.locator('.bg-settings-sheet [data-set="sound"]');
  await expectOnTop(sound, 'Oyun sesi anahtarı');
  const before = await sound.getAttribute('aria-checked');
  await sound.click();
  await expect(page.locator('.bg-settings-sheet [data-set="sound"]')).not.toHaveAttribute('aria-checked', before);
});

// 2026-12-05: "ihale ekranı 4 kere kapanıp açılıyor". Sebep: her yeni durumda (her bot ihalesinde, balon
// kaybolunca) oyun alanı sıfırdan yazılıyor, şerit silinip yeniden doğuyor ve açılış animasyonu tekrar oynuyordu.
// Sıra bendeyken hiçbir şeye basmazsam şerit AYNI eleman olarak yerinde kalmalı.
test('batak: ihale şeridi sıra bendeyken kapanıp açılmaz (animasyonu tekrar oynamaz)', async ({ page }) => {
  await startBotMatch(page, 'batak');
  await expect(page.locator('.bt-strip')).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(400);                       // ilk açılış animasyonu bitsin
  // Şeridin açılış animasyonu yeniden başlarsa (eleman silinip doğsa da, masa taşınsa da) sayılır
  await page.evaluate(() => {
    window.__stripAnims = 0;
    document.addEventListener('animationstart', (e) => { if (e.target.closest?.('.bt-strip')) window.__stripAnims++; }, true);
  });
  // Sunucudan durum yeniden istenir (bağlantı kopup gelince olan): ekran yeni hamle gelmiş gibi yeniden çizilir
  for (let i = 0; i < 2; i++) {
    await page.evaluate(async () => { (await import('/js/inbox.js')).sendInbox('play:resume'); });
    await page.waitForTimeout(1500);
  }
  await page.waitForTimeout(1500);                      // botların "Pas" balonları da bu arada kaybolur
  await expect(page.locator('.bt-strip')).toHaveCount(1);
  expect(await page.evaluate(() => window.__stripAnims), 'ihale şeridi yeniden açıldı (kapanıp açılıyor gibi görünür)').toBe(0);
});

// 2026-12-06: güç çubuğu kalktı, vuruş istekayı geri çekip bırakarak yapılır. İstekayı tutup geriye
// çekince güç artmalı, bırakınca vuruş sunucuya gitmeli.
test.describe('bilardo yatay', () => {
  test.use({ viewport: { width: 915, height: 412 }, isMobile: false, hasTouch: false });
  test('bilardo: istekayı geri çekip bırakınca vurur', async ({ page }) => {
    // Telefon yan çevrilmiş: lobi tuşu ekranın altında kalabilir, kaydırıp basılır
    await page.goto('/#/play/billiards');
    await page.locator('[data-action="queue"][data-mode="bot"]').first().click();
    const canvas = page.locator('.bi-canvas');
    await expect(canvas).toBeVisible();
    // Sıra bana gelince (açılışı bot da yapabilir) beyazın ekrandaki yeri ve nişan açısı tuvalde yazılı
    await expect(canvas).toHaveAttribute('data-cue', /\d/, { timeout: 60_000 });
    const [cx, cy, angle] = (await canvas.getAttribute('data-cue')).split(',').map(Number);
    const box = await canvas.boundingBox();
    const pull = await page.evaluate(async ({ w, h }) => (await import('/js/games/billiards-board.js')).billiardsLayout(w, h).pull,
      { w: box.width, h: box.height });
    // İstekanın üstünden tut (beyazın arkası): beyaz eldeyse beyaza dokunmak onu taşır, vurmaz
    const bx = -Math.cos(angle);
    const by = -Math.sin(angle);
    const x = box.x + cx + bx * 30;
    const y = box.y + cy + by * 30;
    await page.mouse.move(x, y);
    await page.mouse.down();
    for (let i = 1; i <= 8; i++) await page.mouse.move(x + (bx * pull * 0.7 * i) / 8, y + (by * pull * 0.7 * i) / 8);
    await page.mouse.up();
    // Vuruş gitti: nişan kalkar (toplar dönüyor ya da sıra rakipte)
    await expect(canvas).toHaveAttribute('data-cue', '', { timeout: 5_000 });
  });
});

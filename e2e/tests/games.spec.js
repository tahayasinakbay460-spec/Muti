// Hızlı oyunların ekran testleri: her oyun bota karşı açılır, kullanıcının bastığı tuşlara basılır ve
// açılan panelin GERÇEKTEN görünür ve dokunulabilir olduğu denetlenir (başka bir katmanın arkasında
// kalmasın: 2026-12-05'te dik oyunlarda çıkış/pes et panelleri masanın arkasında açılıyordu).
import { test, expect } from '@playwright/test';

const GAMES = ['ludo', 'batak', 'wordconnect', 'billiards', 'backgammon', 'okey101', 'connect4', 'soccer'];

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
  // Kelime tek kişilik: bot yok, tek tuş "Başla"
  const bot = page.locator(`[data-action="queue"][data-mode="${game === 'wordconnect' ? 'human' : 'bot'}"]`).first();
  await expectOnTop(bot, 'Başlatma tuşu');
  await bot.click();
  await expect(page.locator('.play-match')).toBeVisible();
}

const visible = (page, selector) => page.locator(`${selector}:visible`).first();

// Çıkışı Ayarlar panelinde olan oyunlar: Ayarlar → Oyundan çık
const SETTINGS_GAMES = ['batak', 'ludo', 'wordconnect', 'billiards', 'okey101', 'connect4', 'soccer'];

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
    const lobby = page.locator('.play-lobby [data-action="queue"]').first();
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

// 2026-12-13: yeni masa. Küçük telefonda da ihale paneli yandaki oyuncuların adını kapatmaz, 10 tuş da ekranda kalır.
test('batak: ihale paneli yandaki oyuncuları kapatmaz (küçük telefon)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await startBotMatch(page, 'batak');
  const strip = page.locator('.bt-strip');
  await expect(strip).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(300);
  // Hepsi tek anda ölçülür: balonlar kaybolurken koltuklar yeniden yazılır, ayrı ayrı ölçmek ara sıra boşa düşer.
  // (Üç bot da pas derse ihale bana kalır ve 10 sayı yerine 4 koz tuşu çıkar; yerleşim kuralı aynıdır.)
  const m = await page.evaluate(() => {
    const box = (sel) => document.querySelector(sel).getBoundingClientRect();
    return { panel: [box('.bt-strip').top, box('.bt-strip').bottom], sides: [1, 3].map((pos) => box(`.bt-seat.pos-${pos}`).bottom), me: box('.bt-seat.pos-0').top };
  });
  for (const bottom of m.sides) expect(bottom, 'yandaki oyuncunun adı panelin altında').toBeLessThanOrEqual(m.panel[0] + 1);
  expect(m.panel[1], 'panel benim kartıma biniyor').toBeLessThanOrEqual(m.me);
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

// 2026-12-13: bilardo dik ekran. Sağdaki isteka kutusu aşağı çekilince güç artar, bırakınca vurur;
// cetvel nişanı ince ince çevirir.
test('bilardo: cetvelle nişan, isteka kutusuyla vuruş', async ({ page }) => {
  await startBotMatch(page, 'billiards');
  const canvas = page.locator('.bi-canvas');
  // Sıra bana gelince (açılışı bot da yapabilir) beyazın yeri ve nişan açısı tuvalde yazılı
  await expect(canvas).toHaveAttribute('data-cue', /\d/, { timeout: 60_000 });
  await expect(page.locator('.bi-side.is-left .bi-clock b')).toHaveText(/^\d+$/);
  const angle = async () => Number((await canvas.getAttribute('data-cue')).split(',')[2]);
  const before = await angle();
  const ruler = await page.locator('.bi-ruler').boundingBox();
  await page.mouse.move(ruler.x + 40, ruler.y + 15);
  await page.mouse.down();
  await page.mouse.move(ruler.x + 100, ruler.y + 15, { steps: 5 });
  await page.mouse.up();
  await expect.poll(async () => Math.abs((await angle()) - before)).toBeGreaterThan(0.03);
  const power = await page.locator('.bi-power').boundingBox();
  const x = power.x + power.width / 2;
  await page.mouse.move(x, power.y + 30);
  await page.mouse.down();
  await page.mouse.move(x, power.y + 30 + power.height * 0.45, { steps: 6 });
  await expect(page.locator('.bi-power')).toHaveAttribute('aria-valuenow', /^[5-9]\d$/);
  await page.mouse.up();
  // Vuruş gitti: nişan kalkar (toplar dönüyor ya da sıra rakipte)
  await expect(canvas).toHaveAttribute('data-cue', '', { timeout: 5_000 });
});

// 2026-12-13: bütün oyunların ortak giriş ekranı (3D görsel, Kural / Sıralama panelleri)
for (const game of GAMES) {
  test(`${game}: giriş ekranı görseli, kuralları ve sıralaması açılır`, async ({ page }) => {
    await page.goto(`/#/play/${game}`);
    const art = page.locator('.play-stage .play-art');
    await expect(art).toBeVisible();
    await expect.poll(() => art.evaluate((img) => img.naturalWidth), { message: 'oyun görseli yüklenmedi' }).toBeGreaterThan(0);
    await expectOnTop(page.locator('[data-action="queue"][data-mode="human"]'), 'Başla tuşu');
    await page.locator('.play-side [data-lobby="rules"]').click();
    expect(await page.locator('.play-rules li').count()).toBeGreaterThan(2);
    await page.reload();
    await page.locator('.play-side [data-lobby="leaders"]').click();
    await expect(page.locator('.play-board li').first()).toBeVisible();
  });
}

test('ludo: zara dokununca atılır', async ({ page }) => {
  await startBotMatch(page, 'ludo');
  const status = page.locator('.lu-status');
  await expect(status).toContainText('Zara dokun', { timeout: 60_000 });
  const sent = page.waitForEvent('console', { predicate: (m) => m.text() === 'zar-gitti', timeout: 10_000 });
  // Dokunuş sunucuya gitti mi: giden WebSocket mesajına bakılır
  await page.evaluate(() => {
    const { send } = WebSocket.prototype;
    WebSocket.prototype.send = function patched(data) {
      if (String(data).includes('play:move')) console.log('zar-gitti');
      return send.call(this, data);
    };
  });
  const spot = await page.evaluate(async () => {
    const { ludoLayout } = await import('/js/games/ludo-board.js');
    const table = document.querySelector('.lu-table').getBoundingClientRect();
    const [die] = ludoLayout(table.width, table.height).dice;
    return { x: table.left + die.x, y: table.top + die.y };
  });
  await page.touchscreen.tap(spot.x, spot.y);
  await sent;
});

// Dört Bağla: sıra bende olunca sütuna dokunulur, turkuaz pul tahtaya düşer; sonra bot oynar (altın pul)
test('connect4: sütuna dokununca pul düşer, bot cevap verir', async ({ page }) => {
  await startBotMatch(page, 'connect4');
  await expect(page.locator('.c4-cols.can-play')).toBeVisible({ timeout: 10_000 });
  const column = page.locator('.c4-cols [data-col="3"]');
  await expectOnTop(column, 'Dört Bağla sütunu');
  const mine = await page.locator('.c4-disc.is-me').count();
  await column.click();
  await expect(page.locator('.c4-disc.is-me')).toHaveCount(mine + 1);
  await expect(page.locator('.c4-disc.is-rival')).not.toHaveCount(0, { timeout: 10_000 });
});

// Parmak Futbolu: kendi pulunu tutup geri çekince ok çıkar, bırakınca vuruş sunucuya gider ve pullar hareket eder
test('soccer: pulu geri çekip bırakınca vuruş yapılır', async ({ page }) => {
  await startBotMatch(page, 'soccer');
  const canvas = page.locator('.sc-canvas');
  await expect(canvas).toBeVisible();
  // Sıra bota geçtiyse bot vurur, sonra sıra bize gelir
  await expect(page.locator('.sc-status b', { hasText: 'Sıra sende' })).toBeVisible({ timeout: 20_000 });
  const box = await canvas.boundingBox();
  // Benim kalecim: alt kale çizgisinin hemen önünde, ortada
  const [x, y] = JSON.parse(await canvas.getAttribute('data-mine'))[0];
  await page.mouse.move(box.x + x, box.y + y);
  // Yerinde dokunup bırakmak vuruş değildir
  await page.mouse.down();
  await page.mouse.up();
  await expect(page.locator('.sc-status b', { hasText: 'Sıra sende' })).toBeVisible();
  // Aşağı (geri) çekip bırak: pul yukarı gider (sapan)
  await page.mouse.down();
  await page.mouse.move(box.x + x + 10, box.y + y + 90, { steps: 6 });
  await page.mouse.up();
  await expect(page.locator('.sc-status b', { hasText: 'Sıra sende' })).toHaveCount(0, { timeout: 5_000 });
});

// Diziliş: girişte hazır düzen seçilir, pul sürüklenince "Kendi dizilişim" olur, maç o dizilişle başlar
test('soccer: kendi dizilişini kur, maç onunla başlasın, maç içinde değiştir', async ({ page }) => {
  await page.goto('/#/play/soccer');
  await visible(page, '[data-option="formation"]').click();
  const sheet = page.locator('.scf-sheet');
  await expect(sheet.locator('[data-scf]')).toHaveCount(7);
  await sheet.locator('[data-scf="wings"]').click();
  await expect(sheet.locator('[data-scf="wings"]')).toHaveClass(/is-on/);
  const disc = sheet.locator('[data-disc="3"]');
  await page.waitForTimeout(400);                      // panelin açılma kayması bitsin
  const drag = async (dx, dy) => {
    const b = await disc.boundingBox();
    const [x, y] = [b.x + b.width / 2, b.y + b.height / 2];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 5 });
    await page.mouse.up();
  };
  await drag(20, -20);
  await expect(sheet.locator('[data-scf="custom"]')).toHaveClass(/is-on/);
  const placed = await disc.getAttribute('transform');
  // Başka pulun üstüne bırakmak olmaz: eski yerine döner, sebebi yazar
  const from = await disc.boundingBox();
  const other = await sheet.locator('[data-disc="1"]').boundingBox();
  await drag(other.x - from.x, other.y - from.y);
  await expect(disc).toHaveAttribute('transform', placed);
  await expect(sheet.locator('.scf-msg')).toHaveText('Pullar üst üste gelemez');
  await page.screenshot({ path: '.tmp/soccer-formation.png' });
  const save = sheet.locator('[data-scf-save]');
  await expectOnTop(save, 'Kaydet');
  await save.click();
  await expect(sheet).toHaveCount(0);
  await expect(visible(page, '[data-option="formation"]')).toContainText('Kendi dizilişim');
  await page.screenshot({ path: '.tmp/soccer-lobby.png' });

  await visible(page, '[data-action="queue"][data-mode="bot"]').click();
  const canvas = page.locator('.sc-canvas');
  await expect(canvas).toHaveAttribute('data-mine', /\[/);
  const mine = JSON.parse(await canvas.getAttribute('data-mine'));     // bot vurmadan önceki yerler
  await page.screenshot({ path: '.tmp/soccer-kickoff.png' });
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('muti_soccer_custom')));
  const scale = (mine[2][0] - mine[1][0]) / (saved[2][0] - saved[1][0]);
  expect(Math.abs((mine[3][0] - mine[0][0]) - (saved[3][0] - saved[0][0]) * scale)).toBeLessThan(4);
  expect(Math.abs((mine[0][1] - mine[3][1]) - (saved[3][1] - saved[0][1]) * scale)).toBeLessThan(4);

  await visible(page, '[data-kit-settings]').click();
  await page.locator('.bg-settings-sheet [data-set="item"]').click();
  await sheet.locator('[data-scf="chain"]').click();
  await expectOnTop(save, 'Kaydet');
  await save.click();
  await expect(page.getByText('bir sonraki santrada geçerli olacak')).toBeVisible();
});

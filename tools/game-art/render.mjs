// Oyunların 3D görsellerini üretir (kendi sahnelerimiz: scene.html, three.js). Kullanım:
//   node tools/game-art/render.mjs            → hepsi
//   node tools/game-art/render.mjs ludo dice  → yalnızca bunlar
// Çıktı: frontend/assets/games3d/*.webp. Tarayıcı olarak e2e/ içindeki Playwright kullanılır.
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT = join(ROOT, 'frontend/assets/games3d');
const { chromium } = createRequire(join(ROOT, 'e2e/package.json'))('@playwright/test');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript' };

// Yalnızca bu bilgisayara açık, iş bitince kapanan küçük dosya sunucusu
const server = createServer(async (req, res) => {
  try {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
    const body = await readFile(join(ROOT, path));
    res.writeHead(200, { 'Content-Type': TYPES[extname(path)] || 'application/octet-stream' }).end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((resolve) => { server.listen(0, '127.0.0.1', resolve); });

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.error(e));
  await page.goto(`http://127.0.0.1:${server.address().port}/tools/game-art/scene.html`);
  await page.waitForFunction(() => window.ready, null, { timeout: 60_000 });
  await mkdir(OUT, { recursive: true });
  const all = await page.evaluate(() => Object.keys(window.scenes));
  for (const name of process.argv.length > 2 ? process.argv.slice(2) : all) {
    const url = await page.evaluate((n) => window.scenes[n](), name);
    const data = Buffer.from(url.split(',')[1], 'base64');
    await writeFile(join(OUT, `${name}.webp`), data);
    console.log(name, `${Math.round(data.length / 1024)} KB`);
  }
} finally {
  await browser.close();
  server.close();
}

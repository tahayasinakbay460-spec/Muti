// 3D hediye animasyonlarını üretir: node tools/gift-art/render.mjs <kare klasörü> [ad ...] [--fps=20] [--only=1.2,2.5]
// Kareler PNG olarak <kare klasörü>/<ad>/ içine yazılır; sonra: python tools/gift-art/encode.py <kare klasörü>
// --only: bütün animasyon yerine yalnızca bu saniyeler (bakmak için)
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const { chromium } = createRequire(join(ROOT, 'e2e/package.json'))('@playwright/test');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.glb': 'model/gltf-binary' };
const flags = Object.fromEntries(process.argv.filter((a) => a.startsWith('--')).map((a) => a.slice(2).split('=')));
const [outDir, ...wanted] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const fps = Number(flags.fps || 20);

const server = createServer(async (req, res) => {
  try {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
    res.writeHead(200, { 'Content-Type': TYPES[extname(path)] || 'application/octet-stream' }).end(await readFile(join(ROOT, path)));
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((resolve) => { server.listen(0, '127.0.0.1', resolve); });
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.error(e));
  await page.goto(`http://127.0.0.1:${server.address().port}/tools/gift-art/scene.html`);
  await page.waitForFunction(() => window.ready, null, { timeout: 60_000 });
  for (const name of wanted.length ? wanted : await page.evaluate(() => window.names)) {
    const start = Date.now();
    const dir = join(outDir, name);
    await rm(dir, { recursive: true, force: true });
    await mkdir(dir, { recursive: true });
    const count = await page.evaluate(([n, f]) => window.open3d(n, f), [name, fps]);
    const list = flags.only ? flags.only.split(',').map((s) => Math.min(count - 7, Math.round(s * fps))) : Array.from({ length: count }, (_, i) => i);
    for (const i of list) {
      const url = await page.evaluate(([k, f]) => window.frame(k, f), [i, fps]);
      await writeFile(join(dir, `${String(i).padStart(3, '0')}.png`), Buffer.from(url.split(',')[1], 'base64'));
    }
    console.log(name, `${list.length} kare`, `${((Date.now() - start) / 1000).toFixed(1)} sn`);
  }
} finally {
  await browser.close();
  server.close();
}

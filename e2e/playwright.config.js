// Uçtan uca (tarayıcı) testleri. Gerçek backend açılır, sayfayı da o sunar (FRONTEND_DIR), testler
// telefon boyutundaki bir Chromium'da gerçek kullanıcı gibi dokunur.
//
// Neden ayrı sunucu (port 8300) ve ayrı veritabanı: geliştirme sunucusundaki (8200) verine ve süren
// maçlarına dokunmasın; her çalışma boş bir veritabanıyla başlasın.
//
// Çalıştırma:  cd e2e  →  npm test           (ilk kurulumda: npm install && npx playwright install chromium)
import { defineConfig, devices } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { randomBytes } from 'node:crypto';

// Port doluysa (ör. başka projenin sunucusu) E2E_PORT ile değiştirilir
const PORT = Number(process.env.E2E_PORT) || 8300;
const tmp = new URL('./.tmp/', import.meta.url);
mkdirSync(tmp, { recursive: true });
// Panel testinin yönetici şifresi: her çalışmada rastgele; test süreçleri ortamdan okur
process.env.E2E_ADMIN_PASSWORD ||= randomBytes(12).toString('hex');
const dbFile = `e2e-${Date.now()}.db`;
// Windows'ta projenin sanal ortamı, CI'da (Linux) sistemdeki python
const python = process.env.E2E_PYTHON || (process.platform === 'win32' ? 'venv\\Scripts\\python.exe' : 'python');

export default defineConfig({
  testDir: './tests',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,                        // tek sunucu, botlar zamanlayıcıyla oynar: sırayla daha kararlı
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never', outputFolder: '.tmp/report' }]],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    ...devices['Pixel 7'],           // dik telefon ekranı, dokunmatik
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'phone' }],
  webServer: {
    command: `${python} -m app.main`,
    cwd: '../backend',
    url: `http://127.0.0.1:${PORT}/api/v1/games`,
    timeout: 60_000,
    reuseExistingServer: false,
    env: {
      PORT: String(PORT),
      HOST: '127.0.0.1',
      SECRET_KEY: randomBytes(32).toString('hex'),
      DATABASE_URL: `sqlite+aiosqlite:///../e2e/.tmp/${dbFile}`,
      FRONTEND_DIR: '../frontend',
      DEMO_MODE: 'false',
      SHOWCASE_DATA: 'false',
      FREE_COIN_PURCHASE: 'true',
      ADMIN_USERNAME: 'e2eadmin',
      ADMIN_PASSWORD: process.env.E2E_ADMIN_PASSWORD,
      BACKGROUND_JOBS: 'false',
      AUTH_ATTEMPTS_PER_MINUTE: '1000',
      LOG_LEVEL: 'WARNING',
    },
  },
});

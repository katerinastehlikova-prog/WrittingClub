// E2E testy. Bez BASE_URL spustí web lokálně přes Wrangler (Cloudflare Pages + falešné KV, testovací hesla).
// S BASE_URL (např. https://krajkachilli.cz) běží jen testy, které nic nezapisují.
import { defineConfig, devices } from '@playwright/test';

const ZIVE = Boolean(process.env.BASE_URL);
export const HESLA = { zaves: 'test-heslo-zaves', sprava: 'test-heslo-spravy', email: 'test-klic-email' };

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 30_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: process.env.BASE_URL || 'http://localhost:8788',
    trace: 'off',
    ...(process.env.PW_CHROMIUM ? { launchOptions: { executablePath: process.env.PW_CHROMIUM } } : {}),
  },
  projects: [
    { name: 'pocitac', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobil', use: { ...devices['Pixel 7'] }, grep: /@mobil/ },
  ],
  webServer: ZIVE ? undefined : {
    command: `npx wrangler pages dev dist --port 8788 --kv PISU --kv ZAVES --persist-to .wrangler/test-${Date.now()} `
      + `--binding ZAVES_HESLO=${HESLA.zaves} SPRAVA_HESLO=${HESLA.sprava} EMAIL_KLIC=${HESLA.email}`,
    url: 'http://localhost:8788/',
    timeout: 60_000,
    reuseExistingServer: false,
    env: { WRANGLER_SEND_METRICS: 'false' },
  },
});

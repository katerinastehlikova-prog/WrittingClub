// Veřejná část webu. Nic nezapisuje, lze pouštět i proti ostrému webu (BASE_URL).
import { test, expect } from '@playwright/test';

const STRANKY = ['/', '/texty/', '/autori/', '/zebricek/', '/pravidla/', '/poslat/', '/pridej-se/', '/vyzvy/', '/muj-profil/'];

for (const cesta of STRANKY) {
  test(`stránka ${cesta} se načte bez chyb @mobil`, async ({ page }) => {
    const chyby = [];
    page.on('pageerror', (e) => chyby.push(e.message));
    page.on('console', (m) => m.type() === 'error' && chyby.push(m.text()));
    const r = await page.goto(cesta);
    expect(r.status()).toBe(200);
    await expect(page.locator('header.hlava')).toBeVisible();
    await expect(page.locator('#brana')).toHaveCount(0); // 18+ brána jen Za závěsem
    // Na mobilu nic nepřetéká do strany
    const sirka = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(sirka).toBeLessThanOrEqual(1);
    expect(chyby).toEqual([]);
  });
}

test('neexistující stránka vrátí 404', async ({ page }) => {
  expect((await page.goto('/tohle-neexistuje/')).status()).toBe(404);
});

test('odkazy v menu vedou na existující stránky', async ({ page, request }) => {
  await page.goto('/');
  const odkazy = await page.locator('header a[href^="/"]').evaluateAll((a) => [...new Set(a.map((x) => x.getAttribute('href')))]);
  for (const h of odkazy) expect((await request.get(h)).status(), h).toBeLessThan(400);
});

test('každý text v seznamu se otevře', async ({ page, request }) => {
  await page.goto('/texty/');
  const odkazy = await page.locator('a[href^="/texty/"]').evaluateAll((a) => [...new Set(a.map((x) => x.getAttribute('href')))]);
  for (const h of odkazy.slice(0, 30)) expect((await request.get(h)).status(), h).toBe(200);
});

test('Za závěsem bez hesla nic neprozradí', async ({ request }) => {
  for (const cesta of ['/za-zavesem/', '/za-zavesem/data', '/za-zavesem/cist/?id=x', '/za-zavesem/zebricek/']) {
    const r = await request.get(cesta, { maxRedirects: 0 });
    expect(r.status(), cesta).toBe(303);
    expect(r.headers().location, cesta).toContain('/vstup/');
  }
});

test('správa a data pro e-mail jsou zamčené', async ({ request }) => {
  for (const cesta of ['/sprava/', '/sprava/data', '/sprava/clenove']) {
    expect((await request.get(cesta, { maxRedirects: 0 })).status(), cesta).toBe(303);
  }
  for (const cesta of ['/api/odber?klic=spatne', '/api/zaves-nove']) {
    expect((await request.get(cesta)).status(), cesta).toBe(403);
  }
});

test('robots.txt a sitemap jsou na hlavní doméně', async ({ request }) => {
  expect(await (await request.get('/robots.txt')).text()).toContain('Sitemap: https://krajkachilli.cz/');
  expect((await request.get('/sitemap-index.xml')).status()).toBe(200);
});

test('zrušená stránka Dnes píšu přesměruje na výzvu dne a v menu není', async ({ page, request }) => {
  for (const cesta of ['/dnes-pisu', '/dnes-pisu/']) {
    const r = await request.get(cesta, { maxRedirects: 0 });
    expect(r.status(), cesta).toBe(301);
    expect(r.headers().location, cesta).toMatch(/\/#vyzva-dne$/);
  }
  await page.goto('/');
  await expect(page.locator('a[href*="dnes-pisu"]')).toHaveCount(0);
  await expect(page.getByText('Dnes píšu')).toHaveCount(0);
});

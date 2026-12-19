// Filtry, hledání, řazení a stránkování na stránce Texty. Počítá s testovacími texty z tests/e2e/fixtures
// (CI je kopíruje do src/content/texty před buildem), proto se proti ostrému webu nespouští.
import { test, expect } from '@playwright/test';

test.skip(Boolean(process.env.BASE_URL), 'Potřebuje testovací texty z fixtures.');

const karty = (page) => page.locator('[data-seznam] a.karta');
const data = (page, klic) => karty(page).evaluateAll((a, k) => a.map((x) => x.dataset[k]), klic);

test('stránkování po 10, Další a Zpět v prohlížeči', async ({ page }) => {
  await page.goto('/texty/');
  await expect(karty(page)).toHaveCount(10);
  const celkem = Number((await page.locator('[data-pocet]').textContent()).match(/\d+/)[0]);
  expect(celkem).toBeGreaterThan(10);
  await expect(page.locator('[data-pocet]')).toContainText(`strana 1 z ${Math.ceil(celkem / 10)}`);
  const prvni = await karty(page).first().getAttribute('href');

  await page.locator('[data-strankovani] [rel=next]').click();
  await expect(page).toHaveURL(/\/texty\/\?strana=2$/);
  await expect(karty(page)).toHaveCount(Math.min(10, celkem - 10));
  expect(await karty(page).first().getAttribute('href')).not.toBe(prvni);

  await page.goBack();
  await expect(page).toHaveURL(/\/texty\/$/);
  await expect(karty(page).first()).toHaveAttribute('href', prvni);
});

test('výzvy: jen odpovědi, konkrétní výzva, počty', async ({ page }) => {
  await page.goto('/texty/');
  const tlacitko = page.locator('[data-jen-vyzvy]');
  await expect(tlacitko).toBeVisible();
  await tlacitko.click();
  await expect(page).toHaveURL(/\?vyzva=ano$/);
  await expect(tlacitko).toHaveAttribute('aria-pressed', 'true');
  expect(new Set(await data(page, 'odpoved'))).toEqual(new Set(['1']));

  const vyber = page.locator('select[name=vyzva]');
  await expect(vyber.locator('option[value="2026-12-18-vecer"]')).toContainText('18. prosince 2026, večer · Testovací večerní výzva');
  await vyber.selectOption('2026-12-18-vecer');
  await expect(page).toHaveURL(/\?vyzva=2026-12-18-vecer$/);
  await expect(karty(page).filter({ hasText: 'Testovací kopretina' })).toHaveCount(1);
  await expect(karty(page).filter({ hasText: 'Klíč pod rohožkou' })).toHaveCount(1);
  await expect(karty(page).filter({ hasText: 'Ranní káva v testu' })).toHaveCount(0);
  expect(new Set(await data(page, 'vyzvaDatum'))).toEqual(new Set(['2026-12-18']));
  expect(new Set(await data(page, 'vyzvaTyp'))).toEqual(new Set(['vecer']));
  await expect(page.locator('[data-pocet]')).toContainText(/^\d+ text/);

  // Vypnutí zruší i konkrétní výzvu
  await tlacitko.click();
  await expect(page).toHaveURL(/\/texty\/$/);
  await expect(karty(page)).toHaveCount(10);
});

test('štítek výzvy u textu otevře seznam s filtrem té výzvy', async ({ page }) => {
  await page.goto('/texty/e2e-f01/');
  await page.locator('article.text .odpoved-vyzvy a').click();
  await expect(page).toHaveURL(/\/texty\/\?vyzva=2026-12-18-vecer$/);
  await expect(page.locator('[data-jen-vyzvy]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('select[name=vyzva]')).toHaveValue('2026-12-18-vecer');
  await expect(karty(page).filter({ hasText: 'Testovací kopretina' })).toHaveCount(1);
});

test('kombinace filtrů: výzva + žánr + autor, počty u voleb', async ({ page }) => {
  await page.goto('/texty/?vyzva=ano');
  await page.locator('[data-zanry] [data-zanr=humor]').click();
  await expect(page).toHaveURL(/vyzva=ano/);
  await expect(page).toHaveURL(/zanr=humor/);
  expect(new Set(await data(page, 'zanr'))).toEqual(new Set(['humor']));
  expect(new Set(await data(page, 'odpoved'))).toEqual(new Set(['1']));
  await expect(karty(page).filter({ hasText: 'Ranní káva v testu' })).toHaveCount(1);

  await page.locator('select[name=autor]').selectOption('adam-testovaci');
  await expect(karty(page)).toHaveCount(1);
  await expect(karty(page)).toContainText('Ranní káva v testu');
  await expect(page.locator('select[name=autor] option[value="adam-testovaci"]')).toContainText('(1)');
  // Žánr s nulou se pořád dá zvolit a ukáže prázdný výsledek s možností zrušit filtry
  await page.locator('[data-zanry] [data-zanr=romantika]').click();
  await expect(karty(page)).toHaveCount(0);
  await expect(page.locator('[data-prazdno]')).toBeVisible();
  await page.locator('[data-zrusit]').click();
  await expect(page).toHaveURL(/\/texty\/$/);
  await expect(karty(page)).toHaveCount(10);
});

test('hledání jen v názvu a autorovi, bez diakritiky', async ({ page }) => {
  await page.goto('/texty/');
  const hledat = page.locator('input[name=q]');
  await hledat.fill('KOPRETINA');
  await expect(karty(page)).toHaveCount(1);
  await expect(page).toHaveURL(/\?q=KOPRETINA$/);
  await hledat.fill('zofie testova');
  await expect(karty(page)).toHaveCount(2);
  // Slovo jen z těla textu se nenajde
  await hledat.fill('slovo slovo');
  await expect(karty(page)).toHaveCount(0);
  await expect(page.locator('[data-prazdno]')).toBeVisible();
});

test('řazení: nejdelší, nejkratší, autor, nejoblíbenější podle lajků', async ({ page }) => {
  await page.goto('/texty/?razeni=nejdelsi');
  await expect(page.locator('select[name=razeni]')).toHaveValue('nejdelsi');
  let slov = (await data(page, 'slov')).map(Number);
  expect(slov).toEqual([...slov].sort((a, b) => b - a));
  await expect(karty(page).first()).toContainText('Dlouhá cesta na sever');

  await page.locator('select[name=razeni]').selectOption('nejkratsi');
  await expect(page).toHaveURL(/razeni=nejkratsi/);
  slov = (await data(page, 'slov')).map(Number);
  expect(slov).toEqual([...slov].sort((a, b) => a - b));

  await page.locator('select[name=razeni]').selectOption('autor');
  const autori = await data(page, 'autor');
  expect(autori).toEqual([...autori].sort((a, b) => a.localeCompare(b, 'cs', { sensitivity: 'base' })));

  // Lajky přijdou z API až po načtení stránky. Podvrhneme je, ať je pořadí jisté.
  let dotazu = 0;
  await page.route('**/api/lajky?*', (route) => {
    dotazu += 1;
    const ids = new URL(route.request().url()).searchParams.getAll('id');
    route.fulfill({ json: Object.fromEntries(ids.map((id) => [id, id === 'e2e-f05' ? 9 : id === 'e2e-f09' ? 4 : 0])) });
  });
  await page.goto('/texty/?razeni=lajky');
  await expect(karty(page).first()).toContainText('Pátý test');
  await expect(karty(page).nth(1)).toContainText('Devátý test');
  await expect(karty(page).first().locator('.karta-lajky')).toContainText('♥ 9');
  expect(dotazu).toBeGreaterThan(0);
});

test('bez řazení podle lajků se lajky nenačítají', async ({ page }) => {
  let dotazu = 0;
  await page.route('**/api/lajky?*', (route) => { dotazu += 1; route.fulfill({ json: {} }); });
  await page.goto('/texty/?zanr=humor');
  await expect(karty(page).first()).toBeVisible();
  await page.waitForTimeout(300);
  expect(dotazu).toBe(0);
});

test('stav z URL: sdílený odkaz otevře stejný výběr', async ({ page }) => {
  await page.goto('/texty/?zanr=romantika&forma=povidka&razeni=nejkratsi');
  await expect(page.locator('[data-zanry] [data-zanr=romantika]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('select[name=forma]')).toHaveValue('povidka');
  await expect(page.locator('select[name=razeni]')).toHaveValue('nejkratsi');
  expect(new Set(await data(page, 'zanr'))).toEqual(new Set(['romantika']));
  expect(new Set(await data(page, 'forma'))).toEqual(new Set(['povidka']));
  await expect(karty(page).filter({ hasText: 'Klíč pod rohožkou' })).toHaveCount(1);
});

test('stránka žánru má stejné ovládání bez výběru žánru', async ({ page }) => {
  await page.goto('/zanr/humor/?vyzva=ano');
  await expect(page.locator('[data-zanry]')).toHaveCount(0);
  await expect(page.locator('[data-jen-vyzvy]')).toHaveAttribute('aria-pressed', 'true');
  expect(new Set(await data(page, 'zanr'))).toEqual(new Set(['humor']));
  await expect(karty(page).filter({ hasText: 'Ranní káva v testu' })).toHaveCount(1);
});

test('mobil: filtry sbalené pod Filtrovat, výzvy a hledání vidět hned @mobil', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Jen na mobilu');
  await page.goto('/texty/');
  await expect(page.locator('[data-jen-vyzvy]')).toBeVisible();
  await expect(page.locator('input[name=q]')).toBeVisible();
  await expect(page.locator('select[name=autor]')).toBeHidden();
  await page.locator('[data-prepni]').click();
  await expect(page.locator('select[name=autor]')).toBeVisible();
  await page.locator('select[name=razeni]').selectOption('nejdelsi');
  await expect(page.locator('[data-prepni]')).toHaveText('Filtrovat (1)');
  // Dlouhé názvy výzev v rozbalovacím seznamu nesmí roztáhnout stránku do strany
  const sirka = await page.evaluate(() => document.documentElement.scrollWidth - window.visualViewport.width);
  expect(sirka).toBeLessThanOrEqual(1);
});

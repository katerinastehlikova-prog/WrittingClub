// Celé toky přes formuláře: zapisují data, proto jen lokálně (Wrangler s falešným KV).
import { test, expect } from '@playwright/test';
import { HESLA } from '../../playwright.config.js';

test.skip(Boolean(process.env.BASE_URL), 'Zapisuje data, proti ostrému webu se nespouští.');
test.describe.configure({ mode: 'serial' });

async function prihlasZaves(page, heslo = HESLA.zaves) {
  await page.goto('/za-zavesem/');
  await expect(page).toHaveURL(/\/vstup\//);
  // 18+ brána je už na stránce s heslem (souhlas se pamatuje v prohlížeči)
  if (await page.locator('#brana.otevrena').count()) await page.click('#brana-ano');
  await page.fill('input[name=heslo]', heslo);
  await page.click('button[type=submit]');
}

test('špatné heslo za závěs ukáže chybu', async ({ page }) => {
  await prihlasZaves(page, 'spatne');
  await expect(page.locator('#spatne')).toBeVisible();
});

test('18+ brána před heslem, pak prázdná sekce', async ({ page }) => {
  await page.goto('/za-zavesem/');
  await expect(page.locator('#brana')).toBeVisible();
  await prihlasZaves(page);
  await expect(page).toHaveURL(/\/za-zavesem\/$/);
  await expect(page.locator('#brana')).toBeHidden(); // souhlas si prohlížeč pamatuje
  // Sekce se načte: buď „Zatím prázdno.“, nebo seznam (při opakování testu v CI už tam je text z jiného testu).
  // Delší limit: první volání funkce ve Wrangleru v CI občas trvá přes 5 s.
  await expect.poll(() => page.evaluate(() => {
    const stav = document.getElementById('stav');
    if (!stav) return document.querySelectorAll('#seznam > *').length ? 'seznam' : 'nic';
    return stav.textContent;
  }), { timeout: 15_000 }).toMatch(/^(Zatím prázdno\.|seznam)$/);
});

test('schválení, když prohlížeč fetch nepustí, projde záložním formulářem', async ({ page }) => {
  await page.goto('/poslat/');
  await page.fill('input[name=nazev]', 'Záložní cesta');
  await page.fill('input[name=autor]', 'Test Autorka');
  await page.fill('input[name=email]', 'autorka@example.cz');
  await page.selectOption('select[name=zanr]', 'za-zavesem');
  await page.selectOption('select[name=forma]', 'povidka');
  await page.fill('textarea[name=text]', 'Krátký text.');
  await page.getByLabel(/napsal\(a\) sám/).check();
  await page.check('input[name=dospely]');
  await page.click('form.formular button[type=submit]');
  await expect(page).toHaveURL(/\/dekujeme\//);

  await page.goto('/sprava-vstup/');
  await page.fill('input[name=heslo]', HESLA.sprava);
  await page.click('button[type=submit]');
  // Simulace vestavěného prohlížeče: fetch POST na frontu selže, obyčejný formulář projde.
  await page.route('**/sprava/fronta', (r) => (r.request().method() === 'POST' && r.request().resourceType() === 'fetch' ? r.abort() : r.continue()));
  const blok = page.locator('.sprava-text', { hasText: 'Záložní cesta' });
  await blok.locator('[data-krok=otevrit]').click();
  await blok.locator('[data-krok=schvalit]').click();
  await blok.locator('[data-krok=potvrdit]').click();
  await expect(page.locator('#stav')).toContainText('Hotovo: Záložní cesta');
  await expect(page).toHaveURL(/\/sprava\/$/);
  await expect(page.locator('.sprava-text', { hasText: 'Záložní cesta' })).toHaveCount(0);
});

test('text Za závěsem: formulář → schválení ve správě → čtení pod heslem', async ({ page, context }) => {
  // 1) Člen pošle text
  await page.goto('/poslat/');
  await page.fill('input[name=nazev]', 'Hedvábná noc');
  await page.fill('input[name=autor]', 'Test Autorka');
  await page.fill('input[name=email]', 'autorka@example.cz');
  await page.selectOption('select[name=zanr]', 'za-zavesem');
  await page.selectOption('select[name=forma]', 'povidka');
  await page.fill('textarea[name=text]', 'První odstavec.\n\n<script>window.xss=1</script> *kurzíva*');
  await expect(page.locator('#zaves-potvrzeni')).toBeVisible();
  await page.getByLabel(/napsal\(a\) sám/).check();
  await page.check('input[name=dospely]');
  await page.click('form.formular button[type=submit]');
  await expect(page).toHaveURL(/\/dekujeme\//);

  // 2) Kurátorka ho schválí
  await page.goto('/sprava-vstup/');
  await page.fill('input[name=heslo]', HESLA.sprava);
  await page.click('button[type=submit]');
  await expect(page).toHaveURL(/\/sprava\/$/);
  const blok = page.locator('.sprava-text', { hasText: 'Hedvábná noc' });
  await expect(blok).toContainText('autorka@example.cz'); // e-mail vidí jen správa
  await blok.locator('[data-krok=otevrit]').click();
  await expect(blok.locator('.ukazka')).toContainText('První odstavec.'); // náhled textu
  // Úprava názvu před vydáním: nový název jde do e-mailu i na web
  await blok.locator('[data-krok=upravit]').click();
  await blok.locator('.uprava-nazev').fill('Hedvábná noc v Praze');
  await blok.locator('[data-krok=schvalit]').click();
  await expect(blok.locator('.email textarea')).toContainText('díky za „Hedvábná noc v Praze“'); // návrh poděkování
  await expect(blok.locator('.email textarea')).toContainText('Ahoj Teste,'); // oslovení v 5. pádě (křestní jméno)
  await blok.locator('[data-krok=potvrdit]').click();
  await expect(page.locator('#stav')).toContainText('Hotovo: Hedvábná noc v Praze');
  // Záložka Publikované: vydaný text je v seznamu, tlačítka Skrýt a Smazat
  await page.click('[data-zalozka=publikovane]');
  const vydany = page.locator('#publikovane li', { hasText: 'Hedvábná noc' });
  await expect(vydany).toContainText('Za závěsem');
  await expect(vydany.locator('[data-pub-akce=skryt]')).toBeVisible();
  await expect(vydany.locator('[data-pub-akce=smazat]')).toBeVisible();
  // Úprava publikovaného textu: Za závěsem platí hned
  await vydany.locator('[data-pub-akce=upravit]').click();
  await expect(vydany.locator('.uprava input[name=nazev]')).toHaveValue('Hedvábná noc v Praze');
  await vydany.locator('.uprava textarea').fill('První odstavec.\n\n*kurzíva* a dovětek.');
  await vydany.locator('.uprava button[type=submit]').click();
  await expect(page.locator('#pub-stav-text')).toContainText('Upraveno: Hedvábná noc v Praze');

  // 3) Člen ho čte pod heslem; e-mail autorky ani skript se nikde neobjeví
  await prihlasZaves(page);
  await page.click('a.karta:has-text("Hedvábná noc")');
  await expect(page.locator('#telo')).toContainText('První odstavec.');
  await expect(page.locator('#telo em')).toHaveText('kurzíva');
  await expect(page.locator('#telo')).toContainText('a dovětek.');
  expect(await page.evaluate(() => window.xss)).toBeUndefined();
  expect(await page.content()).not.toContain('autorka@example.cz');

  // 3b) Lajk za závěsem: počet se uloží a po načtení zůstane
  const lajk = page.locator('#clanek .lajk');
  await expect(lajk).toHaveAttribute('aria-pressed', 'false');
  // Prohlížeč si lajk zapamatuje až po odpovědi serveru: počkat na ni, jinak reload závodí.
  const ulozeno = page.waitForResponse((r) => r.request().method() === 'POST' && /lajk/.test(r.url()));
  await lajk.click();
  await expect(lajk).toHaveAttribute('aria-pressed', 'true');
  await ulozeno;
  await page.reload();
  await expect(lajk.locator('.pocet')).toHaveText('1');
  await expect(lajk).toHaveAttribute('aria-pressed', 'true');

  // 4) Po odhlášení se k textu nedostane
  await page.goto('/api/odejit');
  await context.clearCookies();
  await page.goto('/za-zavesem/');
  await expect(page).toHaveURL(/\/vstup\//);
});

test('registrace → schválení → člen je v seznamu pro večerní e-mail', async ({ page, request }) => {
  await page.goto('/pridej-se/');
  await page.fill('input[name=jmeno]', 'Eva Testová');
  await page.fill('input[name=email]', 'eva@example.cz');
  await page.check('input[name=vek]');
  await page.check('input[name=souhlas]');
  await page.click('#formular button[type=submit]');
  await expect(page.locator('#ok')).toBeVisible();

  await page.goto('/sprava-vstup/');
  await page.fill('input[name=heslo]', HESLA.sprava);
  await page.click('button[type=submit]');
  await page.click('[data-zalozka=clenove]');
  const radek = page.locator('#registrace li', { hasText: 'eva@example.cz' });
  await radek.locator('[data-clen=schvalit]').click();
  await expect(page.locator('#clenove')).toContainText('Eva Testová');

  const prijemci = await (await request.get(`/api/odber?klic=${HESLA.email}`)).json();
  expect(prijemci.map((p) => p.email)).toContain('eva@example.cz');
});

// Ostrý Cloudflare KV vrací po zápisu ještě chvíli starou hodnotu. Simulujeme to tím, že přehled členů
// po schválení dál hlásí „čeká“. Schválená členka i tak musí hned zmizet z čekajících a objevit se mezi členy.
test('schválení členky drží, i když přehled chvíli vrací starý stav (KV)', async ({ page }) => {
  await page.goto('/pridej-se/');
  await page.fill('input[name=jmeno]', 'Olga Pomalá');
  await page.fill('input[name=email]', 'olga@example.cz');
  await page.check('input[name=vek]');
  await page.check('input[name=souhlas]');
  await page.click('#formular button[type=submit]');
  await expect(page.locator('#ok')).toBeVisible();

  await page.goto('/sprava-vstup/');
  await page.fill('input[name=heslo]', HESLA.sprava);
  await page.click('button[type=submit]');
  await page.click('[data-zalozka=clenove]');
  const radek = page.locator('#registrace li', { hasText: 'olga@example.cz' });
  await expect(radek).toBeVisible();

  // Od teď přehled vrací starý stav: olga pořád „ceka“.
  await page.route('**/sprava/prehled', async (route) => {
    const r = await route.fetch();
    const d = await r.json();
    for (const c of d.clenove) if (c.email === 'olga@example.cz') c.stav = 'ceka';
    await route.fulfill({ response: r, json: d });
  });
  const znovuNacteno = page.waitForResponse('**/sprava/prehled');
  await radek.locator('[data-clen=schvalit]').click();
  await expect(page.locator('#clenove-hlaska')).toContainText('Schváleno: Olga Pomalá');
  await expect(page.locator('#registrace')).not.toContainText('olga@example.cz');
  await expect(page.locator('#clenove')).toContainText('Olga Pomalá');
  // Ani po dalším načtení přehledu (se starými daty) se nevrátí mezi čekající.
  await znovuNacteno;
  await expect(page.locator('#registrace')).not.toContainText('olga@example.cz');
  await page.unroute('**/sprava/prehled');
});

// Kateřině na „schválit“ nešlo kliknout: byl to 14 px vysoký odkaz a lepící hlavička na mobilu zabírala třetinu obrazovky.
test('schválit člena jde trefit prstem i myší: tlačítko aspoň 44 px, nic ho nepřekrývá @mobil', async ({ page }, info) => {
  const email = `tap-${info.project.name}@example.cz`;
  await page.goto('/pridej-se/');
  await page.fill('input[name=jmeno]', `Tereza ${info.project.name}`);
  await page.fill('input[name=email]', email);
  await page.check('input[name=vek]');
  await page.check('input[name=souhlas]');
  await page.click('#formular button[type=submit]');
  await page.goto('/sprava-vstup/');
  await page.fill('input[name=heslo]', HESLA.sprava);
  await page.click('button[type=submit]');
  await page.click('[data-zalozka=clenove]');
  const tlacitko = page.locator('#registrace li', { hasText: email }).locator('[data-clen=schvalit]');
  await tlacitko.scrollIntoViewIfNeeded();
  const box = await tlacitko.boundingBox();
  expect(box.height).toBeGreaterThanOrEqual(44);
  // Po odscrollování nahoru o kus nesmí tlačítko schovat lepící hlavička.
  await page.mouse.wheel(0, 200);
  await page.evaluate(() => window.scrollBy(0, -window.innerHeight + 120));
  const nahore = await tlacitko.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return r.top < 0 || r.bottom > innerHeight || document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === el;
  });
  expect(nahore).toBe(true);
  if (info.project.name === 'mobil') await tlacitko.tap(); else await tlacitko.click();
  await expect(page.locator('#clenove-hlaska')).toContainText(`Schváleno: Tereza ${info.project.name}`);
});

// Na ostrém webu Kateřině fetch na /sprava/clenove selhal („Nepovedlo se spojit se serverem“).
// Když prohlížeč fetch nepustí, správa to pošle obyčejným formulářem a schválení i tak projde.
test('schválení člena projde, i když prohlížeč zablokuje fetch (záložní formulář)', async ({ page }) => {
  await page.goto('/pridej-se/');
  await page.fill('input[name=jmeno]', 'Evinka Záložní');
  await page.fill('input[name=email]', 'evinka@example.cz');
  await page.check('input[name=vek]');
  await page.check('input[name=souhlas]');
  await page.click('#formular button[type=submit]');
  await page.goto('/sprava-vstup/');
  await page.fill('input[name=heslo]', HESLA.sprava);
  await page.click('button[type=submit]');
  await page.click('[data-zalozka=clenove]');
  await page.route('**/sprava/clenove', (route) => (route.request().resourceType() === 'fetch' ? route.abort('failed') : route.continue()));
  await page.locator('#registrace li', { hasText: 'evinka@example.cz' }).locator('[data-clen=schvalit]').click();
  await expect(page.locator('#clenove-hlaska')).toContainText('Schváleno: Evinka Záložní');
  await expect(page).toHaveURL(/\/sprava\/#lide$/);
  await expect(page.locator('[data-panel=clenove]')).toBeVisible();
  await expect(page.locator('#clenove')).toContainText('Evinka Záložní');
  await page.unroute('**/sprava/clenove');
});

test('vypršelé přihlášení do správy: schválení řekne proč, místo aby tiše nic neudělalo', async ({ page, context }) => {
  await page.goto('/pridej-se/');
  await page.fill('input[name=jmeno]', 'Petra Odhlášená');
  await page.fill('input[name=email]', 'petra@example.cz');
  await page.check('input[name=vek]');
  await page.check('input[name=souhlas]');
  await page.click('#formular button[type=submit]');

  await page.goto('/sprava-vstup/');
  await page.fill('input[name=heslo]', HESLA.sprava);
  await page.click('button[type=submit]');
  await page.click('[data-zalozka=clenove]');
  const radek = page.locator('#registrace li', { hasText: 'petra@example.cz' });
  await expect(radek).toBeVisible();
  await context.clearCookies();
  await radek.locator('[data-clen=schvalit]').click();
  await expect(page.locator('#clenove-hlaska')).toContainText('Přihlášení do správy vypršelo');
  await expect(radek.locator('[data-clen=schvalit]')).toBeEnabled();
});

test('po registraci hezké potvrzení: co bude dál, zvolená frekvence, spam @mobil', async ({ page }, info) => {
  await page.goto('/pridej-se/');
  await page.fill('input[name=jmeno]', 'Bára Potvrzená');
  await page.fill('input[name=email]', `bara-${info.project.name}@example.cz`);
  await page.check('input[value=obe]');
  await page.check('input[name=vek]');
  await page.check('input[name=souhlas]');
  await page.click('#formular button[type=submit]');
  const ok = page.locator('#ok');
  await expect(ok).toBeVisible();
  await expect(ok).toContainText('Jsi na prahu.');
  await expect(ok).toContainText('Tvoje volba: Ranní espresso v 8:00 i Večerní šálek čaje ve 20:00.');
  await expect(ok).toContainText('spamu');
  await expect(page.locator('#formular')).toBeHidden();
  await expect(page.locator('#nadpis')).toBeHidden();
  await expect(ok).toBeFocused();
});

test('uvítací e-mail: nastavení ve správě, náhled a hláška po schválení', async ({ page, context }) => {
  await page.goto('/pridej-se/');
  await page.fill('input[name=jmeno]', 'Klára Vítaná');
  await page.fill('input[name=email]', 'klara@example.cz');
  await page.check('input[name=vek]');
  await page.check('input[name=souhlas]');
  await page.click('#formular button[type=submit]');
  await page.goto('/sprava-vstup/');
  await page.fill('input[name=heslo]', HESLA.sprava);
  await page.click('button[type=submit]');
  await page.click('[data-zalozka=clenove]');
  const zapnuto = page.locator('#uvitani input[name=zapnuto]'), heslo = page.locator('#uvitani input[name=heslo]');
  await expect(zapnuto).toBeChecked();
  await expect(heslo).toBeChecked();
  await expect(page.locator('#uvitani-stav')).toContainText('chybí Resend');

  // Náhled ukáže e-mail i s heslem za závěs
  const [nahled] = await Promise.all([context.waitForEvent('page'), page.click('#uvitani a')]);
  await expect(nahled.locator('body')).toContainText('Evo, pojď dál do světa slov a příběhů.');
  await expect(nahled.locator('body')).toContainText(HESLA.zaves);
  await nahled.close();

  // Bez Resendu schválení projde a správa řekne, že uvítání neodešlo
  await page.locator('#registrace li', { hasText: 'klara@example.cz' }).locator('[data-clen=schvalit]').click();
  await expect(page.locator('#clenove-hlaska')).toContainText('Schváleno: Klára Vítaná');
  await expect(page.locator('#clenove-hlaska')).toContainText('Uvítání neodešlo: e-maily nejsou zapnuté');
  await expect(page.locator('#clenove tr', { hasText: 'Klára Vítaná' }).locator('[data-uvitani]')).toHaveText('poslat uvítání');

  // Vypnutí se uloží
  await heslo.uncheck();
  await expect(page.locator('#uvitani-stav')).toHaveText('Uloženo.');
  await page.reload();
  await expect(page.locator('#uvitani input[name=heslo]')).not.toBeChecked();
  await page.locator('#uvitani input[name=heslo]').check();
  await expect(page.locator('#uvitani-stav')).toHaveText('Uloženo.');
});

test('pozvánka Přiveď múzu: odkaz → registrace → ve správě je vidět, kdo koho přivedl', async ({ page, request }) => {
  const eva = (await (await request.get(`/api/odber?klic=${HESLA.email}`)).json()).find((p) => p.email === 'eva@example.cz');
  expect(eva.kod).toMatch(/^[a-z2-9]{6}$/);
  // Kód se zapamatuje, i když pozvaný nejdřív projde jinou stránku
  await page.goto(`/texty/?muza=${eva.kod}`);
  await page.goto('/pridej-se/');
  await expect(page.locator('select[name=odkud]')).toHaveValue('doporuceni');
  await page.fill('input[name=jmeno]', 'Jana Pozvaná');
  await page.fill('input[name=email]', 'jana@example.cz');
  await page.check('input[name=vek]');
  await page.check('input[name=souhlas]');
  await page.click('#formular button[type=submit]');
  await expect(page.locator('#ok')).toBeVisible();

  await page.goto('/sprava-vstup/');
  await page.fill('input[name=heslo]', HESLA.sprava);
  await page.click('button[type=submit]');
  await page.click('[data-zalozka=clenove]');
  const radek = page.locator('#registrace li', { hasText: 'jana@example.cz' });
  await expect(radek).toContainText('od Eva Testová');
  await radek.locator('[data-clen=schvalit]').click();
  await expect(page.locator('#clenove')).toContainText('Jana Pozvaná');

  await expect(page.locator('#clenove tr', { hasText: 'Jana Pozvaná' })).toContainText('od Eva Testová');
});

test('karta Moje věta: označená věta se vykreslí do obrázku', async ({ page }) => {
  await page.goto('/texty/');
  await page.locator('a.karta').first().click();
  // Počkat na stránku textu: evaluate hned po kliknutí občas běžel ještě na seznamu (p = null, CI 16. 12.)
  await expect(page.locator('article.text .telo p').first()).toBeVisible();
  await page.evaluate(() => {
    const p = document.querySelector('article.text .telo p');
    const r = document.createRange(); r.selectNodeContents(p);
    getSelection().removeAllRanges(); getSelection().addRange(r);
  });
  await page.click('article.text .sdilet-vetu');
  const okno = page.locator('dialog.karta-vety');
  await expect(okno).toBeVisible();
  expect((await okno.locator('textarea').inputValue()).length).toBeGreaterThan(5);
  // Na plátně je něco nakresleného (ne jen pozadí)
  await expect.poll(() => page.evaluate(() => {
    const c = document.querySelector('dialog.karta-vety canvas');
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let tmave = 0; for (let i = 0; i < d.length; i += 4 * 97) if (d[i] < 100) tmave++;
    return tmave;
  })).toBeGreaterThan(50);
  await okno.locator('[data-karta=zavrit]').click();
  await expect(okno).toBeHidden();
});

test('lajk u veřejného textu: počet se uloží, druhý klik ho vezme zpět', async ({ page, request }) => {
  await page.goto('/texty/');
  await page.locator('a.karta').first().click();
  const lajk = page.locator('article.text .lajk');
  await expect(lajk).toBeVisible();
  await page.waitForLoadState('networkidle');
  const pred = Number(await lajk.locator('.pocet').textContent()) || 0;
  const po = String(pred + 1), puvodni = pred ? String(pred) : '';
  // Počet se ukáže hned, ale prohlížeč si lajk zapamatuje až po odpovědi serveru: na ni počkáme, jinak reload závodí.
  const ulozeno = page.waitForResponse((r) => r.url().endsWith('/api/lajky') && r.request().method() === 'POST');
  await lajk.click();
  await expect(lajk).toHaveAttribute('aria-pressed', 'true');
  await expect(lajk.locator('.pocet')).toHaveText(po);
  await ulozeno;
  await page.reload();
  await expect(lajk).toHaveAttribute('aria-pressed', 'true');
  await expect(lajk.locator('.pocet')).toHaveText(po);
  // Odlajkování: počet klesne i na serveru a po načtení zůstane dole
  const zpet = page.waitForResponse((r) => r.url().endsWith('/api/lajky') && r.request().method() === 'POST');
  await lajk.click();
  await expect(lajk).toHaveAttribute('aria-pressed', 'false');
  await zpet;
  await page.reload();
  await expect(lajk).toHaveAttribute('aria-pressed', 'false');
  await expect(lajk.locator('.pocet')).toHaveText(puvodni);
  // Neexistující text server odmítne
  const r = await request.post('/api/lajky', { data: { id: 'neexistuje' } });
  expect(r.status()).toBe(404);
});

test('když prohlížeč fetch nepustí, lajk projde formulářem', async ({ page }) => {
  await page.goto('/texty/');
  await page.locator('a.karta').first().click();
  const lajk = page.locator('article.text .lajk');
  await expect(lajk).toBeVisible();
  // Fetch POST zablokovaný (jako blokátor nebo vestavěný prohlížeč), formulář (navigace rámu) projde
  await page.route('**/api/lajky', (r) => (r.request().method() === 'POST' && r.request().resourceType() === 'fetch' ? r.abort() : r.fallback()));
  const formular = page.waitForResponse((r) => r.url().endsWith('/api/lajky') && r.request().method() === 'POST' && r.status() === 200);
  await lajk.click();
  await formular;
  await expect(lajk).toHaveAttribute('aria-pressed', 'true');
  await page.unroute('**/api/lajky');
  await page.reload();
  await expect(lajk.locator('.pocet')).not.toHaveText('');
  expect(page.url()).toContain('/texty/');
});

test('lajk, který neprojde, to řekne a jde zkusit znovu', async ({ page }) => {
  await page.goto('/texty/');
  await page.locator('a.karta').first().click();
  const lajk = page.locator('article.text .lajk');
  await expect(lajk).toBeVisible();
  let pokus = 0;
  await page.route('**/api/lajky', (r) => (r.request().method() === 'POST' && pokus++ === 0
    ? r.fulfill({ status: 503, contentType: 'application/json', body: '{"chyba":"x"}' })
    : r.fallback()));
  await lajk.click();
  await expect(lajk.locator('.popis')).toHaveText('Nevyšlo to. Zkus znovu.');
  await expect(lajk).toHaveAttribute('aria-pressed', 'false');
  await lajk.click();
  await expect(lajk).toHaveAttribute('aria-pressed', 'true');
  await expect(lajk.locator('.popis')).toHaveText('Líbí se ti');
});

test('výzva dne na úvodu i v sekci Výzvy je stejná jako v e-mailu (kalendář)', async ({ page }) => {
  const { readFileSync } = await import('node:fs');
  const { vyzvaDne, ranniVyzva, datumPraha } = await import('../../data/vyzva-dne.js');
  const kal = JSON.parse(readFileSync('data/kalendar-vyzev.json', 'utf8')).dny;
  const vecer = vyzvaDne(kal, JSON.parse(readFileSync('data/vyzvy.json', 'utf8')));
  await page.goto('/');
  await expect(page.locator('#vyzva-dne')).toHaveText(`„${vecer}“`);
  await page.goto('/vyzvy/');
  const dnes = page.locator('.vyzvy-seznam li.dnes');
  if (kal[datumPraha()]) {
    await expect(dnes.locator('a')).toContainText(vecer);
    await expect(dnes.locator('.rano')).toContainText(ranniVyzva(kal, JSON.parse(readFileSync('data/vyzvy-rano.json', 'utf8'))));
  }
});

test('správa: záložka Výzvy ukáže měsíc z kalendáře a variantu Za závěsem uloží', async ({ page }) => {
  const { readFileSync } = await import('node:fs');
  const kal = JSON.parse(readFileSync('data/kalendar-vyzev.json', 'utf8')).dny;
  await page.goto('/sprava-vstup/');
  await page.fill('input[name=heslo]', HESLA.sprava);
  await page.click('button[type=submit]');
  await expect(page).toHaveURL(/\/sprava\/$/);
  await page.goto('/sprava/#vyzvy');
  // Správa si měsíc načte sama po otevření záložky. Počkat na to, jinak druhé načtení (po výběru měsíce)
  // přepíše formulář až po vyplnění a tlačítko Uložit zůstane zakázané (CI 16. 12.).
  await expect(page.locator('form.vy-den').first()).toBeVisible();
  await page.selectOption('#vy-mesic', '2026-12');
  await expect(page.locator('#vy-stav')).toBeHidden();
  const den = page.locator('form.vy-den[data-datum="2026-12-16"]');
  await expect(den.locator('textarea[name=vecer]')).toHaveValue(kal['2026-12-16'].vecer);
  await expect(den.locator('textarea[name=rano]')).toHaveValue(kal['2026-12-16'].rano);
  await expect(page.locator('form.vy-den')).toHaveCount(31);
  // Bez GitHubu (test) se večer/ráno neuloží, ale chyba se ukáže srozumitelně
  await den.locator('textarea[name=zaves]').fill('Testovací varianta');
  await den.locator('button').click();
  await expect(den.locator('.vy-hlaska')).toContainText('GITHUB_TOKEN');
});

// Texty e-mailů ve správě: upravit pondělní ranní úvod, náhled s oslovením, vrátit výchozí. Kateřina píše z iPhonu.
test('správa: texty e-mailů po dnech, náhled s oslovením a výchozí text @mobil', async ({ page }, info) => {
  const klik = (l) => (info.project.name === 'mobil' ? l.tap() : l.click());
  await page.goto('/sprava-vstup/');
  await page.fill('input[name=heslo]', HESLA.sprava);
  await page.click('button[type=submit]');
  await klik(page.locator('[data-zalozka=emaily]'));
  const pondeli = page.locator('#em-pole form[data-klic=po]');
  await expect(pondeli.locator('textarea')).toHaveValue('{oslovení}, pět minut, než ti den sebere slova.');
  await expect(page.locator('#em-pole form')).toHaveCount(7);

  const text = `Pondělí ${info.project.name}. `;
  await pondeli.locator('textarea').fill(text);
  await klik(pondeli.locator('[data-em=osloveni]'));
  await klik(pondeli.locator('button[type=submit]'));
  await expect(pondeli.locator('.vy-hlaska')).toContainText('Uloženo');
  await expect(pondeli.locator('.stitek')).toHaveText('upraveno');

  await page.fill('#em-jmeno', 'Petr');
  await klik(pondeli.locator('[data-em=nahled]'));
  await expect(pondeli.frameLocator('iframe').locator('body')).toContainText(`Pondělí ${info.project.name}. Petře`);
  // Tlačítka aspoň 44 px (palec na iPhonu)
  expect((await pondeli.locator('button[type=submit]').boundingBox()).height).toBeGreaterThanOrEqual(44);

  await klik(pondeli.locator('[data-em=vychozi]'));
  await klik(pondeli.locator('button[type=submit]'));
  await expect(pondeli.locator('.stitek')).toHaveText('výchozí');

  // Uvítání: předmět s oslovením v náhledu
  await klik(page.locator('[data-em-typ=uvitani]'));
  const predmet = page.locator('#em-pole form[data-klic=predmet]');
  await klik(predmet.locator('[data-em=nahled]'));
  await expect(predmet.locator('.em-nahled p')).toHaveText('Předmět: Petře, pojď dál do světa slov a příběhů.');

  // E-mail autorovi po schválení: oslovení v 5. pádě v náhledu
  await klik(page.locator('[data-em-typ=autor]'));
  const schvaleni = page.locator('#em-pole form[data-klic=schvalit_telo]');
  await expect(schvaleni.locator('textarea')).toHaveValue(/^Ahoj \{oslovení\},/);
  await klik(schvaleni.locator('[data-em=nahled]'));
  await expect(schvaleni.frameLocator('iframe').locator('body')).toContainText('Ahoj Petře,');
});

test('odpověď na výzvu: zaškrtnutí ukáže 4 výzvy, odkaz z e-mailu předvybere ranní', async ({ page }) => {
  const { readFileSync } = await import('node:fs');
  const { volbyVyzev, datumPraha, zverejneneDny } = await import('../../data/vyzva-dne.js');
  const { ZVEREJNENO } = await import('../../data/zverejneno.js');
  const kal = zverejneneDny(JSON.parse(readFileSync('data/kalendar-vyzev.json', 'utf8')).dny, ZVEREJNENO);
  const volby = volbyVyzev(kal, JSON.parse(readFileSync('data/vyzvy.json', 'utf8')), JSON.parse(readFileSync('data/vyzvy-rano.json', 'utf8')), datumPraha());
  await page.goto('/poslat/');
  const box = page.locator('#volby-vyzvy');
  await expect(box).toBeHidden();
  await page.getByLabel('Odpovídám na výzvu dne').check();
  await expect(box).toBeVisible();
  await expect(box.locator('input[type=radio]')).toHaveCount(4);
  for (const v of volby) await expect(box).toContainText(v.text);
  await expect(box.locator('label').nth(0)).toContainText('Dnes ráno');
  await expect(box.locator('label').nth(3)).toContainText('Včera večer');
  // Volba je povinná, když je zaškrtnuto
  expect(await box.locator('input[type=radio]').first().evaluate((r) => r.required)).toBe(true);
  await page.getByLabel('Odpovídám na výzvu dne').uncheck();
  await expect(box).toBeHidden();

  await page.goto('/poslat/?vyzva=rano');
  await expect(page.getByLabel('Odpovídám na výzvu dne')).toBeChecked();
  await expect(box.locator(`input[value="${volby[0].hodnota}"]`)).toBeChecked();
});

test('odpověď na výzvu Za závěsem: formulář → správa ukáže výzvu → štítek na stránce textu', async ({ page }) => {
  await page.goto('/poslat/?vyzva=vecer');
  await page.fill('input[name=nazev]', 'Výzva za závěsem');
  await page.fill('input[name=autor]', 'Test Autorka');
  await page.selectOption('select[name=zanr]', 'za-zavesem');
  await page.selectOption('select[name=forma]', 'povidka');
  await page.fill('textarea[name=text]', 'Odpověď na večerní výzvu.');
  const vecer = (await page.locator('#volby-vyzvy input:checked').locator('xpath=..').textContent()).replace(/\s+/g, ' ').replace('Dnes večer', '').trim();
  await page.getByLabel(/napsal\(a\) sám/).check();
  await page.check('input[name=dospely]');
  await page.click('form.formular button[type=submit]');
  await expect(page).toHaveURL(/\/dekujeme\//);

  await page.goto('/sprava-vstup/');
  await page.fill('input[name=heslo]', HESLA.sprava);
  await page.click('button[type=submit]');
  const blok = page.locator('.sprava-text', { hasText: 'Výzva za závěsem' });
  await expect(blok.locator('.vyzva-textu')).toContainText(vecer);
  await expect(blok.locator('.vyzva-textu')).toContainText('večer');
  await blok.locator('[data-krok=otevrit]').click();
  await blok.locator('[data-krok=upravit]').click();
  await expect(blok.locator('.uprava-vyzva')).toBeVisible();
  await expect(blok.locator('.uprava-vyzva option')).toHaveCount(5); // bez výzvy + 4
  await blok.locator('[data-krok=schvalit]').click();
  await blok.locator('[data-krok=potvrdit]').click();
  await expect(page.locator('#stav')).toContainText('Hotovo: Výzva za závěsem');

  await prihlasZaves(page);
  await page.click('a.karta:has-text("Výzva za závěsem")');
  const stitek = page.locator('#clanek .odpoved-vyzvy');
  await expect(stitek).toContainText('Odpověď na výzvu');
  await expect(stitek).toContainText(vecer);
  // Štítek otevře seznam za závěsem s filtrem té výzvy
  await stitek.locator('a').click();
  await expect(page).toHaveURL(/\/za-zavesem\/\?vyzva=\d{4}-\d{2}-\d{2}-vecer$/);
  await expect(page.locator('[data-jen-vyzvy]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#seznam a.karta', { hasText: 'Výzva za závěsem' })).toBeVisible();
  // Seznam Za závěsem štítek s textem výzvy nemá
  await page.goto('/za-zavesem/');
  await expect(page.locator('a.karta', { hasText: 'Výzva za závěsem' })).not.toContainText(vecer);
});

// Výzva přidaná dodatečně ve správě (Publikované): výběr za celý měsíc, přepínač měsíců, pak filtr výzev.
// Prohlížeč má pevné datum v budoucnu, aby přepínač měl víc měsíců; server bere jen dny do (skutečného) dneška.
test('Publikované: k vydanému textu přidat výzvu ze seznamu za celý měsíc → text je ve filtru výzvy', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2030-01-15T12:00:00+01:00'));
  await page.goto('/poslat/');
  await page.fill('input[name=nazev]', 'Dodatečná výzva');
  await page.fill('input[name=autor]', 'Test Autorka');
  await page.selectOption('select[name=zanr]', 'za-zavesem');
  await page.selectOption('select[name=forma]', 'povidka');
  await page.fill('textarea[name=text]', 'Text, který výzvu dostane až po vydání.');
  await page.getByLabel(/napsal\(a\) sám/).check();
  await page.check('input[name=dospely]');
  await page.click('form.formular button[type=submit]');
  await expect(page).toHaveURL(/\/dekujeme\//);

  await page.goto('/sprava-vstup/');
  await page.fill('input[name=heslo]', HESLA.sprava);
  await page.click('button[type=submit]');
  const blok = page.locator('.sprava-text', { hasText: 'Dodatečná výzva' });
  await blok.locator('[data-krok=otevrit]').click();
  await blok.locator('[data-krok=schvalit]').click();
  await blok.locator('[data-krok=potvrdit]').click();
  await expect(page.locator('#stav')).toContainText('Hotovo: Dodatečná výzva');

  await page.click('[data-zalozka=publikovane]');
  const radek = page.locator('#publikovane li', { hasText: 'Dodatečná výzva' });
  await expect(radek.locator('.meta')).not.toContainText('výzva');
  await radek.locator('[data-pub-akce=upravit]').click();
  const mesic = radek.locator('select[name=mesic]');
  const vyzva = radek.locator('select[name=vyzva]');
  // Výchozí měsíc = měsíc zveřejnění textu (vydaný právě teď na serveru), bez výzvy
  const tedMesic = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Prague' }).slice(0, 7);
  await expect(mesic).toHaveValue(tedMesic);
  await expect(vyzva).toHaveValue('');
  // Přepínač: prosinec 2026 má všech 31 dní, ráno i večer (+ Bez výzvy)
  await mesic.selectOption('2026-12');
  await expect(vyzva.locator('option')).toHaveCount(63);
  await expect(vyzva.locator('option').nth(1)).toHaveText(/^1\. 12\. ráno: .+/);
  const popis = (await vyzva.locator('option[value="2026-12-01|vecer"]').textContent()).replace(/^1\. 12\. večer: /, '');
  await vyzva.selectOption('2026-12-01|vecer');
  // Vybraná výzva vydrží přepnutí na jiný měsíc
  await mesic.selectOption('2027-01');
  await expect(vyzva).toHaveValue('2026-12-01|vecer');
  await expect(vyzva.locator('option')).toHaveCount(1 + 1 + 62);
  await radek.locator('.uprava button[type=submit]').click();
  await expect(page.locator('#pub-stav-text')).toContainText('Upraveno: Dodatečná výzva');
  await expect(page.locator('#publikovane li', { hasText: 'Dodatečná výzva' }).locator('.meta')).toContainText('výzva 1. 12. večer');

  // Znovu otevřená úprava ukáže uloženou výzvu v jejím měsíci
  await page.locator('#publikovane li', { hasText: 'Dodatečná výzva' }).locator('[data-pub-akce=upravit]').click();
  await expect(page.locator('#publikovane li', { hasText: 'Dodatečná výzva' }).locator('select[name=mesic]')).toHaveValue('2026-12');
  await expect(page.locator('#publikovane li', { hasText: 'Dodatečná výzva' }).locator('select[name=vyzva]')).toHaveValue('2026-12-01|vecer');

  // Filtr výzev Za závěsem (PR 60) text najde, štítek na stránce textu ukazuje text výzvy z kalendáře
  await prihlasZaves(page);
  await page.goto('/za-zavesem/?vyzva=2026-12-01-vecer');
  await expect(page.locator('#seznam a.karta', { hasText: 'Dodatečná výzva' })).toBeVisible();
  await page.click('#seznam a.karta:has-text("Dodatečná výzva")');
  await expect(page.locator('#clanek .odpoved-vyzvy')).toContainText('1. prosince 2026, večer');
  await expect(page.locator('#clanek .odpoved-vyzvy')).toContainText(popis);
});

test('štítek výzvy na stránce veřejného textu, starý text bez výzvy beze změny', async ({ page }) => {
  await page.goto('/texty/e2e-vyzva/');
  const stitek = page.locator('article.text .odpoved-vyzvy');
  await expect(stitek).toContainText('Odpověď na výzvu · 19. prosince 2026, ráno');
  await expect(stitek).toContainText('Dialog dvou ponožek po praní. Třetí chybí.');
  await expect(stitek.locator('a')).toHaveAttribute('href', '/texty/?vyzva=2026-12-19-rano');
  // Ne v seznamech (hledáním, ať je text na první stránce)
  await page.goto('/texty/?q=ponozky');
  await expect(page.locator('a.karta', { hasText: 'Ponožky po praní' })).toBeVisible();
  await expect(page.locator('a.karta', { hasText: 'Ponožky po praní' })).not.toContainText('Třetí chybí');

  await page.goto('/texty/e2e-ukazka/');
  await expect(page.locator('article.text h1')).toHaveText('Poslední tramvaj');
  await expect(page.locator('article.text .odpoved-vyzvy')).toHaveCount(0);
  await expect(page.locator('article.text .stitky')).toContainText('Výzva dne');
});

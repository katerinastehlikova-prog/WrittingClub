// Testy serverových funkcí (functions/): heslo, správa, formuláře, registrace, odběr, data pro e-mail.
// Běží bez sítě: Cloudflare KV i GitHub API jsou nahrazené falešnými.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { falesneKV, formular, json, get, cookieZ } from './pomocnici.js';
import { onRequest as middleware } from '../functions/_middleware.js';
import { onRequestPost as vstup } from '../functions/api/vstup.js';
import { onRequestPost as spravaVstup } from '../functions/api/sprava-vstup.js';
import { onRequestGet as odejit } from '../functions/api/odejit.js';
import { onRequestPost as poslat } from '../functions/api/poslat.js';
import { onRequestPost as registrace } from '../functions/api/registrace.js';
import { onRequestGet as odberGet, onRequestPost as odberPost } from '../functions/api/odber.js';
import { onRequestGet as pisuGet, onRequestPost as pisuPost } from '../functions/api/dnes-pisu.js';
import { onRequestGet as zavesNove } from '../functions/api/zaves-nove.js';
import { onRequestGet as spravaData, onRequestPost as spravaAkce } from '../functions/sprava/data.js';
import { onRequestGet as clenoveGet, onRequestPost as clenovePost } from '../functions/sprava/clenove.js';
import { onRequestGet as zavesData } from '../functions/za-zavesem/data.js';
import { otisk, otiskSpravy } from '../functions/_lib.js';

const HESLO = 'tajne-heslo-zaves';
const SPRAVA = 'jine-heslo-spravy';
const KLIC = 'klic-pro-email-1234567890';
let env;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout'] });
  env = { ZAVES_HESLO: HESLO, SPRAVA_HESLO: SPRAVA, EMAIL_KLIC: KLIC, ZAVES: falesneKV(), PISU: falesneKV() };
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

// Funkce s umělým zpožděním (špatné heslo) dokončí i s falešnými časovači.
async function dokonci(slib) { await vi.runAllTimersAsync(); return slib; }
const dal = () => new Response('obsah za závěsem');

describe('Za závěsem: heslo a middleware', () => {
  it('bez cookie přesměruje na /vstup/ a obsah neodešle', async () => {
    const r = await middleware({ request: get('/za-zavesem/cist/?id=x'), env, next: dal });
    expect(r.status).toBe(303);
    expect(r.headers.get('Location')).toBe('/vstup/?dal=%2Fza-zavesem%2Fcist%2F%3Fid%3Dx');
  });

  it('chrání i data endpoint a cestu bez lomítka', async () => {
    for (const cesta of ['/za-zavesem/data', '/za-zavesem', '/za-zavesem/zebricek/']) {
      const r = await middleware({ request: get(cesta), env, next: dal });
      expect(r.status, cesta).toBe(303);
    }
  });

  it('podvržená cookie neprojde', async () => {
    const r = await middleware({ request: get('/za-zavesem/', { Cookie: 'kac_zaves=abc' }), env, next: dal });
    expect(r.status).toBe(303);
  });

  it('cookie ze správného hesla projde, odpověď je private a noindex', async () => {
    const c = `kac_zaves=${await otisk(HESLO)}`;
    const r = await middleware({ request: get('/za-zavesem/', { Cookie: c }), env, next: dal });
    expect(r.status).toBe(200);
    expect(r.headers.get('Cache-Control')).toBe('private, no-store');
    expect(r.headers.get('X-Robots-Tag')).toBe('noindex');
  });

  it('cookie správy neotevře závěs a cookie závěsu neotevře správu', async () => {
    const zaves = `kac_zaves=${await otisk(HESLO)}`;
    const sprava = `kac_sprava=${await otiskSpravy(SPRAVA)}`;
    expect((await middleware({ request: get('/za-zavesem/', { Cookie: sprava }), env, next: dal })).status).toBe(303);
    expect((await middleware({ request: get('/sprava/', { Cookie: zaves }), env, next: dal })).status).toBe(303);
  });

  it('po změně hesla stará cookie přestane platit', async () => {
    const stara = `kac_zaves=${await otisk(HESLO)}`;
    env.ZAVES_HESLO = 'nove-heslo';
    expect((await middleware({ request: get('/za-zavesem/', { Cookie: stara }), env, next: dal })).status).toBe(303);
  });

  it('bez nastaveného hesla vrátí 503 (nespadne do otevřeného stavu)', async () => {
    delete env.ZAVES_HESLO;
    expect((await middleware({ request: get('/za-zavesem/'), env, next: dal })).status).toBe(503);
    delete env.SPRAVA_HESLO;
    expect((await middleware({ request: get('/sprava/'), env, next: dal })).status).toBe(503);
  });

  it('veřejné stránky propustí beze změny', async () => {
    const r = await middleware({ request: get('/texty/'), env, next: dal });
    expect(r.status).toBe(200);
    expect(r.headers.get('Cache-Control')).toBeNull();
  });

  it('správné heslo nastaví bezpečnou cookie a vrátí na požadovanou stránku', async () => {
    const r = await vstup({ request: formular('/api/vstup', { heslo: HESLO, dal: '/za-zavesem/cist/?id=1' }), env });
    expect(r.status).toBe(303);
    expect(r.headers.get('Location')).toBe('/za-zavesem/cist/?id=1');
    const sc = r.headers.get('Set-Cookie');
    for (const p of ['HttpOnly', 'Secure', 'SameSite=Lax', 'Path=/']) expect(sc).toContain(p);
  });

  it('špatné heslo cookie nenastaví', async () => {
    const r = await dokonci(vstup({ request: formular('/api/vstup', { heslo: 'zkouska' }), env }));
    expect(r.headers.get('Set-Cookie')).toBeNull();
    expect(r.headers.get('Location')).toContain('/vstup/?chyba=1');
  });

  it('nedovolí přesměrovat jinam než za závěs (open redirect)', async () => {
    for (const cil of ['https://zly.example', '//zly.example', '/sprava/']) {
      const r = await vstup({ request: formular('/api/vstup', { heslo: HESLO, dal: cil }), env });
      expect(r.headers.get('Location'), cil).toBe('/za-zavesem/');
    }
  });

  it('odhlášení smaže cookie', async () => {
    expect(odejit().headers.get('Set-Cookie')).toContain('Max-Age=0');
  });
});

describe('Správa', () => {
  it('heslo správy: správné nastaví SameSite=Strict cookie, heslo závěsu neprojde', async () => {
    const ok = await spravaVstup({ request: formular('/api/sprava-vstup', { heslo: SPRAVA }), env });
    expect(ok.headers.get('Set-Cookie')).toContain('SameSite=Strict');
    const spatne = await dokonci(spravaVstup({ request: formular('/api/sprava-vstup', { heslo: HESLO }), env }));
    expect(spatne.headers.get('Set-Cookie')).toBeNull();
  });

  it('přihlášená správa projde middlewarem', async () => {
    const ok = await spravaVstup({ request: formular('/api/sprava-vstup', { heslo: SPRAVA }), env });
    const r = await middleware({ request: get('/sprava/data', { Cookie: cookieZ(ok) }), env, next: dal });
    expect(r.status).toBe(200);
  });
});

function zakladTextu(navic = {}) {
  return { nazev: 'Krajka', autor: 'Jana Nová', email: 'jana@example.cz', zanr: 'za-zavesem', forma: 'povidka', text: 'Odstavec jedna.\n\nOdstavec dva.', dospely: 'ano', ...navic };
}

describe('Poslat text', () => {
  it('Za závěsem jde do KV, ne na GitHub', async () => {
    const fetchMock = vi.fn(async () => new Response('{}'));
    vi.stubGlobal('fetch', fetchMock);
    const r = await poslat({ request: formular('/api/poslat', zakladTextu()), env: { ...env, GITHUB_TOKEN: 't', GITHUB_REPO: 'a/b' } });
    expect(r.headers.get('Location')).toBe('/dekujeme/');
    const klice = [...env.ZAVES.data.keys()];
    expect(klice).toHaveLength(1);
    expect(klice[0]).toMatch(/^cekajici:/);
    // Jediné volání GitHubu je upozornění (issue) a nesmí obsahovat název ani text.
    for (const [url, opt] of fetchMock.mock.calls) {
      expect(url).toMatch(/\/issues$/);
      expect(opt.body).not.toContain('Krajka');
      expect(opt.body).not.toContain('Odstavec');
    }
  });

  it('Za závěsem bez potvrzení 18+ odmítne', async () => {
    const r = await poslat({ request: formular('/api/poslat', zakladTextu({ dospely: '' })), env });
    expect(r.headers.get('Location')).toBe('/poslat/?chyba=vek');
    expect(env.ZAVES.data.size).toBe(0);
  });

  it('neplatný žánr, forma nebo prázdný text odmítne', async () => {
    for (const zmena of [{ zanr: 'xxx' }, { forma: 'roman' }, { text: '   ' }, { nazev: '' }]) {
      const r = await poslat({ request: formular('/api/poslat', zakladTextu(zmena)), env });
      expect(r.headers.get('Location'), JSON.stringify(zmena)).toBe('/poslat/?chyba=pole');
    }
  });

  it('medový hrnec: bot dostane poděkování, nic se neuloží', async () => {
    const r = await poslat({ request: formular('/api/poslat', zakladTextu({ web: 'http://spam' })), env });
    expect(r.headers.get('Location')).toBe('/dekujeme/');
    expect(env.ZAVES.data.size).toBe(0);
  });

  it('veřejný text vytvoří větev, soubor a PR; frontmatter je bezpečně escapovaný', async () => {
    const volani = [];
    vi.stubGlobal('fetch', vi.fn(async (url, opt = {}) => {
      volani.push({ url, metoda: opt.method, telo: opt.body ? JSON.parse(opt.body) : null });
      if (url.endsWith('/repos/a/b')) return Response.json({ default_branch: 'main' });
      if (url.includes('/git/ref/heads/')) return Response.json({ object: { sha: 'abc' } });
      return Response.json({});
    }));
    const zly = 'Název"\nzanr: za-zavesem';
    const r = await poslat({
      request: formular('/api/poslat', zakladTextu({ zanr: 'humor', nazev: zly })),
      env: { ...env, GITHUB_TOKEN: 't', GITHUB_REPO: 'a/b' },
    });
    expect(r.headers.get('Location')).toBe('/dekujeme/');
    const soubor = volani.find((v) => v.url.includes('/contents/src/content/texty/'));
    const obsah = Buffer.from(soubor.telo.content, 'base64').toString('utf8');
    expect(obsah).toContain('zanr: humor');
    expect(obsah.match(/^zanr:/gm)).toHaveLength(1); // podstrčený žánr nevznikl
    expect(volani.some((v) => v.url.endsWith('/pulls') && v.metoda === 'POST')).toBe(true);
  });

  it('když GitHub selže, člověk uvidí chybu (ne falešné poděkování)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('nope', { status: 401 })));
    const r = await poslat({ request: formular('/api/poslat', zakladTextu({ zanr: 'humor' })), env: { ...env, GITHUB_TOKEN: 'x', GITHUB_REPO: 'a/b' } });
    expect(r.headers.get('Location')).toBe('/poslat/?chyba=github&kod=401');
  });

  it('bez GITHUB_TOKEN řekne, že chybí nastavení', async () => {
    const r = await poslat({ request: formular('/api/poslat', zakladTextu({ zanr: 'humor' })), env: { ...env, GITHUB_TOKEN: '', GITHUB_REPO: 'a/b' } });
    expect(r.headers.get('Location')).toBe('/poslat/?chyba=nastaveni');
  });
});

describe('Schvalování Za závěsem', () => {
  it('schválení zveřejní text bez e-mailu autora, zamítnutí ho smaže', async () => {
    await env.ZAVES.put('cekajici:a', JSON.stringify({ id: 'a', nazev: 'A', autor: 'X', email: 'x@x.cz', text: 'tělo', prijato: 1 }));
    await env.ZAVES.put('cekajici:b', JSON.stringify({ id: 'b', nazev: 'B', autor: 'Y', text: 'tělo', prijato: 2 }));
    expect((await (await spravaData({ env })).json()).cekajici).toHaveLength(2);

    await spravaAkce({ request: json('/sprava/data', { akce: 'schvalit', id: 'a' }), env });
    await spravaAkce({ request: json('/sprava/data', { akce: 'zamitnout', id: 'b' }), env });

    expect(env.ZAVES.data.has('cekajici:a')).toBe(false);
    expect(env.ZAVES.data.has('cekajici:b')).toBe(false);
    expect(env.ZAVES.data.get('text:a')).not.toContain('x@x.cz');
    const index = JSON.parse(env.ZAVES.data.get('index'));
    expect(index).toHaveLength(1);
    expect(index[0].text).toBeUndefined(); // index nenese tělo

    const cteni = await (await zavesData({ request: get('/za-zavesem/data?id=a'), env })).json();
    expect(cteni.text.text).toBe('tělo');
    expect(cteni.text.email).toBeUndefined();
  });

  it('stažení odstraní text i ze seznamu', async () => {
    await env.ZAVES.put('cekajici:a', JSON.stringify({ id: 'a', nazev: 'A', autor: 'X', text: 't', prijato: 1 }));
    await spravaAkce({ request: json('/sprava/data', { akce: 'schvalit', id: 'a' }), env });
    await spravaAkce({ request: json('/sprava/data', { akce: 'stahnout', id: 'a' }), env });
    expect(env.ZAVES.data.has('text:a')).toBe(false);
    expect(JSON.parse(env.ZAVES.data.get('index'))).toHaveLength(0);
  });

  it('počet nových textů pro e-mail jen s klíčem a jen číslo', async () => {
    expect((await zavesNove({ request: get('/api/zaves-nove'), env })).status).toBe(403);
    await env.ZAVES.put('index', JSON.stringify([{ id: 'a', nazev: 'Tajný název', vydano: Date.now() }]));
    const r = await zavesNove({ request: get(`/api/zaves-nove?klic=${KLIC}`), env });
    expect(await r.json()).toEqual({ nove: 1 });
  });
});

describe('Registrace a odběr', () => {
  const zaklad = { jmeno: 'Eva', email: 'Eva@Example.cz', frekvence: 'denne', souhlas: 'ano', vek: 'ano' };

  it('bez souhlasu, 18+ nebo s neplatným e-mailem odmítne', async () => {
    for (const zmena of [{ souhlas: '' }, { vek: '' }, { email: 'neni-email' }, { frekvence: 'hodinove' }]) {
      const r = await registrace({ request: formular('/api/registrace', { ...zaklad, ...zmena }), env });
      expect(r.headers.get('Location'), JSON.stringify(zmena)).toBe('/pridej-se/?chyba=1');
    }
    expect(env.PISU.data.size).toBe(0);
  });

  it('celý životní cyklus: registrace → schválení → e-mail → změna frekvence → odhlášení', async () => {
    await registrace({ request: formular('/api/registrace', zaklad), env });
    const clen = JSON.parse(env.PISU.data.get('clen:eva@example.cz'));
    expect(clen.stav).toBe('ceka');

    // Nečlen nedostává e-mail
    expect(await (await odberGet({ request: get(`/api/odber?klic=${KLIC}`), env })).json()).toEqual([]);
    // Seznam pro správu neukazuje tokeny
    expect((await (await clenoveGet({ env })).json())[0].token).toBeUndefined();

    await clenovePost({ request: json('/sprava/clenove', { akce: 'schvalit', email: 'eva@example.cz' }), env });
    const prijemci = await (await odberGet({ request: get(`/api/odber?klic=${KLIC}`), env })).json();
    expect(prijemci).toHaveLength(1);

    expect((await odberPost({ request: json('/api/odber', { t: clen.token, akce: 'tydne' }), env })).status).toBe(200);
    expect(JSON.parse(env.PISU.data.get('clen:eva@example.cz')).frekvence).toBe('tydne');
    for (const akce of ['rano', 'obe', 'denne']) {
      expect((await odberPost({ request: json('/api/odber', { t: clen.token, akce }), env })).status).toBe(200);
      expect(JSON.parse(env.PISU.data.get('clen:eva@example.cz')).frekvence).toBe(akce);
    }

    await odberPost({ request: json('/api/odber', { t: clen.token, akce: 'odhlasit' }), env });
    expect(env.PISU.data.size).toBe(0); // údaje smazané (GDPR)
  });

  it('schválení vrátí nový stav člena bez tokenu (správa ho ukáže hned, i když KV ještě vrací starou hodnotu)', async () => {
    await registrace({ request: formular('/api/registrace', zaklad), env });
    const r = await clenovePost({ request: json('/sprava/clenove', { akce: 'schvalit', email: 'Eva@Example.cz ' }), env });
    expect(r.status).toBe(200);
    const d = await r.json();
    expect(d.ok).toBe(true);
    expect(d.clen).toMatchObject({ email: 'eva@example.cz', jmeno: 'Eva', stav: 'aktivni' });
    expect(d.clen.token).toBeUndefined();
    // Druhé kliknutí nic nerozbije a nepřepíše čas schválení
    const prvni = JSON.parse(env.PISU.data.get('clen:eva@example.cz')).schvaleno;
    const d2 = await (await clenovePost({ request: json('/sprava/clenove', { akce: 'schvalit', email: 'eva@example.cz' }), env })).json();
    expect(d2.clen.stav).toBe('aktivni');
    expect(JSON.parse(env.PISU.data.get('clen:eva@example.cz')).schvaleno).toBe(prvni);
    // Zamítnutí ohlásí smazání
    expect(await (await clenovePost({ request: json('/sprava/clenove', { akce: 'zamitnout', email: 'eva@example.cz' }), env })).json())
      .toEqual({ ok: true, smazano: true });
  });

  it('schválení jde i obyčejným formulářem (záloha, když prohlížeč nepustí fetch) a vrátí do správy s výsledkem', async () => {
    await registrace({ request: formular('/api/registrace', zaklad), env });
    const r = await clenovePost({ request: formular('/sprava/clenove', { akce: 'schvalit', email: 'eva@example.cz' }), env });
    expect(r.status).toBe(303);
    expect(r.headers.get('Location')).toBe('/sprava/?clen=schvalit&kdo=Eva&uvitani=vypnuto#lide'); // bez Resendu uvítání neodejde, správa to řekne
    expect(JSON.parse(env.PISU.data.get('clen:eva@example.cz')).stav).toBe('aktivni');
    const spatne = await clenovePost({ request: formular('/sprava/clenove', { akce: 'schvalit', email: 'nikdo@example.cz' }), env });
    expect(spatne.headers.get('Location')).toMatch(/^\/sprava\/\?clen=chyba&kdo=nikdo%40example.cz&proc=/);
  });

  it('opakovaná registrace neprozradí, že e-mail existuje, a nepřepíše stav', async () => {
    await registrace({ request: formular('/api/registrace', zaklad), env });
    await clenovePost({ request: json('/sprava/clenove', { akce: 'schvalit', email: 'eva@example.cz' }), env });
    const r = await registrace({ request: formular('/api/registrace', { ...zaklad, jmeno: 'Útočník' }), env });
    expect(r.headers.get('Location')).toBe('/pridej-se/?ok=1&f=denne');
    expect(JSON.parse(env.PISU.data.get('clen:eva@example.cz')).jmeno).toBe('Eva');
  });

  it('neplatný nebo krátký token odběru nic neprozradí', async () => {
    for (const t of ['', 'abc', 'x'.repeat(36)]) {
      expect((await odberGet({ request: get(`/api/odber?t=${t}`), env })).status).toBe(404);
    }
  });

  it('seznam příjemců bez klíče nevydá', async () => {
    expect((await odberGet({ request: get('/api/odber?klic=spatne'), env })).status).toBe(403);
  });
});

describe('Dnes píšu', () => {
  it('zapíše člověka jednou za den (bez ohledu na velikost písmen) a vydá jen s klíčem', async () => {
    await pisuPost({ request: formular('/api/dnes-pisu', { jmeno: 'Jana', co: 'povídka' }), env });
    await pisuPost({ request: formular('/api/dnes-pisu', { jmeno: 'jana', co: 'druhý díl' }), env });
    expect((await pisuGet({ request: get('/api/dnes-pisu'), env })).status).toBe(403);
    const seznam = await (await pisuGet({ request: get(`/api/dnes-pisu?klic=${KLIC}`), env })).json();
    expect(seznam).toHaveLength(1);
    expect(seznam[0].co).toBe('druhý díl');
  });
});

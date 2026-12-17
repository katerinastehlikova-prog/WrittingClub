// Texty e-mailů ve správě: 7 × ráno, 7 × večer, uvítání; oslovení v 5. pádě; KV jen rozdíly; API pro skripty.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { falesneKV, json, get } from './pomocnici.js';
import { doplnOsloveni, sloucTexty, vychoziTexty, denKlic, cistyText, KLIC_KV, DNY } from '../src/lib/texty-emailu.js';
import { uvitaciEmail } from '../src/lib/uvitani.js';
import { ranniEmail, vecerniEmail } from '../src/lib/email-ramec.js';
import { onRequestGet as spravaGet, onRequestPost as spravaPost } from '../functions/sprava/texty-emailu.js';
import { onRequestGet as apiGet } from '../functions/api/texty-emailu.js';
import { posliUvitani } from '../functions/sprava/uvitani.js';

const web = 'https://krajkachilli.cz';
let env;
beforeEach(() => { env = { PISU: falesneKV(), SITE_URL: web, EMAIL_KLIC: 'tajne' }; });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const post = async (telo) => (await spravaPost({ request: json('/sprava/texty-emailu', telo), env })).json();

describe('Oslovení v textu', () => {
  it('doplní jméno v 5. pádě', () => {
    expect(doplnOsloveni('{oslovení}, pět minut.', 'Eva')).toBe('Evo, pět minut.');
    expect(doplnOsloveni('Dobré ráno, {oslovení}.', 'Petr')).toBe('Dobré ráno, Petře.');
    expect(doplnOsloveni('{osloveni} a {Oslovení}', 'Tomáš')).toBe('Tomáši a Tomáši');
  });
  it('bez jména zmizí i s čárkou a věta začne velkým písmenem', () => {
    expect(doplnOsloveni('{oslovení}, pět minut.', '')).toBe('Pět minut.');
    expect(doplnOsloveni('Dobré ráno, {oslovení}.', '')).toBe('Dobré ráno.');
    expect(doplnOsloveni('Je středa. {oslovení}, dnes s chilli.', undefined)).toBe('Je středa. Dnes s chilli.');
    expect(doplnOsloveni('Ahoj.\n\n{oslovení}, piš.', '')).toBe('Ahoj.\n\nPiš.');
  });
  it('pseudonym nechá beze změny', () => {
    expect(doplnOsloveni('{oslovení}, piš.', 'Černá vdova')).toBe('Černá vdova, piš.');
  });
});

describe('Sada textů', () => {
  it('výchozí: 7 dní ráno i večer, všechny s oslovením, uvítání se schváleným předmětem', () => {
    const v = vychoziTexty();
    expect(Object.keys(v.rano)).toEqual(DNY);
    expect(Object.keys(v.vecer)).toEqual(DNY);
    for (const t of [...Object.values(v.rano), ...Object.values(v.vecer)]) expect(t).toContain('{oslovení}');
    expect(doplnOsloveni(v.uvitani.predmet, 'Eva')).toBe('Evo, pojď dál do světa slov a příběhů.');
  });
  it('sloučí úpravy, zahodí neznámé a prázdné', () => {
    const t = sloucTexty({ rano: { po: 'Pondělí.', xx: 'pryč', ut: '   ' }, cizi: { a: 1 }, uvitani: { tip: 'Tip.' } });
    expect(t.rano.po).toBe('Pondělí.');
    expect(t.rano.ut).toBe(vychoziTexty().rano.ut);
    expect(t.rano.xx).toBeUndefined();
    expect(t.cizi).toBeUndefined();
    expect(t.uvitani.tip).toBe('Tip.');
    expect(sloucTexty('rozbité')).toEqual(vychoziTexty());
  });
  it('čistí text: konce řádků, max. jeden prázdný řádek, předmět na jeden řádek, délka', () => {
    expect(cistyText('rano', 'po', ' a \r\n\r\n\r\n b ')).toBe('a\n\nb');
    expect(cistyText('uvitani', 'predmet', 'a\nb')).toBe('a b');
    expect(cistyText('vecer', 'po', 'x'.repeat(2000))).toHaveLength(600);
  });
  it('den v týdnu podle data', () => {
    expect(denKlic('2026-12-14')).toBe('po');
    expect(denKlic('2026-12-17')).toBe('ct');
    expect(denKlic('2026-12-20')).toBe('ne');
  });
});

describe('Šablony e-mailů s úvodem ze správy', () => {
  it('ranní a večerní ukážou úvod, prázdný řádek = nový odstavec, escapují', () => {
    const r = ranniEmail({ web, vyzva: 'V', datum: 'd', uvod: 'Evo, ráno.\n\n<b>Druhý</b>' });
    expect(r).toContain('Evo, ráno.');
    expect(r).toContain('&lt;b&gt;Druhý&lt;/b&gt;');
    expect(r).not.toContain('Pět minut, než ti den sebere slova.');
    const v = vecerniEmail({ web, vyzva: 'V', datum: 'd', uvod: 'Evo, večer.' });
    expect(v).toContain('Evo, večer.');
    expect(v).not.toContain('Zastav se.');
  });
  it('uvítání bere texty ze správy, **tučně**, prostý text bez hvězdiček', () => {
    const e = uvitaciEmail({ web, jmeno: 'Petr', texty: { predmet: '{oslovení}, vítej.', tip: 'Piš **hned**.', podpis: 'K.' } });
    expect(e.predmet).toBe('Petře, vítej.');
    expect(e.html).toContain('Petře, vítej.');
    expect(e.html).toMatch(/Piš <\/span><\/span><\/span><b style="font-weight:600"><span class="t1"><span class="t2"><span class="t3 ti">hned/);
    expect(e.text).toContain('Piš hned.');
    expect(e.text).not.toContain('**');
    expect(e.text).toMatch(/K\.$/);
    // ostatní pole zůstanou výchozí
    expect(e.html).toContain('Na pokračování');
  });
});

describe('Správa /sprava/texty-emailu', () => {
  it('uloží jen rozdíl, vrátí výchozí, hlásí upravené', async () => {
    let d = await post({ akce: 'ulozit', typ: 'rano', klic: 'po', text: '{oslovení}, pondělí.' });
    expect(d.ok).toBe(true);
    expect(d.upraveno.rano).toEqual(['po']);
    expect(JSON.parse(env.PISU.data.get(KLIC_KV))).toEqual({ rano: { po: '{oslovení}, pondělí.' } });

    d = await (await spravaGet({ env })).json();
    expect(d.texty.rano.po).toBe('{oslovení}, pondělí.');
    expect(d.vychozi.rano.po).toContain('pět minut');

    d = await post({ akce: 'vychozi', typ: 'rano', klic: 'po' });
    expect(d.upraveno.rano).toEqual([]);
    expect(JSON.parse(env.PISU.data.get(KLIC_KV))).toEqual({});

    // text shodný s výchozím nic neuloží
    await post({ akce: 'ulozit', typ: 'vecer', klic: 'st', text: vychoziTexty().vecer.st });
    expect(JSON.parse(env.PISU.data.get(KLIC_KV))).toEqual({});
  });
  it('odmítne neznámý typ a pole', async () => {
    expect((await spravaPost({ request: json('/sprava/texty-emailu', { akce: 'ulozit', typ: 'x', klic: 'po', text: 'a' }), env })).status).toBe(400);
    expect((await spravaPost({ request: json('/sprava/texty-emailu', { akce: 'ulozit', typ: 'rano', klic: 'pondeli', text: 'a' }), env })).status).toBe(400);
  });
  it('náhled neukládá a dosadí jméno', async () => {
    const d = await post({ akce: 'nahled', typ: 'vecer', klic: 'pa', text: '{oslovení}, je pátek.', jmeno: 'Marek' });
    expect(d.html).toContain('Marku, je pátek.');
    expect(d.predmet).toMatch(/^Večerní šálek čaje: /);
    const u = await post({ akce: 'nahled', typ: 'uvitani', texty: { predmet: '{oslovení}, ahoj.' }, jmeno: 'Eva' });
    expect(u.predmet).toBe('Evo, ahoj.');
    expect(env.PISU.data.has(KLIC_KV)).toBe(false);
  });
});

describe('API pro skripty a uvítání', () => {
  it('/api/texty-emailu jen s klíčem', async () => {
    expect((await apiGet({ request: get('/api/texty-emailu'), env })).status).toBe(403);
    await post({ akce: 'ulozit', typ: 'vecer', klic: 'ne', text: 'Neděle.' });
    const d = await (await apiGet({ request: get('/api/texty-emailu?klic=tajne'), env })).json();
    expect(d.vecer.ne).toBe('Neděle.');
    expect(d.rano.po).toContain('{oslovení}');
  });
  it('uvítání po schválení použije upravený text', async () => {
    const odeslane = [];
    vi.stubGlobal('fetch', vi.fn(async (url, opt) => { odeslane.push(JSON.parse(opt.body)); return new Response('{"id":"1"}'); }));
    Object.assign(env, { RESEND_API_KEY: 're', ODESILATEL: 'a@b.cz' });
    await post({ akce: 'ulozit', typ: 'uvitani', klic: 'predmet', text: '{oslovení}, jsi tu.' });
    const clen = { email: 'eva@example.cz', jmeno: 'Eva', frekvence: 'denne', stav: 'aktivni', token: 't' };
    expect(await posliUvitani(env, clen)).toBe('odeslano');
    expect(odeslane[0].subject).toBe('Evo, jsi tu.');
  });
});

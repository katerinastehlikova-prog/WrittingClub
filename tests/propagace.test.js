// Propagace: odkud člen přišel, pozvánky „Přiveď múzu“, žebříček Múza měsíce a karta „Moje věta“.
import { describe, it, expect, beforeEach } from 'vitest';
import { falesneKV, formular, json, get } from './pomocnici.js';
import { onRequestPost as registrace } from '../functions/api/registrace.js';
import { onRequestGet as odberGet, onRequestPost as odberPost } from '../functions/api/odber.js';
import { onRequestGet as muzy } from '../functions/api/muzy.js';
import { onRequestPost as clenovePost } from '../functions/sprava/clenove.js';
import { onRequestGet as prehled } from '../functions/sprava/prehled.js';
import { vecerniEmail } from '../src/lib/email-ramec.js';
import { vychoziVeta, zalom, zkrat } from '../src/lib/karta.ts';

const KLIC = 'klic-pro-email-1234567890';
let env;
beforeEach(() => { env = { EMAIL_KLIC: KLIC, PISU: falesneKV() }; });

const clen = (email) => JSON.parse(env.PISU.data.get(`clen:${email}`));
async function registruj(jmeno, email, navic = {}) {
  await registrace({ request: formular('/api/registrace', { jmeno, email, frekvence: 'denne', souhlas: 'ano', vek: 'ano', ...navic }), env });
  return clen(email);
}
const schval = (email) => clenovePost({ request: json('/sprava/clenove', { akce: 'schvalit', email }), env });

describe('Odkud a pozvánky', () => {
  it('nový člen dostane kód pozvánky a uloží se, odkud přišel', async () => {
    const eva = await registruj('Eva', 'eva@example.cz', { odkud: 'instagram' });
    expect(eva.odkud).toBe('instagram');
    expect(eva.kod).toMatch(/^[a-z2-9]{6}$/);
    expect(env.PISU.data.get(`muza:${eva.kod}`)).toBe('eva@example.cz');
  });

  it('neznámý zdroj se zahodí, platný kód múzy doplní „doporučení“', async () => {
    const eva = await registruj('Eva', 'eva@example.cz', { odkud: '<script>' });
    expect(eva.odkud).toBeUndefined();
    const jana = await registruj('Jana', 'jana@example.cz', { muza: eva.kod.toUpperCase() });
    expect(jana.priselOd).toBe(eva.kod);
    expect(jana.odkud).toBe('doporuceni');
    const petr = await registruj('Petr', 'petr@example.cz', { muza: 'neexistuje' });
    expect(petr.priselOd).toBeUndefined();
  });

  it('starší člen bez kódu ho dostane s e-mailem a v nastavení odběru', async () => {
    env.PISU.data.set('clen:old@example.cz', JSON.stringify({ email: 'old@example.cz', jmeno: 'Old', frekvence: 'denne', stav: 'aktivni', registrovano: 1, token: 't'.repeat(36) }));
    env.PISU.data.set(`token:${'t'.repeat(36)}`, 'old@example.cz');
    const [prijemce] = await (await odberGet({ request: get(`/api/odber?klic=${KLIC}`), env })).json();
    expect(prijemce.kod).toMatch(/^[a-z2-9]{6}$/);
    const odber = await (await odberGet({ request: get(`/api/odber?t=${'t'.repeat(36)}`), env })).json();
    expect(odber.kod).toBe(prijemce.kod);
  });

  it('odhlášení i odebrání smaže i kód pozvánky', async () => {
    const eva = await registruj('Eva', 'eva@example.cz');
    await odberPost({ request: json('/api/odber', { t: eva.token, akce: 'odhlasit' }), env });
    expect(env.PISU.data.size).toBe(0);
    const jana = await registruj('Jana', 'jana@example.cz');
    await clenovePost({ request: json('/sprava/clenove', { akce: 'odebrat', email: 'jana@example.cz' }), env });
    expect(env.PISU.data.has(`muza:${jana.kod}`)).toBe(false);
  });

  it('přehled ve správě ukáže zdroje a kdo koho přivedl', async () => {
    const eva = await registruj('Eva', 'eva@example.cz', { odkud: 'facebook' });
    await registruj('Jana', 'jana@example.cz', { muza: eva.kod });
    await registruj('Petr', 'petr@example.cz');
    const d = await (await prehled({ request: get('/sprava/prehled'), env })).json();
    expect(d.zdroje).toEqual({ facebook: 1, doporuceni: 1, neuvedeno: 1 });
    expect(d.clenove.find((c) => c.jmeno === 'Eva').privedl).toBe(1);
    expect(d.clenove.find((c) => c.jmeno === 'Jana').priselOdJmeno).toBe('Eva');
  });
});

describe('Múza měsíce', () => {
  it('počítá jen schválené pozvané a vrací jen jméno a počet', async () => {
    const eva = await registruj('Eva', 'eva@example.cz');
    await schval('eva@example.cz');
    await registruj('Jana', 'jana@example.cz', { muza: eva.kod });
    await registruj('Petr', 'petr@example.cz', { muza: eva.kod });
    await schval('jana@example.cz'); // Petr ještě čeká
    const seznam = await (await muzy({ env })).json();
    expect(seznam).toEqual([{ jmeno: 'Eva', pocet: 1 }]);
  });

  it('bez pozvaných je prázdný', async () => {
    await registruj('Eva', 'eva@example.cz');
    expect(await (await muzy({ env })).json()).toEqual([]);
  });
});

describe('Večerní e-mail', () => {
  it('obsahuje odkaz pro pozvání, když ho člen má', () => {
    const html = vecerniEmail({ web: 'https://krajkachilli.cz', vyzva: 'Napiš o dešti.', datum: 'pondělí', muzaUrl: 'https://krajkachilli.cz/pridej-se/?muza=abc234' });
    expect(html).toContain('Přiveď múzu');
    expect(html).toContain('/pridej-se/?muza=abc234');
    expect(vecerniEmail({ web: 'x', vyzva: 'y', datum: 'z' })).not.toContain('Přiveď múzu');
  });
});

describe('Karta Moje věta', () => {
  it('vybere první rozumně dlouhou větu', () => {
    expect(vychoziVeta('Ahoj. Tohle je věta, která má dost znaků na to, aby se hodila na kartu. Další.'))
      .toBe('Tohle je věta, která má dost znaků na to, aby se hodila na kartu.');
  });
  it('dlouhý text zkrátí na celé slovo s třemi tečkami', () => {
    const v = zkrat('slovo '.repeat(80), 220);
    expect(v.length).toBeLessThanOrEqual(220);
    expect(v.endsWith('slovo…')).toBe(true);
  });
  it('zalomí podle šířky a nenechá předložku na konci řádku', () => {
    const radky = zalom('šla jsem domů v noci a pršelo', 12, (s) => s.length);
    expect(radky.every((r) => !/\s[kKsSvVzZoOuUaAiI]$/.test(r))).toBe(true);
    expect(radky.join(' ')).toBe('šla jsem domů v noci a pršelo');
  });
});

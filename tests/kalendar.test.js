// Výzvy na jednom místě: data/kalendar-vyzev.json čte web, oba e-maily i správa. Za závěsem jen na serveru.
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { vyzvaDne, ranniVyzva, denTydne } from '../data/vyzva-dne.js';
import { ZAVES_VYZVY } from '../functions/_zaves-vyzvy.js';
import { vyzvaTydne, variantyZaves } from '../functions/za-zavesem/vyzva.js';
import { upravKalendar, naJson, onRequestGet as spravaGet, onRequestPost as spravaPost } from '../functions/sprava/vyzvy.js';
import { vecerniEmail } from '../src/lib/email-ramec.js';
import { falesneKV } from './pomocnici.js';

const KAL = JSON.parse(readFileSync('data/kalendar-vyzev.json', 'utf8'));
const vyzvy = JSON.parse(readFileSync('data/vyzvy.json', 'utf8'));
const rano = JSON.parse(readFileSync('data/vyzvy-rano.json', 'utf8'));
const iso = (n) => new Date(n * 864e5).toISOString().slice(0, 10);
const den0 = Date.UTC(2026, 11, 15) / 864e5, den1 = Date.UTC(2027, 11, 31) / 864e5;
const vsechnyDny = Array.from({ length: den1 - den0 + 1 }, (_, i) => iso(den0 + i));
const zakazane = /sex|erot|nah[áýé]|postel|vášn|touh|svléc|polib|milen/i;

describe('Kalendář výzev', () => {
  it('má večerní i ranní výzvu na každý den od 15. 12. 2026 do konce 2027', () => {
    for (const d of vsechnyDny) {
      expect(KAL.dny[d]?.vecer, d).toBeTruthy();
      expect(KAL.dny[d]?.rano, d).toBeTruthy();
    }
    expect(Object.keys(KAL.dny)).toEqual([...Object.keys(KAL.dny)].sort());
    expect(KAL.temata['2026-12'].tema).toBeTruthy();
  });
  it('prosinec 2026: nové výzvy bez sexu a milenců', () => {
    for (const d of vsechnyDny.filter((x) => x.startsWith('2026-12'))) {
      expect(KAL.dny[d].vecer, d).not.toMatch(zakazane);
      expect(KAL.dny[d].rano, d).not.toMatch(zakazane);
    }
    expect(KAL.dny['2026-12-16'].vecer).toMatch(/Čarodějka/);
    expect(KAL.dny['2026-12-24'].vecer).toMatch(/Štědrý večer/);
    expect(KAL.dny['2026-12-31'].vecer).toMatch(/Silvestr/);
  });
  it('záložní výzvy jsou bez sexu a milenců', () => {
    for (const v of vyzvy) expect(v, v).not.toMatch(zakazane);
  });
  it('kalendář má přednost, mimo něj platí záložní rotace', () => {
    expect(vyzvaDne(KAL.dny, vyzvy, '2026-12-16')).toBe(KAL.dny['2026-12-16'].vecer);
    expect(ranniVyzva(KAL.dny, rano, '2026-12-16')).toBe(KAL.dny['2026-12-16'].rano);
    expect(vyzvaDne(KAL.dny, vyzvy, '2026-12-15')).toMatch(/pouliční lampy/);
    expect(vyzvy).toContain(vyzvaDne(KAL.dny, vyzvy, '2028-01-01'));
    expect(rano).toContain(ranniVyzva(KAL.dny, rano, '2028-01-01'));
  });
  it('varianta Za závěsem je jen ve středu', () => {
    for (const d of Object.keys(ZAVES_VYZVY)) expect(denTydne(d), d).toBe(3);
  });
  it('varianty Za závěsem nejsou v kalendáři ani ve webu', () => {
    const verejne = readFileSync('data/kalendar-vyzev.json', 'utf8');
    for (const z of Object.values(ZAVES_VYZVY)) expect(verejne).not.toContain(z);
    const dist = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? dist(`${dir}/${e.name}`) : [`${dir}/${e.name}`]));
    let soubory = [];
    try { soubory = dist('dist').filter((f) => /\.(html|js)$/.test(f) && !f.includes('_worker')); } catch { /* bez buildu nic */ }
    const ukazka = Object.values(ZAVES_VYZVY)[0];
    for (const f of soubory) expect(readFileSync(f, 'utf8'), f).not.toContain(ukazka);
  });
  it('za závěsem ukáže středu z týdne, nezveřejněné měsíce ne', () => {
    expect(vyzvaTydne('2027-01-06', ZAVES_VYZVY, KAL.dny, '2027-01')).toMatchObject({ datum: '2027-01-06', dnes: true, zaves: ZAVES_VYZVY['2027-01-06'] });
    expect(vyzvaTydne('2027-01-10', ZAVES_VYZVY, KAL.dny, '2027-01')).toMatchObject({ datum: '2027-01-06', dnes: false });
    expect(vyzvaTydne('2027-01-06', ZAVES_VYZVY, KAL.dny, '2026-12')).toBeNull(); // leden ještě není venku
    expect(vyzvaTydne('2027-11-29', ZAVES_VYZVY, KAL.dny, '2027-12')).toBeNull(); // středa 1. 12. v listopadu ne
  });
  it('úpravy ze správy přebijí výchozí variantu, prázdná ji vypne', () => {
    const v = variantyZaves({ '2026-12-16': 'Nová', '2027-01-06': '' });
    expect(v['2026-12-16']).toBe('Nová');
    expect(v['2027-01-06']).toBeUndefined();
    expect(vyzvaTydne('2026-12-16', v, KAL.dny, '2026-12')).toMatchObject({ zaves: 'Nová', vyzva: KAL.dny['2026-12-16'].vecer });
  });
  it('e-mail 1. dne ohlásí měsíc, ve středu odkáže za závěsem bez obsahu varianty', () => {
    const html = vecerniEmail({ web: 'https://x.cz', vyzva: 'V', datum: 'd', mesic: { nazev: 'leden', tema: 'Nový list', popis: 'P', url: 'https://x.cz/vyzvy/#2027-01' }, zavesStreda: true });
    expect(html).toContain('Nový list');
    expect(html).toContain('/za-zavesem/');
    for (const z of Object.values(ZAVES_VYZVY)) expect(html).not.toContain(z);
    expect(vecerniEmail({ web: 'https://x.cz', vyzva: 'V', datum: 'd' })).not.toContain('Nové výzvy');
  });
});

describe('Správa výzev', () => {
  it('úprava dne změní jen ten den a zachová formát souboru', () => {
    const novy = upravKalendar(KAL, { datum: '2026-12-20', vecer: '  Nová   večerní ', rano: 'Nové ráno' });
    expect(novy.dny['2026-12-20']).toEqual({ vecer: 'Nová večerní', rano: 'Nové ráno' });
    expect(novy.dny['2026-12-21']).toEqual(KAL.dny['2026-12-21']);
    expect(naJson(KAL)).toBe(readFileSync('data/kalendar-vyzev.json', 'utf8'));
    expect(() => upravKalendar(KAL, { datum: '2026-12-20', vecer: '', rano: 'x' })).toThrow();
    expect(upravKalendar(KAL, { mesic: '2026-12', tema: 'T', popis: 'P' }).temata['2026-12']).toEqual({ tema: 'T', popis: 'P' });
  });
  it('GET bez GitHubu ukáže měsíc z buildu i s variantami Za závěsem z KV', async () => {
    const ZAVES = falesneKV();
    await ZAVES.put('vyzvy-zz', JSON.stringify({ '2026-12-16': 'Upravená' }));
    const r = await spravaGet({ request: new Request('https://x.cz/sprava/vyzvy?mesic=2026-12'), env: { ZAVES } });
    const d = await r.json();
    expect(d.zdroj).toBe('build');
    expect(d.dny).toHaveLength(31);
    expect(d.dny.find((x) => x.datum === '2026-12-16')).toMatchObject({ zaves: 'Upravená', streda: true, vecer: KAL.dny['2026-12-16'].vecer });
  });
  it('POST commitne upravený soubor do main a variantu uloží jen do KV', async () => {
    const ZAVES = falesneKV();
    const volani = [];
    const puvodni = globalThis.fetch;
    globalThis.fetch = async (url, o = {}) => {
      volani.push({ url: String(url), metoda: o.method || 'GET', telo: o.body ? JSON.parse(o.body) : null });
      if ((o.method || 'GET') === 'GET') return Response.json({ sha: 'abc', content: Buffer.from(naJson(KAL)).toString('base64') });
      return Response.json({ ok: true });
    };
    try {
      const r = await spravaPost({
        request: new Request('https://x.cz/sprava/vyzvy', { method: 'POST', body: JSON.stringify({ datum: '2026-12-23', vecer: 'Nový večer', rano: KAL.dny['2026-12-23'].rano, zaves: 'Tajná varianta' }) }),
        env: { ZAVES, GITHUB_TOKEN: 't', GITHUB_REPO: 'a/b' },
      });
      expect(await r.json()).toMatchObject({ ok: true, zmena: true });
    } finally { globalThis.fetch = puvodni; }
    const put = volani.find((v) => v.metoda === 'PUT');
    expect(put.url).toContain('/contents/data/kalendar-vyzev.json');
    expect(put.telo).toMatchObject({ sha: 'abc', branch: 'main' });
    const obsah = Buffer.from(put.telo.content, 'base64').toString('utf8');
    expect(JSON.parse(obsah).dny['2026-12-23'].vecer).toBe('Nový večer');
    expect(obsah).not.toContain('Tajná varianta');
    expect(JSON.parse(await ZAVES.get('vyzvy-zz'))).toEqual({ '2026-12-23': 'Tajná varianta' });
  });
  it('POST odmítne prázdnou výzvu a špatné datum', async () => {
    const post = (telo) => spravaPost({ request: new Request('https://x.cz/sprava/vyzvy', { method: 'POST', body: JSON.stringify(telo) }), env: {} });
    expect((await post({ datum: '2026-12-23', vecer: '', rano: 'x' })).status).toBe(400);
    expect((await post({ datum: '2026-02-30', vecer: 'x', rano: 'x' })).status).toBe(400);
  });
});

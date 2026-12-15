// Kalendář výzev 2027: výzva na každý den, zveřejnění po měsících, Za závěsem ve středu jen na serveru.
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { vyzvaDne, denTydne } from '../data/vyzva-dne.js';
import { KALENDAR } from '../data/kalendar.js';
import { ZAVES_VYZVY } from '../functions/_zaves-vyzvy.js';
import { vyzvaTydne } from '../functions/za-zavesem/vyzva.js';
import { vecerniEmail } from '../src/lib/email-ramec.js';

const vyzvy = JSON.parse(readFileSync('data/vyzvy.json', 'utf8'));
const dnyRoku = Array.from({ length: 365 }, (_, i) => new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10));

describe('Kalendář výzev 2027', () => {
  it('má výzvu na každý den roku a téma pro každý měsíc', () => {
    for (const d of dnyRoku) expect(KALENDAR.vyzvy[d], d).toBeTruthy();
    expect(Object.keys(KALENDAR.vyzvy)).toHaveLength(365);
    expect(Object.keys(KALENDAR.temata)).toHaveLength(12);
  });
  it('kalendář má přednost, mimo něj platí stará rotace', () => {
    expect(vyzvaDne(vyzvy, '2027-01-01', KALENDAR.vyzvy)).toBe(KALENDAR.vyzvy['2027-01-01']);
    expect(vyzvaDne(vyzvy, '2026-12-15', KALENDAR.vyzvy)).toMatch(/pouliční lampy/);
    expect(vyzvy).toContain(vyzvaDne(vyzvy, '2028-01-01', KALENDAR.vyzvy));
  });
  it('varianta Za závěsem je každou středu a nikdy jindy', () => {
    for (const d of dnyRoku) expect(Boolean(ZAVES_VYZVY[d]), d).toBe(denTydne(d) === 3);
  });
  it('varianty Za závěsem nejsou ve veřejném kalendáři ani ve webu', () => {
    const verejne = readFileSync('data/kalendar.js', 'utf8');
    const ukazka = Object.values(ZAVES_VYZVY)[0];
    expect(verejne).not.toContain(ukazka);
    const dist = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? dist(`${dir}/${e.name}`) : [`${dir}/${e.name}`]));
    let soubory = [];
    try { soubory = dist('dist').filter((f) => /\.(html|js)$/.test(f)); } catch { /* bez buildu nic */ }
    for (const f of soubory) expect(readFileSync(f, 'utf8'), f).not.toContain(ukazka);
  });
  it('za závěsem ukáže středu z týdne, do kterého datum patří', () => {
    expect(vyzvaTydne('2027-01-06')).toMatchObject({ datum: '2027-01-06', dnes: true, zaves: ZAVES_VYZVY['2027-01-06'] });
    expect(vyzvaTydne('2027-01-10')).toMatchObject({ datum: '2027-01-06', dnes: false }); // neděle
    expect(vyzvaTydne('2027-01-04')).toMatchObject({ datum: '2027-01-06' }); // pondělí téhož týdne
    expect(vyzvaTydne('2026-12-15')).toBeNull();
    // Týden přes konec měsíce: středa 1. 12. se v pondělí 29. 11. ještě neukáže (prosinec není venku)
    expect(vyzvaTydne('2027-11-29')).toBeNull();
    expect(vyzvaTydne('2027-12-01')).toMatchObject({ datum: '2027-12-01', dnes: true });
  });
  it('e-mail 1. dne ohlásí měsíc, ve středu odkáže za závěsem bez obsahu varianty', () => {
    const html = vecerniEmail({ web: 'https://x.cz', vyzva: 'V', datum: 'd', mesic: { nazev: 'leden', tema: 'Nový list', popis: 'P', url: 'https://x.cz/vyzvy/#2027-01' }, zavesStreda: true });
    expect(html).toContain('Nový list');
    expect(html).toContain('https://x.cz/vyzvy/#2027-01');
    expect(html).toContain('/za-zavesem/');
    for (const z of Object.values(ZAVES_VYZVY)) expect(html).not.toContain(z);
    const bezne = vecerniEmail({ web: 'https://x.cz', vyzva: 'V', datum: 'd' });
    expect(bezne).not.toContain('Nové výzvy');
  });
});

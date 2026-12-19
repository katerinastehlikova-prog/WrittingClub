// Filtry, hledání, řazení a stránkování seznamu textů (lib/filtrTextu.ts). Prohlížečová část v tests/e2e/filtry.spec.js.
import { describe, it, expect } from 'vitest';
import { ctiStav, zapisStav, vyber, projde, seznamVyzev, popisVyzvy, PRAZDNY, NA_STRANU } from '../src/lib/filtrTextu.ts';

const p = (id, o = {}) => ({ id, nazev: `Text ${id}`, autor: 'Eva', forma: 'povidka', zanr: 'humor', datum: 0, slov: 100, odpoved: false, ...o });
const stav = (o = {}) => ({ ...PRAZDNY, ...o });

describe('stav v URL', () => {
  it('výchozí stav dá prázdný dotaz a zpět se přečte stejně', () => {
    expect(zapisStav(PRAZDNY)).toBe('');
    const s = stav({ q: 'kava', zanr: 'humor', razeni: 'lajky', strana: 2, vyzva: '2026-12-19-rano', autor: 'eva' });
    expect(ctiStav(zapisStav(s))).toEqual(s);
  });
  it('nesmysly v URL ignoruje', () => {
    expect(ctiStav('?razeni=hack&strana=-3&vyzva=<script>')).toEqual(PRAZDNY);
  });
});

describe('filtry', () => {
  const texty = [
    p('a', { autor: 'Žofie Nová', nazev: 'Černá káva', odpoved: true, vyzvaDatum: '2026-12-18', vyzvaTyp: 'vecer', vyzva: 'Klíč' }),
    p('b', { odpoved: true, vyzvaDatum: '2026-12-18', vyzvaTyp: 'rano', zanr: 'romantika' }),
    p('c', { odpoved: true }), // starší text jen s vyzvaDne
    p('d', { forma: 'poezie' }),
  ];
  const ids = (s) => vyber(texty, stav(s)).vsechny.map((x) => x.id);
  it('jen odpovědi na výzvy, konkrétní výzva i celý den', () => {
    expect(ids({ vyzva: 'ano' })).toEqual(['a', 'b', 'c']);
    expect(ids({ vyzva: '2026-12-18-vecer' })).toEqual(['a']);
    expect(ids({ vyzva: '2026-12-18' })).toEqual(['a', 'b']);
  });
  it('hledá jen v názvu a jménu autora, bez diakritiky a velikosti písmen', () => {
    expect(ids({ q: 'CERNA' })).toEqual(['a']);
    expect(ids({ q: 'zofie kava' })).toEqual(['a']);
    expect(ids({ q: 'klic' })).toEqual([]); // text výzvy se neprohledává
  });
  it('kombinace filtrů a autor podle klíče', () => {
    expect(ids({ vyzva: 'ano', zanr: 'humor' })).toEqual(['a', 'c']);
    expect(ids({ autor: 'zofie-nova' })).toEqual(['a']);
    expect(ids({ forma: 'poezie', vyzva: 'ano' })).toEqual([]);
    expect(projde(texty[3], stav({ forma: 'poezie', vyzva: 'ano' }), 'vyzva')).toBe(true);
  });
  it('seznam výzev: nejnovější první, večer před ránem', () => {
    const v = seznamVyzev(texty);
    expect(v.map((x) => x.klic)).toEqual(['2026-12-18-vecer', '2026-12-18-rano']);
    expect(popisVyzvy(v[0])).toBe('18. prosince 2026, večer · Klíč');
  });
});

describe('řazení a stránky', () => {
  const texty = Array.from({ length: 23 }, (_, i) => p(`t${i}`, { datum: i, slov: (i * 7) % 23, autor: i % 2 ? 'Adam' : 'Žofie' }));
  it(`po ${NA_STRANU} na stránku, poslední strana zbytek, přetečení se srovná`, () => {
    expect(vyber(texty, stav()).naStrance).toHaveLength(10);
    expect(vyber(texty, stav({ strana: 3 })).naStrance).toHaveLength(3);
    expect(vyber(texty, stav({ strana: 9 })).strana).toBe(3);
    expect(vyber(texty, stav()).naStrance[0].id).toBe('t22');
  });
  it('nejdelší, nejkratší, autor, lajky', () => {
    const prvni = (razeni, lajky) => vyber(texty, stav({ razeni }), lajky).vsechny[0];
    expect(prvni('nejdelsi').slov).toBe(22);
    expect(prvni('nejkratsi').slov).toBe(0);
    expect(prvni('autor').autor).toBe('Adam');
    expect(prvni('lajky', new Map([['t3', 5]])).id).toBe('t3');
  });
});

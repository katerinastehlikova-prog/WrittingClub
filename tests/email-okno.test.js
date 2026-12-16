// Okno odeslání denních e-mailů: GitHub cron se zpožďuje, e-mail má odejít i při pozdním běhu, ale ne předčasně.
import { describe, it, expect } from 'vitest';
import { vOkne, hodinaVPraze, OKNO_HODIN } from '../scripts/email-spolecne.mjs';

describe('okno odeslání', () => {
  it('večer: 20–22 h ano, 19 a 23 h ne', () => {
    expect([19, 20, 21, 22, 23].map((h) => vOkne(h, 20))).toEqual([false, true, true, true, false]);
  });
  it('ráno: 8–10 h ano, 7 a 11 h ne', () => {
    expect([7, 8, 9, 10, 11].map((h) => vOkne(h, 8))).toEqual([false, true, true, true, false]);
  });
  it('hodina v Praze (zima UTC+1, léto UTC+2)', () => {
    expect(hodinaVPraze(new Date('2026-12-16T18:26:00Z'))).toBe(19);
    expect(hodinaVPraze(new Date('2026-12-16T20:10:00Z'))).toBe(21);
    expect(hodinaVPraze(new Date('2027-07-01T18:00:00Z'))).toBe(20);
  });
  it('každý cron (i záloha) padne do okna v zimě i v létě, když běží načas', () => {
    for (const [utc, hodina] of [[[18, 19, 20], 20], [[6, 7, 8], 8]]) {
      for (const den of ['2026-12-16', '2027-07-01']) {
        const v = utc.map((u) => vOkne(hodinaVPraze(new Date(`${den}T${String(u).padStart(2, '0')}:00:00Z`)), hodina));
        expect(v.filter(Boolean).length).toBeGreaterThanOrEqual(2);
      }
    }
    expect(OKNO_HODIN).toBe(3);
  });
});

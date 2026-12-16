// Ranní espresso: rozcvičky (rotace, tón), světlá šablona odolná proti Gmail dark mode, kdo co dostane.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { ranniVyzva, SVATKY } from '../data/vyzva-dne.js';
import { ranniEmail, tmavy, BARVY_RANO } from '../src/lib/email-ramec.js';
import { FREKVENCE } from '../functions/_lib.js';

const rano = JSON.parse(readFileSync('data/vyzvy-rano.json', 'utf8'));
const vecer = JSON.parse(readFileSync('data/vyzvy.json', 'utf8'));
const web = 'https://krajkachilli.cz';
const email = (o = {}) => ranniEmail({ web, vyzva: 'Popiš <kafe> & jed.', datum: 'středa 16. prosince', ...o });

describe('Ranní rozcvičky', () => {
  it('jsou krátké, unikátní a jiné než večerní výzvy', () => {
    expect(rano.length).toBeGreaterThanOrEqual(30);
    expect(new Set(rano).size).toBe(rano.length);
    for (const v of rano) expect(v.length, v).toBeLessThanOrEqual(80);
    for (const v of rano) expect(vecer).not.toContain(v);
  });
  it('bez sexu a erotiky (ta patří jen do středeční varianty Za závěsem)', () => {
    const zakazane = /sex|erot|nah[áýé]|postel|vášn|touh|svléc|polib|milen/i;
    for (const v of rano) expect(v, v).not.toMatch(zakazane);
    for (const v of [...Object.values(SVATKY.rano), ...Object.values(SVATKY.vecer)]) expect(v, v).not.toMatch(zakazane);
  });
  it('ve svátek přijde sváteční rozcvička, další den rotace pokračuje', () => {
    expect(ranniVyzva(rano, '2026-12-24')).toMatch(/Štědré ráno/);
    expect(ranniVyzva(rano, '2027-01-01')).toBe(rano[17]);
  });
  it('rotují po dnech od 15. 12. 2026 a po konci znovu od začátku', () => {
    expect(ranniVyzva(rano, '2026-12-15')).toBe(rano[0]);
    expect(ranniVyzva(rano, '2027-01-01')).toBe(rano[17]);
    expect(ranniVyzva(rano, '2026-12-14')).toBe(rano[rano.length - 1]);
    const den = new Date(Date.UTC(2026, 11, 15 + rano.length)).toISOString().slice(0, 10);
    expect(ranniVyzva(rano, den)).toBe(rano[0]);
  });
});

describe('Ranní e-mail', () => {
  it('světlý vzhled s kávou a ochrana tmavého textu v Gmailu', () => {
    const h = email();
    expect(h).toContain('<meta name="color-scheme" content="light only">');
    expect(h).toContain(`${web}/email/hlavicka-rano.jpg`);
    expect(h).toContain(`${web}/email/dnes-pisu-rano.png`);
    expect(h).toContain(`background-image:linear-gradient(${BARVY_RANO.pozadi},${BARVY_RANO.pozadi})`);
    expect(h).toContain('u + .body .t1 { background-image:linear-gradient(#fff,#fff); mix-blend-mode:multiply; }');
    expect(h).toContain('u + .body .ti { color:#e4e5e0 !important; }'); // negativ inkoustu #1b1a1f
    expect(h).toContain('Ranní espresso');
  });
  it('tmavý text se nevnořuje (dvojitá ochrana by ho zase převrátila)', () => {
    const h = email({ jenRano: true, vecerniVyzva: 'X', odberUrl: `${web}/odber/?t=a`, muzaUrl: `${web}/pridej-se/?muza=b`, nove: [{ nazev: 'N', autor: 'A', url: 'u' }], zavesNove: 1 });
    let hloubka = 0, max = 0;
    for (const m of h.matchAll(/<span class="t1">|<\/span><\/span><\/span>/g)) {
      hloubka += m[0].startsWith('<span') ? 1 : -1;
      max = Math.max(max, hloubka);
    }
    expect(max).toBe(1);
    expect(tmavy('a', 'sediva')).toContain('t3 ts');
  });
  it('escapuje výzvu', () => {
    expect(email()).toContain('Popiš &lt;kafe&gt; &amp; jed.');
  });
  it('„jen ráno“ dostane novinky a večerní výzvu, „obojí“ jen pozvánku na večer', () => {
    const o = { vecerniVyzva: 'Robot se učí lhát.', nove: [{ nazev: 'Autobus', autor: 'Bára', url: `${web}/texty/a/` }], zavesNove: 2 };
    const jen = email({ ...o, jenRano: true });
    expect(jen).toContain('Na večer, kdyby zbyl čas');
    expect(jen).toContain('Robot se učí lhát.');
    expect(jen).toContain('Nově na webu');
    expect(jen).toContain('přibyly 2 nové texty');
    const obe = email(o);
    expect(obe).not.toContain('Robot se učí lhát.');
    expect(obe).not.toContain('Nově na webu');
    expect(obe).toContain('Ve 20:00 dorazí Večerní šálek čaje');
  });
});

describe('Volba e-mailů', () => {
  it('ráno, večer, obojí nebo neděle', () => {
    expect(FREKVENCE).toEqual(['rano', 'denne', 'obe', 'tydne']);
  });
});

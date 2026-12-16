// Náhledové obrázky pro sdílení odkazu (Open Graph, 1200×630), generované při buildu.
// Satori skládá HTML-like strom do SVG (text převede na křivky), resvg z něj udělá PNG.
// Vzhled = světlý Budoár: krémové pozadí, Josefin Sans tenké kapitálky, Cormorant, karmín, ČB foto.
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const OG_SIRKA = 1200;
export const OG_VYSKA = 630;

const KOREN = process.cwd();
const JOSEFIN = 'Josefin';
const CORMORANT = 'Cormorant';
const BARVY = { pozadi: '#faf7f3', inkoust: '#1b1a1f', sediva: '#6d6870', linka: '#e2dbd4', karmin: '#b3122b' };

// Celé TTF (OFL, Google Fonts) – @fontsource WOFF jsou rozdělené na subsety a satori mezi nimi
// neumí skládat znaky (č, ř, ž se rozpadaly).
const font = (soubor: string) => readFileSync(join(KOREN, 'src/assets/fonty', soubor));

let fonty: Parameters<typeof satori>[1]['fonts'] | undefined;
function nactiFonty() {
  fonty ??= [
    { name: 'Josefin', data: font('JosefinSans_300Light.ttf'), weight: 300, style: 'normal' },
    { name: 'Josefin', data: font('JosefinSans_400Regular.ttf'), weight: 400, style: 'normal' },
    { name: 'Cormorant', data: font('CormorantGaramond_500Medium.ttf'), weight: 500, style: 'normal' },
    { name: 'Cormorant', data: font('CormorantGaramond_500Medium_Italic.ttf'), weight: 500, style: 'italic' },
  ];
  return fonty;
}

let foto: string | undefined;
function fotoUrl() {
  foto ??= 'data:image/jpeg;base64,' + readFileSync(join(KOREN, 'src/assets/og-foto.jpg')).toString('base64');
  return foto;
}

// Minimální „JSX“ bez Reactu: satori bere objekty { type, props }.
type Uzel = { type: string; props: Record<string, unknown> };
const h = (type: string, style: Record<string, unknown>, ...children: unknown[]): Uzel => ({
  type, props: { style: { display: 'flex', ...style }, children: children.length === 1 ? children[0] : children },
});

// Logo „KRAJKA & CHILLI“ jako v hlavičce webu.
function logo(velikost: number) {
  const kapitalky = { fontFamily: JOSEFIN, fontWeight: 300, letterSpacing: `${velikost * 0.45}px`, textTransform: 'uppercase' };
  return h('div', { alignItems: 'center', fontSize: velikost, color: BARVY.inkoust },
    h('span', { ...kapitalky, marginRight: velikost * 0.5 }, 'Krajka'),
    h('span', { fontFamily: CORMORANT, fontStyle: 'italic', color: BARVY.karmin, fontSize: velikost * 1.55, marginRight: velikost * 0.95, marginTop: -velikost * 0.15 }, '&'),
    h('span', kapitalky, 'Chilli'),
  );
}

function rozvrzeni(levy: Uzel) {
  return h('div', { width: OG_SIRKA, height: OG_VYSKA, background: BARVY.pozadi },
    h('div', { width: 760, height: OG_VYSKA, boxSizing: 'border-box', flexShrink: 0, flexDirection: 'column', justifyContent: 'space-between', padding: '64px 72px 56px' }, levy.props.children),
    h('div', { width: 440, height: OG_VYSKA, flexShrink: 0, position: 'relative' },
      { type: 'img', props: { src: fotoUrl(), width: 440, height: 630, style: { width: 440, height: 630, objectFit: 'cover' } } },
      // tenká karmínová linka na předělu – stejná jako akcenty webu
      h('div', { position: 'absolute', left: 0, top: 0, width: 6, height: '100%', background: BARVY.karmin }),
    ),
  );
}

const sloupec = (...deti: unknown[]) => h('div', { flexDirection: 'column' }, ...deti);
const carka = () => h('div', { width: 64, height: 1, background: BARVY.inkoust, margin: '30px 0' });
const malyNadpis = (t: string, barva = BARVY.sediva) =>
  h('div', { fontFamily: JOSEFIN, fontWeight: 400, fontSize: 19, letterSpacing: '5px', textTransform: 'uppercase', color: barva }, t);

/** Hlavní náhled webu. */
export function stromKlub(): Uzel {
  return rozvrzeni(sloupec(
    malyNadpis('Klub tvůrčího psaní'),
    sloupec(
      h('div', { fontFamily: CORMORANT, fontWeight: 500, fontSize: 64, lineHeight: 1.08, color: BARVY.inkoust, flexDirection: 'column' },
        h('span', {}, 'Každý den –'),
        h('span', {}, 'ráno či večer.'),
        h('span', { fontStyle: 'italic', color: BARVY.karmin }, 'Jedna výzva,'),
        h('span', { fontStyle: 'italic', color: BARVY.karmin }, 'deset minut psaní.'),
      ),
      carka(),
      h('div', { fontFamily: JOSEFIN, fontWeight: 300, fontSize: 24, color: BARVY.sediva, lineHeight: 1.45 }, 'Povídky, básně a texty na pokračování od autorů klubu.'),
    ),
    logo(24),
  ));
}

/** Náhled jednoho textu: žánr, název, autor. Bez obsahu textu. */
export function stromText(t: { nazev: string; autor: string; stitek: string }): Uzel {
  const n = t.nazev.length;
  const velikost = n <= 18 ? 84 : n <= 32 ? 70 : n <= 55 ? 56 : 46;
  // Jednopísmenné předložky a spojky nenechávat na konci řádku (česká typografie).
  const nazev = (n > 90 ? t.nazev.slice(0, 88).trimEnd() + '…' : t.nazev).replace(/(^|\s)([kKsSvVzZoOuUaAiI])\s/g, '$1$2\u00a0');
  return rozvrzeni(sloupec(
    malyNadpis(t.stitek, BARVY.karmin),
    sloupec(
      h('div', { fontFamily: CORMORANT, fontWeight: 500, fontSize: velikost, lineHeight: 1.06, color: BARVY.inkoust }, nazev),
      carka(),
      h('div', { fontFamily: JOSEFIN, fontWeight: 300, fontSize: 28, letterSpacing: '3px', textTransform: 'uppercase', color: BARVY.inkoust }, t.autor),
    ),
    logo(24),
  ));
}

export async function vykresli(strom: Uzel, sirka = OG_SIRKA, vyska = OG_VYSKA): Promise<Buffer> {
  const svg = await satori(strom as never, { width: sirka, height: vyska, fonts: nactiFonty() });
  return new Resvg(svg, { fitTo: { mode: 'width', value: sirka } }).render().asPng();
}

export async function vykresliSvg(strom: Uzel, sirka: number, vyska: number): Promise<string> {
  return satori(strom as never, { width: sirka, height: vyska, fonts: nactiFonty() });
}

/** Ikona: karmínový ampersand z loga na krémovém podkladu. */
export function stromIkona(velikost: number, zaobleni = true): Uzel {
  return h('div', {
    width: velikost, height: velikost, background: BARVY.pozadi, alignItems: 'center', justifyContent: 'center',
    borderRadius: zaobleni ? velikost * 0.22 : 0,
  },
    h('span', { fontFamily: CORMORANT, fontStyle: 'italic', fontWeight: 500, color: BARVY.karmin, fontSize: velikost * 0.95, marginTop: -velikost * 0.12 }, '&'),
  );
}

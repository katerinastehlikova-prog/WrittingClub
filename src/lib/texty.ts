import { getCollection, type CollectionEntry } from 'astro:content';
import { ZANRY, FORMY } from './kategorie';

export type Text = CollectionEntry<'texty'>;

export async function verejneTexty(): Promise<Text[]> {
  const vse = await getCollection('texty');
  return vse.sort((a, b) => b.data.datum.getTime() - a.data.datum.getTime());
}

export function odkaz(t: Text): string {
  return `/texty/${t.id}/`;
}

export function stitky(t: Text): string {
  const casti: string[] = [ZANRY[t.data.zanr].nazev, FORMY[t.data.forma]];
  if (t.data.serie) casti.push(t.data.dil ? `${t.data.serie}, díl ${t.data.dil}` : t.data.serie);
  if (t.data.vyzvaDne) casti.push('Výzva dne');
  return casti.join(' · ');
}

// Série = texty se stejným názvem série (bez ohledu na velikost písmen a diakritiku),
// Texty Za závěsem mají vlastní série v Cloudflare KV.
export function klicSerie(nazev: string): string {
  return nazev.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

export async function dilySerie(t: Text): Promise<Text[]> {
  if (!t.data.serie) return [];
  const klic = klicSerie(t.data.serie);
  const vse = await getCollection('texty', (x) => !!x.data.serie && klicSerie(x.data.serie) === klic);
  return vse.sort((a, b) =>
    (a.data.dil ?? Infinity) - (b.data.dil ?? Infinity) || a.data.datum.getTime() - b.data.datum.getTime());
}

export async function nazvySerii(): Promise<string[]> {
  const vse = await verejneTexty();
  const mapa = new Map<string, string>();
  for (const t of vse) if (t.data.serie) mapa.set(klicSerie(t.data.serie), t.data.serie);
  return [...mapa.values()].sort((a, b) => a.localeCompare(b, 'cs'));
}

export function datum(d: Date): string {
  return d.toLocaleDateString('cs-CZ', { day: 'numeric', month: 'long', year: 'numeric' });
}

import { getCollection, type CollectionEntry } from 'astro:content';
import { ZANRY, FORMY } from './kategorie';

export type Text = CollectionEntry<'texty'>;

export async function verejneTexty(): Promise<Text[]> {
  const vse = await getCollection('texty', (t) => t.data.zanr !== 'za-zavesem');
  return vse.sort((a, b) => b.data.datum.getTime() - a.data.datum.getTime());
}

export async function textyZaZavesem(): Promise<Text[]> {
  const vse = await getCollection('texty', (t) => t.data.zanr === 'za-zavesem');
  return vse.sort((a, b) => b.data.datum.getTime() - a.data.datum.getTime());
}

export function odkaz(t: Text): string {
  return t.data.zanr === 'za-zavesem' ? `/za-zavesem/${t.id}/` : `/texty/${t.id}/`;
}

export function stitky(t: Text): string {
  const casti: string[] = [ZANRY[t.data.zanr].nazev, FORMY[t.data.forma]];
  if (t.data.vyzvaDne) casti.push('Výzva dne');
  return casti.join(' · ');
}

export function datum(d: Date): string {
  return d.toLocaleDateString('cs-CZ', { day: 'numeric', month: 'long', year: 'numeric' });
}

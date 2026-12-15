import { getCollection, type CollectionEntry } from 'astro:content';
import type { Text } from './texty';

export type Profil = CollectionEntry<'autori'>;

// Klíč autora z volného pole „autor“. Musí odpovídat funkci klic() ve functions/api/profil.js.
export function klicAutora(jmeno: string): string {
  return jmeno.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'anonym';
}

export function pocetSlov(t: Text): number {
  return ((t.body ?? '').match(/\S+/g) || []).length;
}

export interface Autor {
  klic: string;
  jmeno: string;
  profil?: Profil;
  texty: Text[]; // od nejnovějšího
  slov: number;
  vyzev: number;
  serie: number; // nejdelší řada po sobě jdoucích dní s textem
  prvni: Date;
  posledni: Date;
}

function den(d: Date): number {
  return Math.floor(d.getTime() / 86400000);
}

export function nejdelsiSerie(texty: Text[]): number {
  const dny = [...new Set(texty.map((t) => den(t.data.datum)))].sort((a, b) => a - b);
  let nej = 0, akt = 0, pred = NaN;
  for (const d of dny) {
    akt = d === pred + 1 ? akt + 1 : 1;
    nej = Math.max(nej, akt);
    pred = d;
  }
  return nej;
}

// Nejčastější zápis jména (při shodě ten novější), aby jeden překlep nepřepsal jméno autora.
function nejcastejsi(jmena: string[]): string {
  const pocty = new Map<string, number>();
  for (const j of jmena) pocty.set(j, (pocty.get(j) ?? 0) + 1);
  return jmena.reduce((nej, j) => ((pocty.get(j) ?? 0) > (pocty.get(nej) ?? 0) ? j : nej), jmena[0]);
}

export async function profily(): Promise<Map<string, Profil>> {
  const vse = await getCollection('autori');
  return new Map(vse.map((p) => [p.id, p]));
}

// Seskupí texty podle autora. Jméno bere z profilu, jinak z nejnovějšího textu.
export async function autori(texty: Text[]): Promise<Autor[]> {
  const prof = await profily();
  const skupiny = new Map<string, Text[]>();
  for (const t of texty) {
    const k = klicAutora(t.data.autor);
    if (!skupiny.has(k)) skupiny.set(k, []);
    skupiny.get(k)!.push(t);
  }
  return [...skupiny].map(([klic, ts]) => {
    ts.sort((a, b) => b.data.datum.getTime() - a.data.datum.getTime());
    const profil = prof.get(klic);
    return {
      klic,
      jmeno: profil?.data.jmeno ?? nejcastejsi(ts.map((t) => t.data.autor.trim())),
      profil,
      texty: ts,
      slov: ts.reduce((s, t) => s + pocetSlov(t), 0),
      vyzev: ts.filter((t) => t.data.vyzvaDne).length,
      serie: nejdelsiSerie(ts),
      prvni: ts[ts.length - 1].data.datum,
      posledni: ts[0].data.datum,
    };
  }).sort((a, b) => a.jmeno.localeCompare(b.jmeno, 'cs'));
}

export function tvar(n: number, jedna: string, dve: string, pet: string): string {
  return n === 1 ? jedna : n >= 2 && n <= 4 ? dve : pet;
}

export function sklonuj(n: number, jedna: string, dve: string, pet: string): string {
  return `${n.toLocaleString('cs-CZ')} ${tvar(n, jedna, dve, pet)}`;
}

// ---------- měsíční žebříček ----------
const MESICE = ['leden', 'únor', 'březen', 'duben', 'květen', 'červen', 'červenec', 'srpen', 'září', 'říjen', 'listopad', 'prosinec'];

export function klicMesice(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function nazevMesice(klic: string): string {
  const [r, m] = klic.split('-').map(Number);
  const n = MESICE[m - 1];
  return `${n.charAt(0).toUpperCase()}${n.slice(1)} ${r}`;
}

export interface Kategorie {
  nazev: string;
  popis: string;
  jednotka: [string, string, string];
  poradi: { autor: Autor; hodnota: number }[];
}

export interface Mesic {
  klic: string;
  nazev: string;
  pocetTextu: number;
  kategorie: Kategorie[];
  novacci: Autor[];
}

// Měsíce od nejnovějšího. Každý měsíc začíná od nuly.
export async function mesice(texty: Text[], nejvys = 5): Promise<Mesic[]> {
  const vsichni = await autori(texty);
  const debut = new Map(vsichni.map((a) => [a.klic, klicMesice(a.prvni)]));
  const klice = [...new Set(texty.map((t) => klicMesice(t.data.datum)))].sort().reverse();
  const vysledek: Mesic[] = [];
  for (const klic of klice) {
    const vMesici = texty.filter((t) => klicMesice(t.data.datum) === klic);
    const lide = await autori(vMesici);
    const top = (fn: (a: Autor) => number) =>
      lide.map((a) => ({ autor: a, hodnota: fn(a) })).filter((x) => x.hodnota > 0)
        .sort((a, b) => b.hodnota - a.hodnota || a.autor.jmeno.localeCompare(b.autor.jmeno, 'cs')).slice(0, nejvys);
    vysledek.push({
      klic,
      nazev: nazevMesice(klic),
      pocetTextu: vMesici.length,
      kategorie: [
        { nazev: 'Nejpilnější pero', popis: 'Nejvíc textů', jednotka: ['text', 'texty', 'textů'], poradi: top((a) => a.texty.length) },
        { nazev: 'Maratonec', popis: 'Nejvíc napsaných slov', jednotka: ['slovo', 'slova', 'slov'], poradi: top((a) => a.slov) },
        { nazev: 'Večerní rituál', popis: 'Nejvíc textů podle výzvy dne', jednotka: ['výzva', 'výzvy', 'výzev'], poradi: top((a) => a.vyzev) },
        { nazev: 'Bez přestávky', popis: 'Nejdelší řada dní s textem', jednotka: ['den', 'dny', 'dní'], poradi: top((a) => (a.serie > 1 ? a.serie : 0)) },
      ],
      novacci: lide.filter((a) => debut.get(a.klic) === klic),
    });
  }
  return vysledek;
}

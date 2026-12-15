import { KALENDAR } from '../../data/kalendar.js';
import { ZVEREJNENO } from '../../data/zverejneno.js';

export interface DenKalendare { datum: string; text: string; den: number; }
export interface MesicKalendare { mesic: string; nazev: string; tema: string; popis: string; dny: DenKalendare[]; }

const MESICE = ['leden', 'únor', 'březen', 'duben', 'květen', 'červen', 'červenec', 'srpen', 'září', 'říjen', 'listopad', 'prosinec'];
const MESICE_2 = ['ledna', 'února', 'března', 'dubna', 'května', 'června', 'července', 'srpna', 'září', 'října', 'listopadu', 'prosince'];

export const nazevMesice = (mesic: string) => `${MESICE[Number(mesic.slice(5, 7)) - 1]} ${mesic.slice(0, 4)}`;
export const hezkeDatum = (datum: string) => `${Number(datum.slice(8, 10))}. ${MESICE_2[Number(datum.slice(5, 7)) - 1]} ${datum.slice(0, 4)}`;

// Zveřejněné měsíce kalendáře (do ZVEREJNENO včetně), nejnovější první.
export function zverejneneMesice(doMesice: string = ZVEREJNENO): MesicKalendare[] {
  const temata = KALENDAR.temata as Record<string, { tema: string; popis: string }>;
  const vyzvy = KALENDAR.vyzvy as Record<string, string>;
  return Object.keys(temata).filter((m) => m <= doMesice).sort().reverse().map((mesic) => ({
    mesic, nazev: nazevMesice(mesic), ...temata[mesic],
    dny: Object.keys(vyzvy).filter((d) => d.startsWith(mesic)).sort().map((datum) => ({ datum, text: vyzvy[datum], den: Number(datum.slice(8, 10)) })),
  }));
}

// { datum: text } pro zveřejněné dny. Do prohlížeče posíláme jen poslední zveřejněný měsíc (dnešek leží v něm).
export function zverejnenyKalendar(jenPosledni = false, doMesice: string = ZVEREJNENO): Record<string, string> {
  const mesice = zverejneneMesice(doMesice);
  return Object.fromEntries((jenPosledni ? mesice.slice(0, 1) : mesice).flatMap((m) => m.dny.map((d) => [d.datum, d.text])));
}

import KALENDAR from '../../data/kalendar-vyzev.json';
import { ZVEREJNENO } from '../../data/zverejneno.js';
import { ZAVES_VYZVY } from '../../functions/_zaves-vyzvy.js';

export interface DenKalendare { datum: string; vecer: string; rano: string; den: number; streda: boolean; zaves: boolean; }
export interface MesicKalendare { mesic: string; nazev: string; tema: string; popis: string; dny: DenKalendare[]; }
type Den = { vecer: string; rano: string };

const MESICE = ['leden', 'únor', 'březen', 'duben', 'květen', 'červen', 'červenec', 'srpen', 'září', 'říjen', 'listopad', 'prosinec'];
const MESICE_2 = ['ledna', 'února', 'března', 'dubna', 'května', 'června', 'července', 'srpna', 'září', 'října', 'listopadu', 'prosince'];

export const nazevMesice = (mesic: string) => `${MESICE[Number(mesic.slice(5, 7)) - 1]} ${mesic.slice(0, 4)}`;
export const hezkeDatum = (datum: string) => `${Number(datum.slice(8, 10))}. ${MESICE_2[Number(datum.slice(5, 7)) - 1]} ${datum.slice(0, 4)}`;
const streda = (datum: string) => new Date(`${datum}T12:00:00Z`).getUTCDay() === 3;
// Jen ano/ne, jestli má den variantu Za závěsem (text varianty se na web nikdy nedostane).
const maZaves = (datum: string) => Boolean((ZAVES_VYZVY as Record<string, string>)[datum]);

// Zveřejněné měsíce kalendáře (do ZVEREJNENO včetně), nejnovější první. Budoucí měsíce se na web nedostanou.
export function zverejneneMesice(doMesice: string = ZVEREJNENO): MesicKalendare[] {
  const temata = KALENDAR.temata as Record<string, { tema: string; popis: string }>;
  const dny = KALENDAR.dny as Record<string, Den>;
  const mesice = [...new Set(Object.keys(dny).map((d) => d.slice(0, 7)))].filter((m) => m <= doMesice).sort().reverse();
  return mesice.map((mesic) => ({
    mesic, nazev: nazevMesice(mesic), tema: temata[mesic]?.tema ?? '', popis: temata[mesic]?.popis ?? '',
    dny: Object.keys(dny).filter((d) => d.startsWith(mesic)).sort()
      .map((datum) => ({ datum, ...dny[datum], den: Number(datum.slice(8, 10)), streda: streda(datum), zaves: maZaves(datum) })),
  }));
}

// { datum: { vecer, rano } } jen pro zveřejněné dny (posílá se do prohlížeče, aby web počítal dnešek bez buildu).
export function zverejnenyKalendar(doMesice: string = ZVEREJNENO): Record<string, Den> {
  return Object.fromEntries(zverejneneMesice(doMesice).flatMap((m) => m.dny.map((d) => [d.datum, { vecer: d.vecer, rano: d.rano }])));
}

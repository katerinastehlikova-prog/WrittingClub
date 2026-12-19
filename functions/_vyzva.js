// Odpověď na výzvu dne: z volby „YYYY-MM-DD|rano“ dopočítá text výzvy na serveru (prohlížeči nevěříme)
// a uloží TEXT + datum + typ. Text se tak nezmění, ani když se kalendář později upraví.
import KALENDAR from '../data/kalendar-vyzev.json';
import ZALOHA from '../data/vyzvy.json';
import ZALOHA_RANO from '../data/vyzvy-rano.json';
import { ZVEREJNENO } from '../data/zverejneno.js';
import { vyzvaPodle, rozeberVolbu, datumPraha, predchoziDen, zverejneneDny } from '../data/vyzva-dne.js';

// jenNedavne: formulář bere jen dnešek a včerejšek (+ den rezervy kolem půlnoci). Správa smí jakýkoli den.
export function vyzvaZVolby(hodnota, { jenNedavne = true, dnes = datumPraha() } = {}) {
  const v = rozeberVolbu(hodnota);
  if (!v) return null;
  if (jenNedavne) {
    const vcera = predchoziDen(dnes);
    if (![dnes, vcera, predchoziDen(vcera)].includes(v.datum)) return null;
  }
  const text = vyzvaPodle(zverejneneDny(KALENDAR.dny, ZVEREJNENO), ZALOHA, ZALOHA_RANO, v.datum, v.typ);
  return text ? { vyzva: text, vyzvaDatum: v.datum, vyzvaTyp: v.typ } : null;
}

// Řádky hlavičky .md s výzvou (JSON řetězec je platný YAML; datum v uvozovkách, ať zůstane textem).
export const radkyVyzvy = (v) => (v
  ? [`vyzva: ${JSON.stringify(v.vyzva)}`, `vyzvaDatum: ${JSON.stringify(v.vyzvaDatum)}`, `vyzvaTyp: ${v.vyzvaTyp}`]
  : []);

// Přepíše výzvu v hlavičce .md. v = { vyzva, vyzvaDatum, vyzvaTyp } nebo null (odebrat).
export function nastavVyzvu(hlavicka, v) {
  const bez = hlavicka.split('\n').filter((r) => !/^(vyzva|vyzvaDatum|vyzvaTyp|vyzvaDne):/.test(r));
  return [...bez, `vyzvaDne: ${Boolean(v)}`, ...radkyVyzvy(v)].join('\n');
}

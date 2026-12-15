import { ZAVES_VYZVY } from '../_zaves-vyzvy.js';
import { KALENDAR } from '../../data/kalendar.js';
import { datumPraha } from '../../data/vyzva-dne.js';

const dny = (iso) => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5; };
const iso = (n) => new Date(n * 864e5).toISOString().slice(0, 10);

// Varianta Za závěsem pro týden (po–ne), do kterého patří datum. Budoucí měsíce se neukazují.
export function vyzvaTydne(datum) {
  const n = dny(datum), poNedele = (new Date(n * 864e5).getUTCDay() + 6) % 7;
  for (let i = 0; i < 7; i++) {
    const d = iso(n - poNedele + i);
    if (ZAVES_VYZVY[d] && d.slice(0, 7) <= datum.slice(0, 7)) {
      return { datum: d, vyzva: KALENDAR.vyzvy[d] || '', zaves: ZAVES_VYZVY[d], dnes: d === datum };
    }
  }
  return null;
}

// GET /za-zavesem/vyzva → { datum, vyzva, zaves, dnes } nebo null. Chráněno middlewarem (heslo členů).
export async function onRequestGet() {
  return Response.json(vyzvaTydne(datumPraha()));
}

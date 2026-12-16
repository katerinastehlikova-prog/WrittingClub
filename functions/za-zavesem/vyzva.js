import { ZAVES_VYZVY } from '../_zaves-vyzvy.js';
import KALENDAR from '../../data/kalendar-vyzev.json';
import { datumPraha } from '../../data/vyzva-dne.js';
import { ZVEREJNENO } from '../../data/zverejneno.js';

const dny = (iso) => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5; };
const iso = (n) => new Date(n * 864e5).toISOString().slice(0, 10);

// Úpravy variant Za závěsem ze správy: KV ZAVES, klíč „vyzvy-zz“ = { datum: text }. Prázdný text = varianta ten den není.
export const KLIC_ZZ = 'vyzvy-zz';
export async function upravyZaves(env) {
  try {
    const v = await env?.ZAVES?.get(KLIC_ZZ);
    return (typeof v === 'string' ? JSON.parse(v) : v) || {};
  } catch { return {}; }
}
export function variantyZaves(upravy = {}) {
  const vse = { ...ZAVES_VYZVY, ...upravy };
  for (const [d, t] of Object.entries(vse)) if (!t) delete vse[d];
  return vse;
}

// Varianta Za závěsem pro týden (po–ne), do kterého datum patří. Nezveřejněné měsíce se neukazují.
export function vyzvaTydne(datum, varianty = ZAVES_VYZVY, kalendar = KALENDAR.dny, zverejneno = ZVEREJNENO) {
  const n = dny(datum), poNedele = (new Date(n * 864e5).getUTCDay() + 6) % 7;
  const strop = datum.slice(0, 7) < zverejneno ? datum.slice(0, 7) : zverejneno;
  for (let i = 0; i < 7; i++) {
    const d = iso(n - poNedele + i);
    if (varianty[d] && d.slice(0, 7) <= strop) {
      return { datum: d, vyzva: kalendar[d]?.vecer || '', zaves: varianty[d], dnes: d === datum };
    }
  }
  return null;
}

// GET /za-zavesem/vyzva → { datum, vyzva, zaves, dnes } nebo null. Chráněno middlewarem (heslo členů).
export async function onRequestGet({ env }) {
  return Response.json(vyzvaTydne(datumPraha(), variantyZaves(await upravyZaves(env))));
}

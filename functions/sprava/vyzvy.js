import { gh, maGithub } from './fronta.js';
import VYCHOZI from '../../data/kalendar-vyzev.json';
import { ZVEREJNENO } from '../../data/zverejneno.js';
import { ZAVES_VYZVY } from '../_zaves-vyzvy.js';
import { KLIC_ZZ, upravyZaves } from '../za-zavesem/vyzva.js';
import { vyzvaDne, ranniVyzva } from '../../data/vyzva-dne.js';
import ZALOHA from '../../data/vyzvy.json';
import ZALOHA_RANO from '../../data/vyzvy-rano.json';

// Kalendář výzev ve správě. Chráněno middlewarem (SPRAVA_HESLO).
// Večerní a ranní výzvy žijí v repu (data/kalendar-vyzev.json): uložení = commit do main → web se přestaví, e-maily čtou repo.
// Varianty Za závěsem žijí jen v KV ZAVES (klíč vyzvy-zz), na GitHub nesmí.
//
// GET  /sprava/vyzvy?mesic=YYYY-MM → { mesic, mesice, tema, popis, dny: [{ datum, vecer, rano, zaves, streda }], zverejneno, zdroj }
// POST /sprava/vyzvy { datum, vecer, rano, zaves }  nebo  { mesic, tema, popis }

const SOUBOR = 'data/kalendar-vyzev.json';
const DATUM = /^\d{4}-\d{2}-\d{2}$/;
const MESIC = /^\d{4}-\d{2}$/;
const MAX = 300;
const odpoved = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });

function zBase64(b64) {
  const bin = atob(b64.replace(/\s/g, ''));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}
function doBase64(text) {
  let bin = '';
  for (const b of new TextEncoder().encode(text)) bin += String.fromCharCode(b);
  return btoa(bin);
}
export const naJson = (kal) => JSON.stringify(kal, null, 1) + '\n';
const cisty = (t) => String(t ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX);
const jeDatum = (d) => DATUM.test(d) && !Number.isNaN(Date.parse(`${d}T12:00:00Z`)) && new Date(`${d}T12:00:00Z`).toISOString().startsWith(d);

// Čistá úprava kalendáře (bez sítě). Vrací nový objekt; dny zůstávají seřazené podle data.
export function upravKalendar(kal, zmena) {
  const novy = { temata: { ...kal.temata }, dny: { ...kal.dny } };
  if (zmena.datum) {
    const vecer = cisty(zmena.vecer), rano = cisty(zmena.rano);
    if (!vecer || !rano) throw new Error('Večerní i ranní výzva musí mít text.');
    novy.dny[zmena.datum] = { vecer, rano };
    novy.dny = Object.fromEntries(Object.entries(novy.dny).sort(([a], [b]) => a.localeCompare(b)));
  } else if (zmena.mesic) {
    novy.temata[zmena.mesic] = { tema: cisty(zmena.tema), popis: cisty(zmena.popis) };
    novy.temata = Object.fromEntries(Object.entries(novy.temata).sort(([a], [b]) => a.localeCompare(b)));
  }
  return novy;
}

async function nactiZGithubu(env) {
  const s = await gh(env, `/contents/${SOUBOR}?ref=main`);
  return { kal: JSON.parse(zBase64(s.content)), sha: s.sha };
}

async function nacti(env) {
  if (!maGithub(env)) return { kal: VYCHOZI, sha: null, zdroj: 'build' };
  try { return { ...(await nactiZGithubu(env)), zdroj: 'github' }; } catch { return { kal: VYCHOZI, sha: null, zdroj: 'build' }; }
}

export async function onRequestGet({ request, env }) {
  const { kal, zdroj } = await nacti(env);
  const mesice = [...new Set(Object.keys(kal.dny).map((d) => d.slice(0, 7)))].sort();
  const dnes = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Prague' }).slice(0, 7);
  const chtene = new URL(request.url).searchParams.get('mesic');
  const mesic = MESIC.test(chtene || '') ? chtene : (mesice.includes(dnes) ? dnes : mesice[0]);
  const upravy = await upravyZaves(env);
  const dny = [];
  const [y, m] = mesic.split('-').map(Number);
  for (let d = 1; d <= new Date(Date.UTC(y, m, 0)).getUTCDate(); d++) {
    const datum = `${mesic}-${String(d).padStart(2, '0')}`;
    // Den mimo kalendář: ukážeme, co by šlo ven ze záložní rotace (uložením se z něj stane den kalendáře).
    const den = kal.dny[datum] || { vecer: vyzvaDne({}, ZALOHA, datum), rano: ranniVyzva({}, ZALOHA_RANO, datum), zaloha: true };
    const zaves = datum in upravy ? upravy[datum] : (ZAVES_VYZVY[datum] || '');
    dny.push({ datum, vecer: den.vecer, rano: den.rano, zaloha: Boolean(den.zaloha), zaves, streda: new Date(`${datum}T12:00:00Z`).getUTCDay() === 3 });
  }
  return odpoved({ mesic, mesice, ...(kal.temata[mesic] || { tema: '', popis: '' }), dny, zverejneno: ZVEREJNENO, zdroj, zavesKv: Boolean(env.ZAVES) });
}

export async function onRequestPost({ request, env }) {
  let telo;
  try { telo = await request.json(); } catch { return odpoved({ chyba: 'Špatná data.' }, 400); }
  const { datum, mesic } = telo || {};
  if (datum ? !jeDatum(datum) : !MESIC.test(mesic || '')) return odpoved({ chyba: 'Špatné datum.' }, 400);

  if (datum && (!cisty(telo.vecer) || !cisty(telo.rano))) return odpoved({ chyba: 'Večerní i ranní výzva musí mít text.' }, 400);

  // Za závěsem: jen KV, nikdy GitHub
  if (datum && 'zaves' in telo) {
    if (!env.ZAVES) return odpoved({ chyba: 'Chybí KV úložiště ZAVES.' }, 503);
    const upravy = await upravyZaves(env);
    const text = cisty(telo.zaves);
    if (text === (ZAVES_VYZVY[datum] || '')) delete upravy[datum]; else upravy[datum] = text;
    await env.ZAVES.put(KLIC_ZZ, JSON.stringify(upravy));
  }

  // Večerní/ranní výzva nebo téma měsíce: commit do main
  if (!maGithub(env)) return odpoved({ chyba: 'Chybí GITHUB_TOKEN nebo GITHUB_REPO, výzvy nejde uložit.' }, 503);
  for (let pokus = 0; pokus < 3; pokus++) {
    try {
      const { kal, sha } = await nactiZGithubu(env);
      const novy = upravKalendar(kal, telo);
      if (naJson(novy) === naJson(kal)) return odpoved({ ok: true, zmena: false });
      const popis = datum ? `výzva na ${datum}` : `téma ${mesic}`;
      await gh(env, `/contents/${SOUBOR}`, 'PUT', { message: `Správa: ${popis}`, content: doBase64(naJson(novy)), sha, branch: 'main' });
      return odpoved({ ok: true, zmena: true });
    } catch (e) {
      if (e.status === 409 || e.status === 422) continue; // mezitím jiný commit, zkus znovu s novým sha
      return odpoved({ chyba: e.message.startsWith('GitHub') ? `Uložení na GitHub selhalo (${e.status || 'síť'}).` : e.message }, e.status ? 502 : 400);
    }
  }
  return odpoved({ chyba: 'Soubor se mezitím změnil, zkus to znovu.' }, 409);
}

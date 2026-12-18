import { KLIC_KV, TYPY, vychoziTexty, sloucTexty, cistyText, vychoziText, doplnOsloveni, denKlic, zpravaAutorovi } from '../../src/lib/texty-emailu.js';
import { htmlAutorovi } from './fronta.js';
import { ulozeneTexty } from '../_texty-emailu.js';
import { ranniEmail, vecerniEmail } from '../../src/lib/email-ramec.js';
import { vyzvaDne, ranniVyzva, datumPraha } from '../../data/vyzva-dne.js';
import { sestavUvitani, nastaveniUvitani } from './uvitani.js';
import KALENDAR from '../../data/kalendar-vyzev.json';
import ZALOHA from '../../data/vyzvy.json';
import ZALOHA_RANO from '../../data/vyzvy-rano.json';

// Texty e-mailů ve správě (/sprava/#emaily). Chráněno middlewarem (SPRAVA_HESLO).
// Úpravy leží jen v KV PISU (nastaveni:texty-emailu), ukládá se jen to, co se liší od výchozího textu.
//
// GET  /sprava/texty-emailu → { texty, vychozi, upraveno: { rano: [dny], vecer: [dny], uvitani: [pole] } }
// POST { akce: 'ulozit', typ, klic, text }     → uloží (text shodný s výchozím nebo prázdný = vrátí výchozí)
// POST { akce: 'vychozi', typ, klic }          → vrátí výchozí text
// POST { akce: 'nahled', typ, klic, text, texty, jmeno } → { predmet, html } bez ukládání
//      (uvitani a autor berou všechna rozepsaná pole z texty, autor podle klíče ukáže schválení, vrácení nebo zamítnutí)

// Předmět zkrácený stejně jako ve skriptech (scripts/email-spolecne.mjs).
const zkrat = (s) => (s.length > 50 ? s.slice(0, 47) + '…' : s);
const odpoved = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });

function prehled(ulozene) {
  const texty = sloucTexty(ulozene);
  const vychozi = vychoziTexty();
  const upraveno = Object.fromEntries(Object.keys(TYPY).map((typ) =>
    [typ, TYPY[typ].klice.filter((k) => texty[typ][k] !== vychozi[typ][k])]));
  return { texty, vychozi, upraveno };
}

export async function onRequestGet({ env }) {
  return odpoved({ ...prehled(await ulozeneTexty(env)), kv: Boolean(env.PISU) });
}

// Nejbližší datum (od dneška) s daným dnem v týdnu, ať náhled ukáže skutečnou výzvu.
function nejblizsi(den) {
  const d = new Date(`${datumPraha()}T12:00:00Z`);
  for (let i = 0; i < 7; i++) {
    const iso = new Date(d.getTime() + i * 864e5).toISOString().slice(0, 10);
    if (denKlic(iso) === den) return iso;
  }
  return datumPraha();
}

async function nahled(env, request, d, ulozene) {
  const web = (env.SITE_URL || new URL(request.url).origin).replace(/\/$/, '');
  const jmeno = typeof d.jmeno === 'string' ? d.jmeno.slice(0, 60) : 'Eva';
  if (d.typ === 'uvitani' || d.typ === 'autor') {
    // Náhled z rozepsaných (i neuložených) polí, chybějící doplní uložené nebo výchozí.
    const texty = { ...sloucTexty(ulozene)[d.typ] };
    for (const k of TYPY[d.typ].klice) {
      const t = cistyText(d.typ, k, d.texty?.[k]);
      if (t) texty[k] = t;
    }
    if (d.typ === 'autor') {
      const akce = String(d.klic).split('_')[0];
      const z = zpravaAutorovi(texty, akce, { jmeno, nazev: 'Půlnoční tramvaj', odkaz: `${web}/texty/ukazka/`, poslat: `${web}/poslat/` });
      return { predmet: z.predmet, html: htmlAutorovi(web, z.telo, akce === 'vratit' ? 'Tady bude text autora, ať ho má po ruce.' : '') };
    }
    return sestavUvitani(env, web, { jmeno, frekvence: 'denne', token: 'ukazka-odkazu-na-odber', kod: 'ukazka' }, await nastaveniUvitani(env), texty);
  }
  const iso = nejblizsi(d.klic);
  const uvod = doplnOsloveni(cistyText(d.typ, d.klic, d.text) || sloucTexty(ulozene)[d.typ][d.klic], jmeno);
  const datum = new Date(`${iso}T12:00:00Z`).toLocaleDateString('cs-CZ', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' });
  const odberUrl = `${web}/odber/?t=ukazka`, muzaUrl = `${web}/pridej-se/?muza=ukazka`;
  if (d.typ === 'rano') {
    const vyzva = ranniVyzva(KALENDAR.dny, ZALOHA_RANO, iso);
    return { predmet: `Ranní espresso: ${zkrat(vyzva)}`, html: ranniEmail({ web, vyzva, datum, uvod, odberUrl, muzaUrl }) };
  }
  const vyzva = vyzvaDne(KALENDAR.dny, ZALOHA, iso);
  return { predmet: `Večerní šálek čaje: ${zkrat(vyzva)}`, html: vecerniEmail({ web, vyzva, datum, uvod, odberUrl, muzaUrl }) };
}

export async function onRequestPost({ request, env }) {
  const d = await request.json().catch(() => null);
  if (!d || !TYPY[d.typ]) return odpoved({ chyba: 'Neznámý e-mail.' }, 400);
  if (d.akce !== 'nahled' || d.typ !== 'uvitani') {
    if (!TYPY[d.typ].klice.includes(d.klic)) return odpoved({ chyba: 'Neznámé pole.' }, 400);
  }
  const ulozene = await ulozeneTexty(env);

  if (d.akce === 'nahled') {
    const { predmet, html } = await nahled(env, request, d, ulozene);
    return odpoved({ predmet, html });
  }

  if (!env.PISU) return odpoved({ chyba: 'Chybí KV úložiště PISU.' }, 503);
  if (d.akce !== 'ulozit' && d.akce !== 'vychozi') return odpoved({ chyba: 'Neznámá akce.' }, 400);
  const text = d.akce === 'ulozit' ? cistyText(d.typ, d.klic, d.text) : '';
  const nove = { ...ulozene, [d.typ]: { ...(ulozene[d.typ] || {}) } };
  if (!text || text === vychoziText(d.typ, d.klic)) delete nove[d.typ][d.klic];
  else nove[d.typ][d.klic] = text;
  if (!Object.keys(nove[d.typ]).length) delete nove[d.typ];
  await env.PISU.put(KLIC_KV, JSON.stringify(nove));
  return odpoved({ ok: true, ...prehled(nove) });
}


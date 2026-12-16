import { seznamClenu, nactiIndex } from '../_lib.js';

// Přehled členů pro správu: počty, noví, frekvence a kdo kolik přispěl (texty, slova, lajky).
// Chráněno middlewarem (SPRAVA_HESLO). Nic nového se neukládá: počítá se z dat, která už existují.
// Člen a autor se párují podle jména bez diakritiky a velikosti písmen (stejně jako profily autorů).
export const klicJmena = (jmeno) => String(jmeno || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'anonym';

const TYDEN = 7 * 24 * 60 * 60 * 1000;
const MAX_LAJKU = 400; // strop čtení z KV na jedno načtení přehledu

async function soucetLajku(kv, ids, rozpocet) {
  let n = 0;
  for (const id of ids) {
    if (rozpocet.zbyva-- <= 0) break;
    const z = await kv.get(`lajk:${id}`);
    if (z) n += JSON.parse(z).n || 0;
  }
  return n;
}

export async function onRequestGet({ request, env }) {
  if (!env.PISU) return Response.json({ chyba: 'Chybí KV úložiště PISU.' }, { status: 503 });
  const ted = Date.now();
  const clenove = (await seznamClenu(env)).map(({ token, ...c }) => c);

  // Autoři: veřejné texty ze statického souboru z buildu, Za závěsem z KV.
  const autori = new Map();
  const pridej = (klic, jmeno) => {
    if (!autori.has(klic)) autori.set(klic, { klic, jmeno, textu: 0, zaves: 0, slov: 0, lajku: 0, posledni: 0, idWeb: [], idZaves: [] });
    return autori.get(klic);
  };
  try {
    const r = env.ASSETS ? await env.ASSETS.fetch(new URL('/sprava/autori.json', request.url)) : null;
    for (const a of r?.ok ? await r.json() : []) {
      const x = pridej(a.klic, a.jmeno);
      x.textu += a.texty.length; x.slov += a.slov; x.posledni = Math.max(x.posledni, a.posledni); x.idWeb.push(...a.texty);
    }
  } catch (e) { console.warn('autori.json nejde načíst', e); }
  if (env.ZAVES) {
    for (const t of await nactiIndex(env)) {
      const x = pridej(klicJmena(t.autor), t.autor);
      x.zaves += 1; x.slov += t.slov || 0; x.posledni = Math.max(x.posledni, t.vydano || 0); x.idZaves.push(t.id);
    }
  }
  const rozpocet = { zbyva: MAX_LAJKU };
  for (const a of autori.values()) {
    a.lajku = (await soucetLajku(env.PISU, a.idWeb, rozpocet)) + (env.ZAVES ? await soucetLajku(env.ZAVES, a.idZaves, rozpocet) : 0);
  }

  const vystup = (a) => a && { textu: a.textu, zaves: a.zaves, slov: a.slov, lajku: a.lajku, posledni: a.posledni || null };
  const sparovani = new Set();
  const radky = clenove.map((c) => {
    const k = klicJmena(c.jmeno);
    if (autori.has(k)) sparovani.add(k);
    return { ...c, prispevky: vystup(autori.get(k)) || { textu: 0, zaves: 0, slov: 0, lajku: 0, posledni: null } };
  });
  const aktivni = clenove.filter((c) => c.stav === 'aktivni');
  // Odkud členové přišli a kdo koho přivedl (pozvánka „Přiveď múzu“).
  const podleKodu = new Map(clenove.filter((c) => c.kod).map((c) => [c.kod, c]));
  for (const r of radky) {
    r.privedl = clenove.filter((c) => c.priselOd && c.priselOd === r.kod).length;
    r.priselOdJmeno = r.priselOd ? podleKodu.get(r.priselOd)?.jmeno || null : null;
  }
  const zdroje = {};
  for (const c of clenove) zdroje[c.odkud || 'neuvedeno'] = (zdroje[c.odkud || 'neuvedeno'] || 0) + 1;
  return Response.json({
    souhrn: {
      aktivni: aktivni.length,
      ceka: clenove.filter((c) => c.stav === 'ceka').length,
      pozastaveno: clenove.filter((c) => c.stav === 'pozastaveno').length,
      noviTyden: clenove.filter((c) => ted - c.registrovano < TYDEN).length,
      denne: aktivni.filter((c) => c.frekvence === 'denne').length,
      rano: aktivni.filter((c) => c.frekvence === 'rano').length,
      obe: aktivni.filter((c) => c.frekvence === 'obe').length,
      tydne: aktivni.filter((c) => c.frekvence === 'tydne').length,
      pisiciTyden: radky.filter((c) => c.prispevky.posledni && ted - c.prispevky.posledni < TYDEN).length,
    },
    clenove: radky,
    zdroje,
    // Píšou, ale nejsou v klubu: tipy koho pozvat.
    autoriMimo: [...autori.values()].filter((a) => !sparovani.has(a.klic)).map((a) => ({ jmeno: a.jmeno, ...vystup(a) }))
      .sort((a, b) => b.textu + b.zaves - (a.textu + a.zaves)),
    lajkyNeuplne: rozpocet.zbyva < 0,
  }, { headers: { 'Cache-Control': 'no-store' } });
}

import { gh, maGithub, rozdelMd, doBase64, nastavNazev, nazevZHlavicky, cistyNazev } from './fronta.js';
import { nactiIndex, ulozIndex, bezTela, klicSerie } from '../_lib.js';
import { vyzvaZVolby, nastavVyzvu } from '../_vyzva.js';
import { datumPraha } from '../../data/vyzva-dne.js';

// Záložka „Publikované“ ve správě: všechny vydané texty (veřejné z repa i Za závěsem z KV),
// s možností Skrýt (vratné), Obnovit a Smazat. Chráněno middlewarem (SPRAVA_HESLO).
//
// GET  /sprava/publikovane              → { texty: [...], chyby }
// GET  /sprava/publikovane?zdroj=&id=    → { nazev, text, verze, vyzva, vyzvaDatum, vyzvaTyp } (pro úpravu)
// POST /sprava/publikovane  { akce: skryt | obnovit | smazat, zdroj: web | zaves, id }
// POST /sprava/publikovane  { akce: upravit, zdroj, id, nazev, text, verze, vyzva? } → přepíše název, text a výzvu
//      vyzva: chybí = beze změny, '' = bez výzvy, 'YYYY-MM-DD|rano|vecer' = odpověď na výzvu toho dne
//      (jakýkoli den do dneška; text výzvy dopočítá server z kalendáře, prohlížeči nevěříme).
//      (web: commit do hlavní větve, přestavba pár minut; Za závěsem: hned). verze hlídá, ať se nepřepíše cizí změna.
//
// Veřejné texty: soubor v src/content/texty = na webu, v src/content/skryte = skrytý. Skrýt/obnovit = přesun
// souboru jedním commitem do hlavní větve, Smazat = smazání souboru. Cloudflare Pages pak web přestaví (pár minut).
// Profily autorů a žebříček se počítají z textů při buildu, takže se upraví samy.
// Za závěsem: text:<id> = vydaný (a v indexu), skryto:<id> = skrytý (mimo index). Změna platí hned.
// Smazání maže i lajky (lajk:<id>), skrytí je nechává, aby se po obnovení vrátily.

const ID = /^[a-z0-9-]{1,100}$/;
const SLOZKY = { verejny: 'src/content/texty', skryty: 'src/content/skryte' };
const AKCE = ['skryt', 'obnovit', 'smazat', 'upravit'];
const MAX_TEXT = 300000;
const MAX_LAJKU = 300; // strop čtení KV na jedno načtení seznamu

const odpoved = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
const chybaAkce = (zprava, status) => Object.assign(new Error(zprava), { status });

// Živý stav z GitHubu: které soubory leží ve které složce (2 volání, bez ohledu na počet textů).
async function soubory(env) {
  const mapa = new Map(); // id → { stav, sha, cesta }
  for (const [stav, slozka] of Object.entries(SLOZKY)) {
    let seznam = [];
    try { seznam = await gh(env, `/contents/${slozka}`); } catch (e) { if (e.status !== 404) throw e; }
    for (const s of seznam) {
      if (s.type !== 'file' || !s.name.endsWith('.md')) continue;
      mapa.set(s.name.slice(0, -3), { stav, sha: s.sha, cesta: s.path });
    }
  }
  return mapa;
}

// Jeden commit do hlavní větve se změnami stromu (přesun = nová cesta se stejným obsahem + smazání staré).
// Když mezitím do větve přibyl jiný commit (třeba schválený text), zkusí to ještě jednou nad novým stavem.
export async function commitni(env, zmeny, zprava) {
  const vetev = (await gh(env, '')).default_branch || 'main';
  for (let pokus = 0; ; pokus++) {
    const ref = await gh(env, `/git/ref/heads/${vetev}`);
    const rodic = await gh(env, `/git/commits/${ref.object.sha}`);
    const strom = await gh(env, '/git/trees', 'POST', { base_tree: rodic.tree.sha, tree: zmeny });
    const commit = await gh(env, '/git/commits', 'POST', { message: zprava, tree: strom.sha, parents: [ref.object.sha] });
    try {
      await gh(env, `/git/refs/heads/${vetev}`, 'PATCH', { sha: commit.sha });
      return commit.sha;
    } catch (e) {
      if (e.status !== 422 || pokus >= 2) throw e;
    }
  }
}

async function lajky(kv, id, rozpocet) {
  if (!kv || rozpocet.zbyva-- <= 0) return null;
  const z = await kv.get(`lajk:${id}`);
  return z ? JSON.parse(z).n || 0 : 0;
}

// Kolik dílů má která série (zvlášť web a Za závěsem), aby správa varovala před dírou v sérii.
function doplnSerie(texty) {
  const pocty = new Map();
  const k = (t) => `${t.zdroj}:${klicSerie(t.serie)}`;
  for (const t of texty) if (t.serie && t.stav === 'verejny') pocty.set(k(t), (pocty.get(k(t)) || 0) + 1);
  for (const t of texty) if (t.serie) t.dilu = pocty.get(k(t)) || 0;
}

// ---------- Úprava názvu a textu ----------
const zBase64 = (b64) => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, '')), (c) => c.charCodeAt(0)));

async function souborWeb(env, id) {
  const s = (await soubory(env)).get(id);
  if (!s) throw chybaAkce('Text už v repozitáři není.', 404);
  const obsah = await gh(env, `/contents/${s.cesta}`);
  return { ...s, sha: obsah.sha, ...rozdelMd(zBase64(obsah.content)) };
}

async function zaznamZaves(env, id) {
  for (const prefix of ['text:', 'skryto:']) {
    const raw = await env.ZAVES.get(`${prefix}${id}`);
    if (raw) return { klic: `${prefix}${id}`, verejny: prefix === 'text:', raw, t: JSON.parse(raw) };
  }
  throw chybaAkce('Text nenalezen.', 404);
}

// Krátký otisk záznamu v KV (KV nemá verze jako GitHub sha).
async function otisk(text) {
  const h = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(text));
  return [...new Uint8Array(h)].slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Výzva z hlavičky .md (hodnoty jsou JSON řetězce nebo holé slovo, viz radkyVyzvy).
export function vyzvaZHlavicky(hlavicka) {
  const pole = (klic) => {
    const r = hlavicka.split('\n').find((x) => x.startsWith(`${klic}:`));
    if (!r) return '';
    const v = r.slice(klic.length + 1).trim();
    try { return v.startsWith('"') ? String(JSON.parse(v)) : v.replace(/^'(.*)'$/, '$1'); } catch { return v; }
  };
  const v = { vyzva: pole('vyzva'), vyzvaDatum: pole('vyzvaDatum'), vyzvaTyp: pole('vyzvaTyp') };
  return v.vyzva ? v : { vyzva: '', vyzvaDatum: '', vyzvaTyp: '' };
}

async function nactiProUpravu(env, zdroj, id) {
  if (zdroj === 'web') {
    if (!maGithub(env)) throw chybaAkce('Chybí GITHUB_TOKEN nebo GITHUB_REPO.', 503);
    const s = await souborWeb(env, id);
    return { nazev: nazevZHlavicky(s.hlavicka) || id, text: s.telo, verze: s.sha, ...vyzvaZHlavicky(s.hlavicka) };
  }
  if (!env.ZAVES) throw chybaAkce('Chybí KV úložiště ZAVES.', 503);
  const z = await zaznamZaves(env, id);
  return {
    nazev: z.t.nazev || '', text: z.t.text || '', verze: await otisk(z.raw),
    vyzva: z.t.vyzva || '', vyzvaDatum: z.t.vyzvaDatum || '', vyzvaTyp: z.t.vyzvaTyp || '',
  };
}

// Volba výzvy ze správy → undefined (beze změny), null (odebrat), nebo { vyzva, vyzvaDatum, vyzvaTyp }.
export function vyzvaZeSpravy(hodnota, dnes = datumPraha()) {
  if (hodnota === undefined || hodnota === null) return undefined;
  if (hodnota === '') return null;
  const v = typeof hodnota === 'string' ? vyzvaZVolby(hodnota, { jenNedavne: false }) : null;
  if (!v || v.vyzvaDatum > dnes) throw chybaAkce('Neznámá výzva.', 400);
  return v;
}
const stejnaVyzva = (a, b) => (a?.vyzva || '') === (b?.vyzva || '') && (a?.vyzvaDatum || '') === (b?.vyzvaDatum || '') && (a?.vyzvaTyp || '') === (b?.vyzvaTyp || '');

async function upravit(env, zdroj, id, { nazev, text, verze, vyzva }) {
  const novaVyzva = vyzvaZeSpravy(vyzva);
  const novyNazev = cistyNazev(nazev);
  const novyText = typeof text === 'string' ? text.replace(/\r\n?/g, '\n').trim().slice(0, MAX_TEXT) : '';
  if (!novyNazev || !novyText) throw chybaAkce('Název ani text nesmí být prázdný.', 400);
  const zmenaJinde = () => chybaAkce('Text se mezitím změnil. Zavři úpravu, otevři ji znovu a oprav to ještě jednou.', 409);

  if (zdroj === 'web') {
    if (!maGithub(env)) throw chybaAkce('Chybí GITHUB_TOKEN nebo GITHUB_REPO.', 503);
    const s = await souborWeb(env, id);
    if (verze && verze !== s.sha) throw zmenaJinde();
    let hlavicka = nastavNazev(s.hlavicka, novyNazev);
    if (novaVyzva !== undefined && !stejnaVyzva(vyzvaZHlavicky(s.hlavicka), novaVyzva)) hlavicka = nastavVyzvu(hlavicka, novaVyzva);
    if (hlavicka === s.hlavicka && novyText === s.telo) return;
    try {
      await gh(env, `/contents/${s.cesta}`, 'PUT', {
        message: `Úprava ze správy: ${novyNazev}`,
        content: doBase64(`---\n${hlavicka}\n---\n\n${novyText}\n`),
        sha: s.sha,
      });
    } catch (e) { throw e.status === 409 ? zmenaJinde() : e; }
    return;
  }

  if (!env.ZAVES) throw chybaAkce('Chybí KV úložiště ZAVES.', 503);
  const z = await zaznamZaves(env, id);
  if (verze && verze !== (await otisk(z.raw))) throw zmenaJinde();
  const zmenaVyzvy = novaVyzva !== undefined && !stejnaVyzva(z.t, novaVyzva);
  if (z.t.nazev === novyNazev && z.t.text === novyText && !zmenaVyzvy) return;
  const t = { ...z.t, nazev: novyNazev, text: novyText, slov: (novyText.match(/\S+/g) || []).length };
  if (zmenaVyzvy) {
    delete t.vyzva; delete t.vyzvaDatum; delete t.vyzvaTyp;
    Object.assign(t, novaVyzva || {}, { vyzvaDne: Boolean(novaVyzva) });
  }
  await env.ZAVES.put(z.klic, JSON.stringify(t));
  // Seznam Za závěsem (index) nese název a výzvu (filtr), text ne: přepsat jen když se něco z toho změnilo.
  if (z.verejny && (z.t.nazev !== t.nazev || z.t.slov !== t.slov || zmenaVyzvy)) {
    await ulozIndex(env, (await nactiIndex(env)).map((x) => (x.id === id ? bezTela(t) : x)));
  }
}

// ---------- GET ----------
export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  if (url.searchParams.has('zdroj')) {
    const zdroj = url.searchParams.get('zdroj'), id = url.searchParams.get('id') || '';
    if (!ID.test(id) || !['web', 'zaves'].includes(zdroj)) return odpoved({ chyba: 'Špatný požadavek.' }, 400);
    try { return odpoved(await nactiProUpravu(env, zdroj, id)); }
    catch (e) { return odpoved({ chyba: e.message }, e.status && e.status < 500 ? e.status : 502); }
  }
  const texty = [];
  const chyby = [];
  const rozpocet = { zbyva: MAX_LAJKU };

  if (maGithub(env)) {
    try {
      const zive = await soubory(env);
      let meta = [];
      try {
        const r = env.ASSETS ? await env.ASSETS.fetch(new URL('/sprava/texty.json', request.url)) : null;
        meta = r?.ok ? await r.json() : [];
      } catch (e) { console.warn('texty.json nejde načíst', e); }
      const podleId = new Map(meta.map((m) => [m.id, m]));
      for (const [id, s] of zive) {
        const m = podleId.get(id) || {};
        texty.push({
          zdroj: 'web', id, stav: s.stav,
          nazev: m.nazev || id, autor: m.autor || '', zanr: m.zanr || '', forma: m.forma || '',
          datum: m.datum || null, serie: m.serie || '', dil: m.dil ?? null, slov: m.slov ?? null,
          vyzva: m.vyzva || '', vyzvaDatum: m.vyzvaDatum || '', vyzvaTyp: m.vyzvaTyp || '',
          // Web se po změně přestavuje pár minut: do té doby ukazuje ještě starý stav.
          prestavuje: meta.length > 0 && m.stav !== s.stav,
          lajku: await lajky(env.PISU, id, rozpocet),
        });
      }
    } catch (e) { chyby.push(`GitHub nejde načíst (${e.status || e.message}). Zkontroluj GITHUB_TOKEN.`); }
  } else chyby.push('Chybí GITHUB_TOKEN nebo GITHUB_REPO, veřejné texty se nenačtou.');

  if (env.ZAVES) {
    const radek = (t, stav) => ({
      zdroj: 'zaves', id: t.id, stav, nazev: t.nazev, autor: t.autor, zanr: 'za-zavesem', forma: t.forma || '',
      datum: t.vydano || null, serie: t.serie || '', dil: t.dil ?? null, slov: t.slov ?? null, prestavuje: false,
      vyzva: t.vyzva || '', vyzvaDatum: t.vyzvaDatum || '', vyzvaTyp: t.vyzvaTyp || '',
    });
    for (const t of await nactiIndex(env)) texty.push({ ...radek(t, 'verejny'), lajku: await lajky(env.ZAVES, t.id, rozpocet) });
    const skryte = await env.ZAVES.list({ prefix: 'skryto:' });
    for (const k of skryte.keys) {
      const raw = await env.ZAVES.get(k.name);
      if (raw) { const t = JSON.parse(raw); texty.push({ ...radek(t, 'skryty'), lajku: await lajky(env.ZAVES, t.id, rozpocet) }); }
    }
  } else chyby.push('Chybí KV úložiště ZAVES, texty Za závěsem se nenačtou.');

  doplnSerie(texty);
  texty.sort((a, b) => (b.datum || 0) - (a.datum || 0));
  return odpoved({ texty, chyby, lajkyNeuplne: rozpocet.zbyva < 0 });
}

// ---------- Akce ----------
async function akceWeb(env, akce, id) {
  if (!maGithub(env)) throw chybaAkce('Chybí GITHUB_TOKEN nebo GITHUB_REPO.', 503);
  const s = (await soubory(env)).get(id);
  if (!s) throw chybaAkce('Text už v repozitáři není.', 404);
  if (akce === 'skryt' && s.stav !== 'verejny') throw chybaAkce('Text už je skrytý.', 409);
  if (akce === 'obnovit' && s.stav !== 'skryty') throw chybaAkce('Text už je na webu.', 409);

  if (akce === 'smazat') {
    await commitni(env, [{ path: s.cesta, mode: '100644', type: 'blob', sha: null }], `Smazáno ze správy: ${id}`);
    await env.PISU?.delete(`lajk:${id}`);
  } else {
    const cil = `${SLOZKY[akce === 'skryt' ? 'skryty' : 'verejny']}/${id}.md`;
    await commitni(env, [
      { path: cil, mode: '100644', type: 'blob', sha: s.sha },
      { path: s.cesta, mode: '100644', type: 'blob', sha: null },
    ], `${akce === 'skryt' ? 'Skryto' : 'Obnoveno'} ze správy: ${id}`);
  }
}

async function akceZaves(env, akce, id) {
  if (!env.ZAVES) throw chybaAkce('Chybí KV úložiště ZAVES.', 503);
  const vydany = await env.ZAVES.get(`text:${id}`);
  const skryty = await env.ZAVES.get(`skryto:${id}`);
  if (!vydany && !skryty) throw chybaAkce('Text nenalezen.', 404);
  const bezTohoto = async () => ulozIndex(env, (await nactiIndex(env)).filter((x) => x.id !== id));

  if (akce === 'skryt') {
    if (!vydany) throw chybaAkce('Text už je skrytý.', 409);
    await env.ZAVES.put(`skryto:${id}`, vydany);
    await env.ZAVES.delete(`text:${id}`);
    await bezTohoto();
  }
  if (akce === 'obnovit') {
    if (!skryty) throw chybaAkce('Text už je na webu.', 409);
    const t = JSON.parse(skryty);
    await env.ZAVES.put(`text:${id}`, skryty);
    const index = (await nactiIndex(env)).filter((x) => x.id !== id);
    index.push(bezTela(t));
    await ulozIndex(env, index);
    await env.ZAVES.delete(`skryto:${id}`);
  }
  if (akce === 'smazat') {
    await env.ZAVES.delete(`text:${id}`);
    await env.ZAVES.delete(`skryto:${id}`);
    await env.ZAVES.delete(`lajk:${id}`);
    await bezTohoto();
  }
}

export async function onRequestPost({ request, env }) {
  // Jen JSON z vlastní stránky (formulář z cizího webu ho poslat neumí; cookie je navíc SameSite=Strict).
  if (!(request.headers.get('Content-Type') || '').includes('application/json')) return odpoved({ chyba: 'Špatný požadavek.' }, 415);
  const vstup = await request.json().catch(() => ({}));
  const { akce, zdroj, id } = vstup;
  if (!AKCE.includes(akce)) return odpoved({ chyba: 'Neznámá akce.' }, 400);
  if (typeof id !== 'string' || !ID.test(id)) return odpoved({ chyba: 'Špatné id.' }, 400);
  if (!['web', 'zaves'].includes(zdroj)) return odpoved({ chyba: 'Neznámý zdroj.' }, 400);
  try {
    if (akce === 'upravit') await upravit(env, zdroj, id, vstup);
    else await (zdroj === 'web' ? akceWeb : akceZaves)(env, akce, id);
    return odpoved({ ok: true, hned: zdroj === 'zaves' });
  } catch (e) {
    console.error('Publikované: akce selhala', e);
    const status = e.status && e.status < 500 && e.status !== 401 && e.status !== 403 && e.status !== 422 ? e.status : 502;
    return odpoved({ chyba: e.status === 403 ? 'GitHub nedovolil zápis (GITHUB_TOKEN potřebuje Contents: write).' : e.message }, status);
  }
}

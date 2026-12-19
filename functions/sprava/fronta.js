import { schvalitZaves } from './data.js';
import { ramec, odstavce, kapitalky, BARVY } from '../../src/lib/email-ramec.js';
import { presmeruj } from '../_lib.js';
import { vyzvaZVolby, nastavVyzvu } from '../_vyzva.js';
import { posliEmail, emailZapnuty, odeslanoDnes, LIMIT_EMAILU } from '../_email.js';

// Jedna fronta pro kurátorku: běžné texty (pull requesty na GitHubu) i Za závěsem (Cloudflare KV).
// Chráněno middlewarem (SPRAVA_HESLO). Kateřina nemusí na GitHub vůbec chodit.
//
// GET  /sprava/fronta                 → { polozky, vracene, email, chyby }
// GET  /sprava/fronta?zdroj=&id=      → { text } (tělo textu pro náhled)
// POST /sprava/fronta  { akce: schvalit | vratit | zamitnout, zdroj: web | zaves, id, pr?, text?, nazev?, vyzva?, zprava?: { predmet, telo }, klic? }
//                      (text, nazev a vyzva = úprava před vydáním, platí jen u schválení; vyzva = 'YYYY-MM-DD|rano|vecer' nebo '' = bez výzvy)
//                      (nebo totéž obyčejným formulářem → 303 zpět do /sprava/)

const ID = /^[a-z0-9-]{1,100}$/;
const SLOZKA = 'src/content/texty';
const VRACENO_TTL = 60 * 60 * 24 * 30; // vrácené texty Za závěsem drží 30 dní, pak zmizí samy

const odpoved = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });

// ---------- GitHub ----------
export async function gh(env, cesta, metoda = 'GET', telo) {
  const r = await fetch(`https://api.github.com/repos/${env.GITHUB_REPO}${cesta}`, {
    method: metoda,
    headers: {
      Authorization: `Bearer ${env.GITHUB_TOKEN}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'krajka-a-chilli-web',
      'Content-Type': 'application/json',
    },
    body: telo ? JSON.stringify(telo) : undefined,
    signal: AbortSignal.timeout(20000), // zaseknutý GitHub nesmí držet správu donekonečna
  });
  if (!r.ok) {
    const chyba = new Error(`GitHub ${metoda} ${cesta}: ${r.status}`);
    chyba.status = r.status;
    throw chyba;
  }
  return r.status === 204 ? null : r.json();
}

export const maGithub = (env) => Boolean(env.GITHUB_TOKEN && env.GITHUB_REPO);

// Údaje z popisu PR: nové PR nesou strojová data v komentáři, starší se čtou z řádků „**Autor:** …“.
export function metaZPopisu(popis = '') {
  const m = popis.match(/<!-- meta: (\{.*\}) -->/);
  if (m) { try { return JSON.parse(m[1]); } catch { /* starší formát níž */ } }
  const radek = (nazev) => (popis.match(new RegExp(`\\*\\*${nazev}:\\*\\* ([^\\n·]*)`)) || [])[1]?.trim() || '';
  const kontakt = radek('Kontakt');
  return {
    autor: radek('Autor'),
    email: kontakt.includes('@') ? kontakt : '',
    zanr: radek('Žánr'),
    forma: radek('Forma'),
    slov: Number(radek('Slov')) || null,
  };
}

function zBase64(b64) {
  const bin = atob(b64.replace(/\s/g, ''));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}
export function doBase64(text) {
  let bin = '';
  for (const b of new TextEncoder().encode(text)) bin += String.fromCharCode(b);
  return btoa(bin);
}
// Název z formuláře správy: jeden řádek, max. 120 znaků (stejně jako formulář Poslat text).
export const cistyNazev = (n) => (typeof n === 'string' ? n.replace(/\s+/g, ' ').trim().slice(0, 120) : '');

// Přepíše řádek nazev: v hlavičce .md (frontmatter). JSON řetězec je platný YAML.
export function nastavNazev(hlavicka, nazev) {
  const radek = `nazev: ${JSON.stringify(nazev)}`;
  return /^nazev:.*$/m.test(hlavicka) ? hlavicka.replace(/^nazev:.*$/m, () => radek) : `${radek}\n${hlavicka}`;
}

// Název z hlavičky .md (nazev: "…" nebo bez uvozovek).
export function nazevZHlavicky(hlavicka) {
  const m = hlavicka.match(/^nazev:\s*(.*)$/m);
  if (!m) return '';
  const v = m[1].trim();
  if (v.startsWith('"')) { try { return JSON.parse(v); } catch { /* níž */ } }
  return v.replace(/^'(.*)'$/, '$1').replace(/''/g, "'");
}

export function rozdelMd(md) {
  const m = md.match(/^---\n([\s\S]*?)\n---\n?/);
  return m ? { hlavicka: m[1], telo: md.slice(m[0].length).trim() } : { hlavicka: '', telo: md.trim() };
}

async function souborTextu(env, id, ref = `text/${id}`) {
  const s = await gh(env, `/contents/${SLOZKA}/${id}.md?ref=${encodeURIComponent(ref)}`);
  return { sha: s.sha, ...rozdelMd(zBase64(s.content)) };
}

// Ověří, že PR je opravdu text z formuláře: z větve text/<id> v tomtéž repu, mění jen jeden soubor textu.
function overPr(env, p, soubory, id) {
  if (p.head?.ref !== `text/${id}` || p.head?.repo?.full_name?.toLowerCase() !== env.GITHUB_REPO.toLowerCase()) {
    throw Object.assign(new Error('Tohle není text z formuláře.'), { status: 400 });
  }
  if (soubory.length !== 1 || soubory[0].filename !== `${SLOZKA}/${id}.md`) {
    throw Object.assign(new Error('Pull request mění i jiné soubory, schval ho ručně na GitHubu.'), { status: 400 });
  }
}

async function smazVetev(env, id) {
  try { await gh(env, `/git/refs/heads/text/${id}`, 'DELETE'); } catch (e) { console.warn('Větev nešla smazat', e.message); }
}

// Zavře upozornění (issue) k textu Za závěsem, pokud nějaké je. Nepovinné.
async function zavriUpozorneni(env, id) {
  if (!maGithub(env)) return;
  try {
    const issues = await gh(env, '/issues?state=open&per_page=50');
    for (const i of issues) {
      if (!i.pull_request && (i.body || '').includes(`zaves:${id}`)) {
        await gh(env, `/issues/${i.number}`, 'PATCH', { state: 'closed' });
      }
    }
  } catch (e) { console.warn('Upozornění nešlo zavřít', e.message); }
}

// ---------- E-mail autorovi (Resend, společné odesílání a limit ve functions/_email.js) ----------
export { emailZapnuty };

// Stejný noční rám jako večerní e-mail (src/lib/email-ramec.js); prostý text jde vždy s ním.
export function htmlAutorovi(web, telo, priloha = '') {
  const text = priloha
    ? `<div style="margin:28px 0 14px">${kapitalky('Tvůj text', BARVY.karminText)}</div>${odstavce(priloha.slice(0, 100000))}`
    : '';
  return ramec({ web, obsah: `<div style="height:14px"></div>${odstavce(String(telo).slice(0, 10000))}${text}`, paticka: 'Na tenhle e-mail můžeš odpovědět.' });
}

export async function posliAutorovi(env, komu, zprava, priloha = '', info = {}) {
  if (!zprava || !String(zprava.telo || '').trim()) return 'bez-zpravy';
  const telo = String(zprava.telo).slice(0, 10000) + (priloha ? `\n\n— — —\nTvůj text:\n\n${priloha.slice(0, 100000)}` : '');
  return posliEmail(env, {
    komu,
    predmet: zprava.predmet,
    text: telo,
    html: env.SITE_URL ? htmlAutorovi(env.SITE_URL.replace(/\/$/, ''), zprava.telo, priloha) : '',
  }, info);
}

// ---------- GET ----------
export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const zdroj = url.searchParams.get('zdroj');
  const id = url.searchParams.get('id') || '';

  if (zdroj) {
    if (!ID.test(id)) return odpoved({ chyba: 'Špatné id.' }, 400);
    if (zdroj === 'zaves') {
      const t = (await env.ZAVES?.get(`cekajici:${id}`)) || (await env.ZAVES?.get(`vraceno:${id}`));
      return t ? odpoved({ text: JSON.parse(t).text }) : odpoved({ chyba: 'Text nenalezen.' }, 404);
    }
    if (zdroj === 'web' && maGithub(env)) {
      try { return odpoved({ text: (await souborTextu(env, id)).telo }); }
      catch (e) { return odpoved({ chyba: `GitHub: ${e.status || e.message}` }, 502); }
    }
    return odpoved({ chyba: 'Neznámý zdroj.' }, 400);
  }

  const polozky = [];
  const vracene = [];
  const chyby = [];

  if (maGithub(env)) {
    try {
      const prs = await gh(env, '/pulls?state=open&per_page=100');
      for (const p of prs) {
        if (!p.head?.ref?.startsWith('text/')) continue;
        if (p.head?.repo?.full_name?.toLowerCase() !== env.GITHUB_REPO.toLowerCase()) continue;
        const meta = metaZPopisu(p.body || '');
        polozky.push({
          zdroj: 'web', id: p.head.ref.slice(5), pr: p.number,
          nazev: meta.nazev || p.title.replace(/^Nový text:\s*/, ''),
          autor: meta.autor, email: meta.email || '', zanr: meta.zanr, forma: meta.forma, slov: meta.slov,
          serie: meta.serie || '', dil: meta.dil || null, upozorneni: meta.upozorneni || '', perex: meta.perex || '',
          vyzva: meta.vyzva || '', vyzvaDatum: meta.vyzvaDatum || '', vyzvaTyp: meta.vyzvaTyp || '',
          prijato: Date.parse(p.created_at),
        });
      }
    } catch (e) { chyby.push(`GitHub nejde načíst (${e.status || e.message}). Zkontroluj GITHUB_TOKEN.`); }
  } else chyby.push('Chybí GITHUB_TOKEN nebo GITHUB_REPO, běžné texty se nenačtou.');

  if (env.ZAVES) {
    for (const [prefix, cil] of [['cekajici:', polozky], ['vraceno:', vracene]]) {
      const klice = await env.ZAVES.list({ prefix });
      for (const k of klice.keys) {
        const raw = await env.ZAVES.get(k.name);
        if (!raw) continue;
        const { text, ...t } = JSON.parse(raw);
        cil.push({ ...t, zdroj: 'zaves', zanr: 'za-zavesem', email: t.email || '' });
      }
    }
  } else chyby.push('Chybí KV úložiště ZAVES, texty Za závěsem se nenačtou.');

  polozky.sort((a, b) => a.prijato - b.prijato);
  return odpoved({
    polozky, vracene, chyby,
    email: { zapnuto: emailZapnuty(env), dnes: await odeslanoDnes(env), limit: LIMIT_EMAILU },
  });
}

// ---------- POST ----------
// Rychlost a bezpečnost proti dvojímu kliknutí:
// - GitHub dotazy jdou souběžně, mazání větve a zavírání upozornění běží až po odpovědi (waitUntil),
// - každé potvrzení ve správě nese vlastní klíč (klic). Když prohlížeč spojení ztratí a pošle to znovu,
//   server akci ani e-mail nezopakuje, jen vrátí, jak to dopadlo,
// - e-mail k jednomu textu a akci odejde nejvýš jednou (fronta-email:<zdroj>:<id>:<akce>).
const KLIC = /^[a-z0-9-]{8,64}$/i;
const PAMET_TTL = 60 * 60 * 48;
const pamet = (env) => env.PISU || env.ZAVES;

export async function onRequestPost(context) {
  const { request, env } = context;
  const typ = request.headers.get('Content-Type') || '';
  if (typ.includes('application/json')) {
    const vstup = await request.json().catch(() => ({}));
    const { status, data } = await proved(context, vstup);
    return odpoved(data, status);
  }
  // Záložní cesta: obyčejný formulář, když prohlížeč fetch nepustí (vestavěné prohlížeče aplikací).
  // Jen z vlastní stránky: prohlížeč u formuláře vždy posílá Origin, cizí web ho podvrhnout neumí.
  const origin = request.headers.get('Origin');
  if (!origin || !typ.includes('form')) return odpoved({ chyba: 'Špatný požadavek.' }, 415);
  if (origin !== new URL(request.url).origin) return odpoved({ chyba: 'Cizí původ.' }, 403);
  const f = await request.formData().catch(() => null);
  const pole = (n) => String(f?.get(n) || '');
  const vstup = {
    akce: pole('akce'), zdroj: pole('zdroj'), id: pole('id'), pr: Number(pole('pr')) || undefined, klic: pole('klic'),
    text: f?.has('text') ? pole('text') : undefined,
    nazev: f?.has('upravenyNazev') ? pole('upravenyNazev') : undefined,
    vyzva: f?.has('upravenaVyzva') ? pole('upravenaVyzva') : undefined,
    zprava: pole('poslat') === '1' ? { predmet: pole('predmet'), telo: pole('telo') } : null,
  };
  const { status, data } = await proved(context, vstup);
  const q = new URLSearchParams(data.ok
    ? { fronta: vstup.akce, nazev: pole('nazev'), email: data.email || '', ...(data.emailDuvod ? { duvod: data.emailDuvod } : {}) }
    : { fronta: 'chyba', nazev: pole('nazev'), proc: data.chyba || String(status) });
  return presmeruj(`/sprava/?${q}`);
}

async function proved(context, { akce, zdroj, id, pr, text, nazev, vyzva, zprava, klic } = {}) {
  const { env } = context;
  const naPozadi = (slib) => (context.waitUntil ? context.waitUntil(slib) : slib);
  if (!['schvalit', 'vratit', 'zamitnout'].includes(akce)) return { status: 400, data: { chyba: 'Neznámá akce.' } };
  if (typeof id !== 'string' || !ID.test(id)) return { status: 400, data: { chyba: 'Špatné id.' } };
  if (!['web', 'zaves'].includes(zdroj)) return { status: 400, data: { chyba: 'Neznámý zdroj.' } };
  // Výzva: undefined = beze změny, null = odebrat, jinak { vyzva, vyzvaDatum, vyzvaTyp } (text dopočítá server).
  let novaVyzva;
  if (typeof vyzva === 'string' && akce === 'schvalit') {
    novaVyzva = vyzva === '' ? null : vyzvaZVolby(vyzva, { jenNedavne: false });
    if (vyzva !== '' && !novaVyzva) return { status: 400, data: { chyba: 'Neznámá výzva.' } };
  }

  const kv = pamet(env);
  const klicAkce = kv && typeof klic === 'string' && KLIC.test(klic) ? `fronta-akce:${klic}` : null;
  const zaznam = klicAkce ? JSON.parse((await kv.get(klicAkce)) || 'null') : null;
  if (zaznam?.vysledek) return { status: 200, data: zaznam.vysledek };

  let prijemce = zaznam?.prijemce || '';
  let priloha = zaznam?.priloha || '';
  if (!zaznam?.akceHotova) {
    const novyNazev = cistyNazev(nazev);
    const r = zdroj === 'zaves' ? await akceZaves(env, akce, id, text, naPozadi, novyNazev, novaVyzva) : await akceWeb(env, akce, id, pr, text, naPozadi, novyNazev, novaVyzva);
    if (r.chyba) return { status: r.status, data: { chyba: r.chyba } };
    ({ prijemce, priloha } = r);
    if (klicAkce) await kv.put(klicAkce, JSON.stringify({ akceHotova: true, prijemce, priloha }), { expirationTtl: PAMET_TTL });
  }
  const info = {};
  const email = await posliJednou(env, `${zdroj}:${id}:${akce}`, prijemce, zprava, priloha, info);
  const vysledek = { ok: true, email, ...(info.duvod ? { emailDuvod: info.duvod } : {}) };
  if (klicAkce) await kv.put(klicAkce, JSON.stringify({ vysledek }), { expirationTtl: PAMET_TTL });
  return { status: 200, data: vysledek };
}

// E-mail autorovi nejvýš jednou na text a akci. Značku dáme před odesláním (souběžný druhý požadavek ji uvidí),
// když e-mail neodejde, zase ji smažeme, aby šel poslat znovu.
async function posliJednou(env, klic, komu, zprava, priloha, info = {}) {
  if (!zprava || !String(zprava.telo || '').trim()) return 'bez-zpravy';
  const kv = pamet(env);
  const znacka = `fronta-email:${klic}`;
  if (kv && (await kv.get(znacka))) return 'uz-odeslano';
  if (kv) await kv.put(znacka, 'probiha', { expirationTtl: PAMET_TTL });
  const v = await posliAutorovi(env, komu, zprava, priloha, info).catch((e) => {
    console.error('E-mail autorovi', e);
    info.duvod = `Chyba při sestavení e-mailu (${e?.message || e}).`.slice(0, 300);
    return 'chyba';
  });
  if (kv) await (v === 'odeslano' ? kv.put(znacka, 'odeslano', { expirationTtl: PAMET_TTL }) : kv.delete(znacka));
  return v;
}

async function akceZaves(env, akce, id, text, naPozadi, novyNazev = '', novaVyzva = undefined) {
  if (!env.ZAVES) return { status: 503, chyba: 'Chybí KV úložiště ZAVES.' };
  const raw = await env.ZAVES.get(`cekajici:${id}`);
  if (!raw) return { status: 404, chyba: 'Text už ve frontě není.' };
  const t = JSON.parse(raw);
  if (akce === 'schvalit') await schvalitZaves(env, id, text, novyNazev, novaVyzva);
  if (akce === 'vratit') {
    await env.ZAVES.put(`vraceno:${id}`, JSON.stringify({ ...t, vraceno: Date.now() }), { expirationTtl: VRACENO_TTL });
    await env.ZAVES.delete(`cekajici:${id}`);
  }
  if (akce === 'zamitnout') await env.ZAVES.delete(`cekajici:${id}`);
  await naPozadi(zavriUpozorneni(env, id));
  // Explicitní text se e-mailem nikdy neposílá (pravidla Resendu); vrácený leží 30 dní v /sprava/.
  return { prijemce: t.email };
}

async function akceWeb(env, akce, id, pr, text, naPozadi, novyNazev = '', novaVyzva = undefined) {
  if (!maGithub(env)) return { status: 503, chyba: 'Chybí GITHUB_TOKEN nebo GITHUB_REPO.' };
  if (!Number.isInteger(pr) || pr < 1) return { status: 400, chyba: 'Chybí číslo pull requestu.' };
  try {
    // Tři čtení najednou místo za sebou.
    const [p, soubory, soubor] = await Promise.all([
      gh(env, `/pulls/${pr}`),
      gh(env, `/pulls/${pr}/files`),
      souborTextu(env, id).catch(() => null), // větev už může být smazaná (opakovaný pokus), pak čteme z commitu níž
    ]);
    overPr(env, p, soubory, id);
    const meta = metaZPopisu(p.body || '');
    const puvodniNazev = meta.nazev || p.title.replace(/^Nový text:\s*/, '');
    const nazev = novyNazev || puvodniNazev;
    const hotovo = p.state !== 'open';
    if (hotovo && (akce === 'schvalit') !== Boolean(p.merged_at)) {
      throw Object.assign(new Error(p.merged_at ? 'Text už je vydaný.' : 'Text už je vrácený nebo zamítnutý.'), { status: 409 });
    }
    const zdroj = soubor || (akce === 'vratit' ? await souborTextu(env, id, p.head.sha) : null);

    if (!hotovo && akce === 'schvalit') {
      if (!zdroj) throw Object.assign(new Error('Text v pull requestu nejde přečíst.'), { status: 502 });
      const upraveny = typeof text === 'string' ? text.replace(/\r\n/g, '\n').trim().slice(0, 300000) : '';
      let hlavicka = novyNazev && novyNazev !== nazevZHlavicky(zdroj.hlavicka) ? nastavNazev(zdroj.hlavicka, novyNazev) : zdroj.hlavicka;
      if (novaVyzva !== undefined) hlavicka = nastavVyzvu(hlavicka, novaVyzva);
      if ((upraveny && upraveny !== zdroj.telo) || hlavicka !== zdroj.hlavicka) {
        await gh(env, `/contents/${SLOZKA}/${id}.md`, 'PUT', {
          message: `Úprava před vydáním: ${nazev}`,
          content: doBase64(`---\n${hlavicka}\n---\n\n${upraveny || zdroj.telo}\n`),
          sha: zdroj.sha,
          branch: `text/${id}`,
        });
      }
      await gh(env, `/pulls/${pr}/merge`, 'PUT', { merge_method: 'squash', commit_title: `Vydáno: ${nazev} (${meta.autor || 'autor'})` });
    } else if (!hotovo) {
      const poznamka = akce === 'vratit' ? 'Vráceno autorovi k úpravě.' : 'Zamítnuto.';
      await Promise.all([
        gh(env, `/issues/${pr}/comments`, 'POST', { body: `${poznamka} (ze správy webu)` }),
        gh(env, `/pulls/${pr}`, 'PATCH', { state: 'closed' }),
      ]);
    }
    if (!hotovo) await naPozadi(smazVetev(env, id));
    return { prijemce: meta.email, priloha: akce === 'vratit' ? zdroj?.telo || '' : '' };
  } catch (e) {
    console.error('Fronta: akce na GitHubu selhala', e);
    if (e.name === 'TimeoutError') return { status: 504, chyba: 'GitHub neodpověděl včas. Zkus to za chvíli znovu, nic se nezdvojí.' };
    const duvod = e.status === 405 ? 'GitHub nedovolil sloučit (konflikt nebo chybí právo Pull requests: write).' : e.message;
    return { status: e.status && e.status < 500 && e.status !== 401 && e.status !== 403 ? e.status : 502, chyba: duvod };
  }
}

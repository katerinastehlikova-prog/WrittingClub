import { schvalitZaves } from './data.js';
import { ramec, odstavce, kapitalky, BARVY } from '../../src/lib/email-ramec.js';

// Jedna fronta pro kurátorku: běžné texty (pull requesty na GitHubu) i Za závěsem (Cloudflare KV).
// Chráněno middlewarem (SPRAVA_HESLO). Kateřina nemusí na GitHub vůbec chodit.
//
// GET  /sprava/fronta                 → { polozky, vracene, email, chyby }
// GET  /sprava/fronta?zdroj=&id=      → { text } (tělo textu pro náhled)
// POST /sprava/fronta  { akce: schvalit | vratit | zamitnout, zdroj: web | zaves, id, pr?, text?, zprava?: { predmet, telo } }

const ID = /^[a-z0-9-]{1,100}$/;
const SLOZKA = 'src/content/texty';
const VRACENO_TTL = 60 * 60 * 24 * 30; // vrácené texty Za závěsem drží 30 dní, pak zmizí samy
const LIMIT_EMAILU = 20; // za den; Resend Free má 100/den společně s večerním e-mailem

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
function doBase64(text) {
  let bin = '';
  for (const b of new TextEncoder().encode(text)) bin += String.fromCharCode(b);
  return btoa(bin);
}
export function rozdelMd(md) {
  const m = md.match(/^---\n([\s\S]*?)\n---\n?/);
  return m ? { hlavicka: m[1], telo: md.slice(m[0].length).trim() } : { hlavicka: '', telo: md.trim() };
}

async function souborTextu(env, id) {
  const s = await gh(env, `/contents/${SLOZKA}/${id}.md?ref=${encodeURIComponent(`text/${id}`)}`);
  return { sha: s.sha, ...rozdelMd(zBase64(s.content)) };
}

// Ověří, že PR je opravdu text z formuláře: otevřený, z větve text/<id> v tomtéž repu, mění jen jeden soubor textu.
async function overPr(env, pr, id) {
  const p = await gh(env, `/pulls/${pr}`);
  if (p.state !== 'open') throw Object.assign(new Error('Pull request už není otevřený.'), { status: 409 });
  if (p.head?.ref !== `text/${id}` || p.head?.repo?.full_name?.toLowerCase() !== env.GITHUB_REPO.toLowerCase()) {
    throw Object.assign(new Error('Tohle není text z formuláře.'), { status: 400 });
  }
  const soubory = await gh(env, `/pulls/${pr}/files`);
  if (soubory.length !== 1 || soubory[0].filename !== `${SLOZKA}/${id}.md`) {
    throw Object.assign(new Error('Pull request mění i jiné soubory, schval ho ručně na GitHubu.'), { status: 400 });
  }
  return p;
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

// ---------- E-mail autorovi (Resend) ----------
const uloziste = (env) => env.PISU || env.ZAVES;
const dnes = () => new Date().toISOString().slice(0, 10);
export const emailZapnuty = (env) => Boolean(env.RESEND_API_KEY && env.ODESILATEL);

async function odeslanoDnes(env) {
  const kv = uloziste(env);
  return kv ? Number(await kv.get(`emaily:${dnes()}`)) || 0 : 0;
}

// Stejný noční rám jako večerní e-mail (src/lib/email-ramec.js); prostý text jde vždy s ním.
export function htmlAutorovi(web, telo, priloha = '') {
  const text = priloha
    ? `<div style="margin:28px 0 14px">${kapitalky('Tvůj text', BARVY.karminText)}</div>${odstavce(priloha.slice(0, 100000))}`
    : '';
  return ramec({ web, obsah: `<div style="height:14px"></div>${odstavce(String(telo).slice(0, 10000))}${text}`, paticka: 'Na tenhle e-mail můžeš odpovědět.' });
}

export async function posliAutorovi(env, komu, zprava, priloha = '') {
  if (!zprava || !String(zprava.telo || '').trim()) return 'bez-zpravy';
  if (!komu || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(komu)) return 'bez-emailu';
  if (!emailZapnuty(env)) return 'vypnuto';
  const pocet = await odeslanoDnes(env);
  if (pocet >= LIMIT_EMAILU) return 'limit';
  const telo = String(zprava.telo).slice(0, 10000) + (priloha ? `\n\n— — —\nTvůj text:\n\n${priloha.slice(0, 100000)}` : '');
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: env.ODESILATEL,
      to: [komu],
      subject: String(zprava.predmet || 'Krajka a chilli').slice(0, 200),
      text: telo,
      ...(env.SITE_URL ? { html: htmlAutorovi(env.SITE_URL.replace(/\/$/, ''), zprava.telo, priloha) } : {}),
      ...(env.ODPOVEDI_NA ? { reply_to: env.ODPOVEDI_NA } : {}),
    }),
  });
  if (!r.ok) { console.error('Resend', r.status, await r.text()); return 'chyba'; }
  await uloziste(env)?.put(`emaily:${dnes()}`, String(pocet + 1), { expirationTtl: 60 * 60 * 48 });
  return 'odeslano';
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
export async function onRequestPost({ request, env }) {
  // Jen JSON z vlastní stránky (formulář z cizího webu ho poslat neumí; cookie je navíc SameSite=Strict).
  if (!(request.headers.get('Content-Type') || '').includes('application/json')) return odpoved({ chyba: 'Špatný požadavek.' }, 415);
  const { akce, zdroj, id, pr, text, zprava } = await request.json().catch(() => ({}));
  if (!['schvalit', 'vratit', 'zamitnout'].includes(akce)) return odpoved({ chyba: 'Neznámá akce.' }, 400);
  if (typeof id !== 'string' || !ID.test(id)) return odpoved({ chyba: 'Špatné id.' }, 400);

  if (zdroj === 'zaves') {
    if (!env.ZAVES) return odpoved({ chyba: 'Chybí KV úložiště ZAVES.' }, 503);
    const raw = await env.ZAVES.get(`cekajici:${id}`);
    if (!raw) return odpoved({ chyba: 'Text už ve frontě není.' }, 404);
    const t = JSON.parse(raw);
    if (akce === 'schvalit') await schvalitZaves(env, id, text);
    if (akce === 'vratit') {
      await env.ZAVES.put(`vraceno:${id}`, JSON.stringify({ ...t, vraceno: Date.now() }), { expirationTtl: VRACENO_TTL });
      await env.ZAVES.delete(`cekajici:${id}`);
    }
    if (akce === 'zamitnout') await env.ZAVES.delete(`cekajici:${id}`);
    await zavriUpozorneni(env, id);
    // Explicitní text se e-mailem nikdy neposílá (pravidla Resendu); vrácený leží 30 dní v /sprava/.
    return odpoved({ ok: true, email: await posliAutorovi(env, t.email, zprava) });
  }

  if (zdroj === 'web') {
    if (!maGithub(env)) return odpoved({ chyba: 'Chybí GITHUB_TOKEN nebo GITHUB_REPO.' }, 503);
    if (!Number.isInteger(pr) || pr < 1) return odpoved({ chyba: 'Chybí číslo pull requestu.' }, 400);
    try {
      const p = await overPr(env, pr, id);
      const meta = metaZPopisu(p.body || '');
      const soubor = await souborTextu(env, id);
      const nazev = meta.nazev || p.title.replace(/^Nový text:\s*/, '');

      if (akce === 'schvalit') {
        const upraveny = typeof text === 'string' ? text.replace(/\r\n/g, '\n').trim().slice(0, 300000) : '';
        if (upraveny && upraveny !== soubor.telo) {
          await gh(env, `/contents/${SLOZKA}/${id}.md`, 'PUT', {
            message: `Úprava před vydáním: ${nazev}`,
            content: doBase64(`---\n${soubor.hlavicka}\n---\n\n${upraveny}\n`),
            sha: soubor.sha,
            branch: `text/${id}`,
          });
        }
        await gh(env, `/pulls/${pr}/merge`, 'PUT', { merge_method: 'squash', commit_title: `Vydáno: ${nazev} (${meta.autor || 'autor'})` });
      } else {
        const poznamka = akce === 'vratit' ? 'Vráceno autorovi k úpravě.' : 'Zamítnuto.';
        await gh(env, `/issues/${pr}/comments`, 'POST', { body: `${poznamka} (ze správy webu)` });
        await gh(env, `/pulls/${pr}`, 'PATCH', { state: 'closed' });
      }
      await smazVetev(env, id);
      const priloha = akce === 'vratit' ? soubor.telo : '';
      return odpoved({ ok: true, email: await posliAutorovi(env, meta.email, zprava, priloha) });
    } catch (e) {
      console.error('Fronta: akce na GitHubu selhala', e);
      const duvod = e.status === 405 ? 'GitHub nedovolil sloučit (konflikt nebo chybí právo Pull requests: write).' : e.message;
      return odpoved({ chyba: duvod }, e.status && e.status < 500 && e.status !== 401 && e.status !== 403 ? e.status : 502);
    }
  }
  return odpoved({ chyba: 'Neznámý zdroj.' }, 400);
}

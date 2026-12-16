export const COOKIE = 'kac_zaves';

export async function otisk(heslo) {
  const data = new TextEncoder().encode(`${heslo}:krajka-a-chilli`);
  const hash = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function cookie(request, nazev) {
  const hlavicka = request.headers.get('Cookie') || '';
  for (const cast of hlavicka.split(';')) {
    const [k, ...v] = cast.trim().split('=');
    if (k === nazev) return v.join('=');
  }
  return null;
}

export function presmeruj(url, hlavicky = {}) {
  return new Response(null, { status: 303, headers: { Location: url, ...hlavicky } });
}

// ---- Správa (schvalování textů Za závěsem) ----
export const COOKIE_SPRAVA = 'kac_sprava';
export const otiskSpravy = (heslo) => otisk(`sprava:${heslo}`);

export async function jeSprava(request, env) {
  if (!env.SPRAVA_HESLO) return false;
  return cookie(request, COOKIE_SPRAVA) === (await otiskSpravy(env.SPRAVA_HESLO));
}

// ---- Texty Za závěsem: leží jen v Cloudflare KV (binding ZAVES), nikdy v GitHubu ----
// Klíče: cekajici:<id> (čeká na schválení), text:<id> (vydaný text), index (seznam vydaných bez těla).
export function klicSerie(nazev) {
  return String(nazev).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

export async function nactiIndex(env) {
  return JSON.parse((await env.ZAVES.get('index')) || '[]');
}

export async function ulozIndex(env, seznam) {
  seznam.sort((a, b) => b.vydano - a.vydano);
  await env.ZAVES.put('index', JSON.stringify(seznam));
}

export function bezTela(t) {
  const { text, email, ...zbytek } = t;
  return zbytek;
}
// Uložení nového textu Za závěsem do fronty ke schválení (Cloudflare KV, binding ZAVES).
export async function ulozZaZavesem(env, zaznam) {
  if (!env.ZAVES) throw new Error('Chybí KV úložiště ZAVES.');
  await env.ZAVES.put(`cekajici:${zaznam.id}`, JSON.stringify({ ...zaznam, prijato: Date.now() }));

  // Upozornění pro Kateřinu: issue na GitHubu bez názvu a bez textu (jen že něco čeká).
  // Nepovinné: když token nemá právo na Issues, text se i tak uloží.
  if (env.GITHUB_TOKEN && env.GITHUB_REPO) {
    const web = env.SITE_URL ? env.SITE_URL.replace(/\/$/, '') : '';
    try {
      await fetch(`https://api.github.com/repos/${env.GITHUB_REPO}/issues`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.GITHUB_TOKEN}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'krajka-a-chilli-web',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          title: 'Za závěsem: nový text čeká na schválení',
          body: `Autor: ${zaznam.autor} · slov: ${zaznam.slov}\n\nText je jen v Cloudflare, ne na GitHubu. Schval ho na ${web}/sprava/, tohle issue se pak zavře samo.\n\n<!-- zaves:${zaznam.id} -->`,
        }),
      });
    } catch (e) { console.warn('Upozornění se nepodařilo:', e); }
  }
}

// ---- Členové klubu (registrace, frekvence e-mailu). KV binding PISU, klíč clen:<email> ----
// denne = Večerní šálek čaje ve 20:00, rano = Ranní espresso v 8:00, obe = ráno i večer, tydne = nedělní souhrn.
export const FREKVENCE = ['denne', 'rano', 'obe', 'tydne'];
export const klicClena = (email) => `clen:${String(email).trim().toLowerCase()}`;

export async function seznamClenu(env) {
  const vse = [];
  let cursor;
  do {
    const r = await env.PISU.list({ prefix: 'clen:', cursor });
    for (const k of r.keys) {
      const c = await env.PISU.get(k.name);
      if (c) vse.push(JSON.parse(c));
    }
    cursor = r.list_complete ? undefined : r.cursor;
  } while (cursor);
  return vse.sort((a, b) => a.registrovano - b.registrovano);
}

export function token() {
  const b = new Uint8Array(18);
  crypto.getRandomValues(b);
  return [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
}

export async function clenPodleTokenu(env, t) {
  if (!t || t.length < 20) return null;
  const email = await env.PISU.get(`token:${t}`);
  if (!email) return null;
  const c = await env.PISU.get(klicClena(email));
  return c ? JSON.parse(c) : null;
}

// ---- Propagace: odkud člen přišel a pozvánky „Přiveď múzu“ ----
// Každý člen má krátký kód (clen.kod) a odkaz /pridej-se/?muza=<kod>. KV klíč muza:<kod> → e-mail.
// Nový člen si pamatuje kód toho, kdo ho přivedl (clen.priselOd).
export const ODKUD = {
  instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok', doporuceni: 'Doporučení od člena',
  knihovna: 'Knihovna nebo kurz psaní', vyhledavac: 'Vyhledávač', jinde: 'Jinde',
};
const ABECEDA = 'abcdefghjkmnpqrstuvwxyz23456789'; // bez 0/o, 1/l/i
export const normKod = (k) => String(k || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12);

export async function zajistiKod(env, c) {
  if (c.kod) return c.kod;
  let kod;
  do {
    const b = new Uint8Array(6);
    crypto.getRandomValues(b);
    kod = [...b].map((x) => ABECEDA[x % ABECEDA.length]).join('');
  } while (await env.PISU.get(`muza:${kod}`));
  c.kod = kod;
  await env.PISU.put(`muza:${kod}`, c.email);
  await env.PISU.put(klicClena(c.email), JSON.stringify(c));
  return kod;
}

// Smaže člena se vším, co k němu patří (GDPR): záznam, token odběru i kód pozvánky.
export async function smazClena(env, c) {
  await env.PISU.delete(klicClena(c.email));
  if (c.token) await env.PISU.delete(`token:${c.token}`);
  if (c.kod) await env.PISU.delete(`muza:${c.kod}`);
}

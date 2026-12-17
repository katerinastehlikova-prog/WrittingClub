// Společné kousky ranního (scripts/ranni-email.mjs) a večerního (scripts/vecerni-email.mjs) e-mailu.
import { readFileSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { sloucTexty } from '../src/lib/texty-emailu.js';

export const env = process.env;
export const web = (env.SITE_URL || '').replace(/\/$/, '');

// Hodina v Praze. GitHub cron běží v UTC a často se zpozdí i o víc než hodinu, proto víc běhů
// (zimní, letní čas a záloha) a skript pošle v okně OKNO_HODIN od dané hodiny. Aby nic nešlo dvakrát,
// workflow si úspěšné odeslání pamatuje v cache (soubor .odeslano) a předá JUZ_ODESLANO=true.
export const OKNO_HODIN = 3;
export const hodinaVPraze = (d = new Date()) =>
  Number(d.toLocaleString('en-GB', { timeZone: 'Europe/Prague', hour: '2-digit', hour12: false })) % 24;
export const vOkne = (h, hodina) => h >= hodina && h < hodina + OKNO_HODIN;

export function hlidejHodinu(hodina, nazev) {
  // Značku „už odešlo“ respektuje i ruční ostré spuštění (jinak dvě kliknutí = dva e-maily).
  // Zkouška (DRY_RUN) a jen_mne (TEST) jdou vždy, znovu odeslat všem jde jen se ZNOVU=1.
  if (env.JUZ_ODESLANO === 'true' && !env.DRY_RUN && !env.TEST && !env.ZNOVU) {
    console.log(`${nazev} už dnes odešel. Končím. (Znovu všem: ruční spuštění se zaškrtnutým „Poslat znovu“.)`);
    process.exit(0);
  }
  if (env.VYNUTIT) return;
  const h = hodinaVPraze();
  if (!vOkne(h, hodina)) {
    console.log(`V Praze je ${h} h, ${nazev} jde jen mezi ${hodina}:00 a ${hodina + OKNO_HODIN - 1}:59. Končím.`);
    process.exit(0);
  }
}

function frontmatter(cesta) {
  const t = readFileSync(cesta, 'utf8');
  const m = t.match(/^---\n([\s\S]*?)\n---/);
  const data = {};
  if (m) for (const radek of m[1].split('\n')) {
    const i = radek.indexOf(':');
    if (i < 0) continue;
    let v = radek.slice(i + 1).trim();
    if (v.startsWith('"')) { try { v = JSON.parse(v); } catch {} }
    data[radek.slice(0, i).trim()] = v;
  }
  return data;
}

// Texty publikované za okno (soubory přidané do main). Za závěsem v repu nejsou.
export function noveTexty(hodin) {
  try {
    const soubory = execSync(`git log --since="${hodin} hours ago" --diff-filter=A --name-only --pretty=format: -- src/content/texty`, { encoding: 'utf8' })
      .split('\n').map((s) => s.trim()).filter((s) => s.endsWith('.md') && !s.includes('/ukazka-'));
    return [...new Set(soubory)].flatMap((s) => {
      try {
        const id = s.split('/').pop().replace(/\.md$/, '');
        const fm = frontmatter(s);
        // Text obnovený ve správě (vrácený ze src/content/skryte) má staré datum: není nový, nehlásit.
        if (fm.datum && Date.parse(fm.datum) < Date.now() - (hodin + 48) * 3600 * 1000) return [];
        return [{ ...fm, url: `${web}/texty/${id}/` }];
      } catch { return []; }
    });
  } catch (e) { console.warn('Nepodařilo se načíst git historii:', e.message); return []; }
}

export async function api(cesta, vychozi) {
  if (!web || !env.EMAIL_KLIC) return vychozi;
  try {
    const r = await fetch(`${web}${cesta}${cesta.includes('?') ? '&' : '?'}klic=${encodeURIComponent(env.EMAIL_KLIC)}`);
    if (r.ok) return await r.json();
    console.warn(`${cesta}: HTTP ${r.status}`);
  } catch (e) { console.warn(`${cesta} nedostupné:`, e.message); }
  return vychozi;
}

// Texty e-mailů ze správy (/sprava/#emaily, KV). Web nedostupný nebo bez klíče → výchozí texty z repa.
export async function textyEmailu() {
  return sloucTexty(await api('/api/texty-emailu', {}));
}

// Nové texty a Za závěsem (jen počet).
export async function obsah(hodin) {
  const zaves = await api(`/api/zaves-nove?hodin=${hodin}`, { nove: 0 });
  return { nove: noveTexty(hodin), zavesNove: zaves.nove || 0 };
}

// Registrovaní členové + adresy ze secretu CLENOVE (ty mají frekvenci „denne“, tj. večer).
export async function vsichniClenove() {
  const registrovani = env.TEST ? [] : await api('/api/odber', []);
  const zSecretu = (env.CLENOVE || '').split(/[,\s]+/).map((s) => s.trim().toLowerCase()).filter(Boolean)
    .filter((e) => !registrovani.some((r) => r.email === e))
    .map((email) => ({ email, frekvence: 'denne' }));
  return { registrovani, zSecretu };
}

export const odkazy = (c) => ({
  odberUrl: c.token && web ? `${web}/odber/?t=${c.token}` : '',
  muzaUrl: c.kod && web ? `${web}/pridej-se/?muza=${c.kod}` : '',
});

export const zkrat = (s) => (s.length > 50 ? s.slice(0, 47) + '…' : s);

// Odeslání přes Resend. obrazky = soubory z public/email/, které se v režimu TEST přibalí jako cid přílohy.
export async function odesli(zpravy, obrazky) {
  if (zpravy.length === 0) { console.log('Dnes nikomu nic nejde.'); process.exit(0); }
  if (!env.RESEND_API_KEY || !env.ODESILATEL) {
    console.error('Chybí RESEND_API_KEY nebo ODESILATEL.');
    process.exit(1);
  }
  // Zkouška: obrázky jako přílohy (cid), takže je vidět i to, co ještě není na webu. Batch přílohy neumí.
  if (env.TEST) {
    for (const z of zpravy) {
      for (const o of obrazky) z.html = z.html.replaceAll(`${web}/email/${o}`, `cid:${o}`);
      z.subject = `[Zkouška] ${z.subject}`;
      z.attachments = obrazky.map((o) => ({ filename: o, content: readFileSync(`public/email/${o}`).toString('base64'), content_id: o }));
      const r = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(z),
      });
      if (!r.ok) { console.error('Resend chyba', r.status, await r.text()); process.exit(1); }
    }
    console.log('Zkouška odeslána.');
    return;
  }
  // Každý člen dostane vlastní e-mail (adresy ostatních neuvidí). Resend batch = max 100 na dávku.
  for (let i = 0; i < zpravy.length; i += 100) {
    const r = await fetch('https://api.resend.com/emails/batch', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(zpravy.slice(i, i + 100)),
    });
    if (!r.ok) { console.error('Resend chyba', r.status, await r.text()); process.exit(1); }
  }
  writeFileSync('.odeslano', new Date().toISOString());  // workflow uloží do cache → pozdější běhy dnes už nepošlou
  console.log('Odesláno.');
}

export const zprava = (c, predmet, html, odberUrl) => ({
  from: env.ODESILATEL, to: [c.email], subject: predmet, html,
  ...(env.ODPOVEDI_NA ? { reply_to: env.ODPOVEDI_NA } : {}),
  ...(odberUrl ? { headers: { 'List-Unsubscribe': `<${odberUrl}>` } } : {}),
});

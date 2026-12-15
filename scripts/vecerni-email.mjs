// Večerní e-mail klubu Krajka a chilli. Spouští GitHub Actions (viz .github/workflows).
// Příjemci: členové registrovaní na webu (/pridej-se/, schválení na /sprava/) + případně secret CLENOVE (ti dostávají denně).
// Členové s frekvencí „týdně“ dostanou jen v neděli souhrn za 7 dní.
// Proměnné: RESEND_API_KEY, CLENOVE (nepovinné, e-maily oddělené čárkou), ODESILATEL, SITE_URL, EMAIL_KLIC,
// volitelně ODPOVEDI_NA, DRY_RUN=1 (jen vypíše e-mail), VYNUTIT=1 (ignoruje kontrolu hodiny),
// TEST=1 (pošle jen adresám ze secretu CLENOVE, obrázky přibalí do e-mailu – jde to i před nasazením webu).
import { readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { vyzvaDne, datumPraha, denTydne } from '../data/vyzva-dne.js';
import { KALENDAR } from '../data/kalendar.js';
import { vecerniEmail } from '../src/lib/email-ramec.js';

const env = process.env;
const ted = new Date();
const hodinaPraha = Number(ted.toLocaleString('en-GB', { timeZone: 'Europe/Prague', hour: '2-digit', hour12: false }));
if (!env.VYNUTIT && hodinaPraha !== 20) {
  console.log(`V Praze je ${hodinaPraha} h, e-mail jde jen ve 20 h. Končím.`);
  process.exit(0);
}

const web = (env.SITE_URL || '').replace(/\/$/, '');

// 1) Výzva dne: stejná jako na webu (kalendář, jinak rotace podle data v Praze, viz data/vyzva-dne.js)
const vyzvy = JSON.parse(readFileSync('data/vyzvy.json', 'utf8'));
const dnes = datumPraha(ted);
const vyzva = vyzvaDne(vyzvy, dnes, KALENDAR.vyzvy);
// 1. den v měsíci: nová měsíční sada výzev. Ve středu (je-li v kalendáři): odkaz na variantu za závěsem.
const MESICE = ['leden', 'únor', 'březen', 'duben', 'květen', 'červen', 'červenec', 'srpen', 'září', 'říjen', 'listopad', 'prosinec'];
const tema = KALENDAR.temata[dnes.slice(0, 7)];
const mesic = dnes.endsWith('-01') && tema
  ? { nazev: MESICE[Number(dnes.slice(5, 7)) - 1], tema: tema.tema, popis: tema.popis, url: `${web}/vyzvy/#${dnes.slice(0, 7)}` }
  : null;
const zavesStreda = denTydne(dnes) === 3 && Boolean(KALENDAR.vyzvy[dnes]);

const nedele = ted.toLocaleDateString('en-GB', { timeZone: 'Europe/Prague', weekday: 'long' }) === 'Sunday';

// 2) Texty publikované za okno (soubory přidané do main). Za závěsem v repu nejsou.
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
function noveTexty(hodin) {
  try {
    const soubory = execSync(`git log --since="${hodin} hours ago" --diff-filter=A --name-only --pretty=format: -- src/content/texty`, { encoding: 'utf8' })
      .split('\n').map((s) => s.trim()).filter((s) => s.endsWith('.md') && !s.includes('/ukazka-'));
    return [...new Set(soubory)].flatMap((s) => {
      try {
        const id = s.split('/').pop().replace(/\.md$/, '');
        return [{ ...frontmatter(s), url: `${web}/texty/${id}/` }];
      } catch { return []; }
    });
  } catch (e) { console.warn('Nepodařilo se načíst git historii:', e.message); return []; }
}

async function api(cesta, vychozi) {
  if (!web || !env.EMAIL_KLIC) return vychozi;
  try {
    const r = await fetch(`${web}${cesta}${cesta.includes('?') ? '&' : '?'}klic=${encodeURIComponent(env.EMAIL_KLIC)}`);
    if (r.ok) return await r.json();
    console.warn(`${cesta}: HTTP ${r.status}`);
  } catch (e) { console.warn(`${cesta} nedostupné:`, e.message); }
  return vychozi;
}

// 3) Obsah pro okno: nové texty, Za závěsem (jen počet), kdo psal
async function obsah(hodin) {
  const zaves = await api(`/api/zaves-nove?hodin=${hodin}`, { nove: 0 });
  return { nove: noveTexty(hodin), pisou: await api(`/api/dnes-pisu?hodin=${hodin}`, []), zavesNove: zaves.nove || 0 };
}

// 4) Sestavení e-mailu (Za závěsem jen počet a odkaz: Resend explicitní obsah zakazuje)
const datum = ted.toLocaleDateString('cs-CZ', { timeZone: 'Europe/Prague', weekday: 'long', day: 'numeric', month: 'long' });
function sestav(obsahOkna, tydenni, odberUrl) {
  const html = vecerniEmail({ web, vyzva, datum, tydenni, odberUrl, mesic, zavesStreda: zavesStreda && !tydenni, ...obsahOkna });
  const kratka = vyzva.length > 50 ? vyzva.slice(0, 47) + '…' : vyzva;
  return { predmet: `${tydenni ? 'Nedělní souhrn' : 'Večerní šálek čaje'}: ${kratka}`, html };
}

// 5) Příjemci
const registrovani = env.TEST ? [] : await api('/api/odber', []);
const zSecretu = (env.CLENOVE || '').split(/[,\s]+/).map((s) => s.trim().toLowerCase()).filter(Boolean)
  .filter((e) => !registrovani.some((r) => r.email === e))
  .map((email) => ({ email, frekvence: 'denne' }));
const prijemci = [...registrovani, ...zSecretu].filter((c) => env.TEST || c.frekvence === 'denne' || (c.frekvence === 'tydne' && nedele));
const denni = prijemci.some((c) => c.frekvence === 'denne') ? await obsah(24) : null;
const tydenni = prijemci.some((c) => c.frekvence === 'tydne') ? await obsah(168) : null;

const zpravy = prijemci.map((c) => {
  const odberUrl = c.token && web ? `${web}/odber/?t=${c.token}` : '';
  const { predmet, html } = sestav(c.frekvence === 'tydne' ? tydenni : denni, c.frekvence === 'tydne', odberUrl);
  return {
    from: env.ODESILATEL, to: [c.email], subject: predmet, html,
    ...(env.ODPOVEDI_NA ? { reply_to: env.ODPOVEDI_NA } : {}),
    ...(odberUrl ? { headers: { 'List-Unsubscribe': `<${odberUrl}>` } } : {}),
  };
});

console.log(`Neděle: ${nedele}. Registrovaných: ${registrovani.length}, ze secretu: ${zSecretu.length}, dnes odesíláme: ${zpravy.length} (denně ${prijemci.filter((c) => c.frekvence === 'denne').length}, týdně ${prijemci.filter((c) => c.frekvence === 'tydne').length}).`);
if (denni) console.log(`Denní: nové ${denni.nove.length}, za závěsem ${denni.zavesNove}, píšících ${denni.pisou.length}`);
if (tydenni) console.log(`Týdenní: nové ${tydenni.nove.length}, za závěsem ${tydenni.zavesNove}, píšících ${tydenni.pisou.length}`);

if (env.DRY_RUN) {
  if (zpravy[0]) console.log(`Předmět: ${zpravy[0].subject}\n${zpravy[0].html}`);
  else console.log(sestav(await obsah(24), false, '').html);
  process.exit(0);
}
if (zpravy.length === 0) { console.log('Dnes nikomu nic nejde.'); process.exit(0); }
if (!env.RESEND_API_KEY || !env.ODESILATEL) {
  console.error('Chybí RESEND_API_KEY nebo ODESILATEL.');
  process.exit(1);
}

// Zkouška: obrázky jako přílohy (cid), takže je vidět i to, co ještě není na webu. Batch přílohy neumí.
if (env.TEST) {
  const obrazky = ['hlavicka.jpg', 'dnes-pisu.png', 'poslat-text.png'];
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
  process.exit(0);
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
console.log('Odesláno.');

// Večerní e-mail klubu Krajka a chilli. Spouští GitHub Actions (viz .github/workflows).
// Proměnné: RESEND_API_KEY, CLENOVE (e-maily oddělené čárkou), ODESILATEL, SITE_URL, EMAIL_KLIC,
// volitelně ODPOVEDI_NA, DRY_RUN=1 (jen vypíše e-mail), VYNUTIT=1 (ignoruje kontrolu hodiny).
import { readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';

const env = process.env;
const ted = new Date();
const hodinaPraha = Number(ted.toLocaleString('en-GB', { timeZone: 'Europe/Prague', hour: '2-digit', hour12: false }));
if (!env.VYNUTIT && hodinaPraha !== 20) {
  console.log(`V Praze je ${hodinaPraha} h, e-mail jde jen ve 20 h. Končím.`);
  process.exit(0);
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const web = (env.SITE_URL || '').replace(/\/$/, '');

// 1) Výzva dne: rotuje podle dne v roce
const vyzvy = JSON.parse(readFileSync('data/vyzvy.json', 'utf8'));
const denVRoce = Math.floor((ted - new Date(ted.getFullYear(), 0, 0)) / 864e5);
const vyzva = vyzvy[denVRoce % vyzvy.length];

// 2) Texty publikované za posledních 24 h (soubory přidané do main)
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
let nove = [];
try {
  const soubory = execSync('git log --since="24 hours ago" --diff-filter=A --name-only --pretty=format: -- src/content/texty', { encoding: 'utf8' })
    .split('\n').map((s) => s.trim()).filter((s) => s.endsWith('.md') && !s.includes('/ukazka-'));
  nove = [...new Set(soubory)].flatMap((s) => {
    try {
      const d = frontmatter(s);
      const id = s.split('/').pop().replace(/\.md$/, '');
      return [{ ...d, url: `${web}/texty/${id}/` }];
    } catch { return []; }
  });
} catch (e) { console.warn('Nepodařilo se načíst git historii:', e.message); }

// 3) Kdo se přidal ke psaní
let pisou = [];
if (web && env.EMAIL_KLIC) {
  try {
    const r = await fetch(`${web}/api/dnes-pisu?klic=${encodeURIComponent(env.EMAIL_KLIC)}`);
    if (r.ok) pisou = await r.json();
  } catch (e) { console.warn('Seznam „dnes píšu“ nedostupný:', e.message); }
}

// 3b) Za závěsem: jen počet nových textů a odkaz. Žádné názvy ani úryvky
// (Resend zakazuje sexuálně explicitní obsah a pomáhá to i proti spam filtrům).
let zavesNove = 0;
if (web && env.EMAIL_KLIC) {
  try {
    const r = await fetch(`${web}/api/zaves-nove?klic=${encodeURIComponent(env.EMAIL_KLIC)}`);
    if (r.ok) zavesNove = (await r.json()).nove || 0;
  } catch (e) { console.warn('Počet Za závěsem nedostupný:', e.message); }
}

// 4) Sestavení e-mailu
const datum = ted.toLocaleDateString('cs-CZ', { timeZone: 'Europe/Prague', weekday: 'long', day: 'numeric', month: 'long' });
const sekceNove = nove.length
  ? `<h2 style="font-family:Georgia,serif;font-size:20px;margin:28px 0 8px">Nově na webu</h2><ul style="padding-left:18px;margin:0">${nove.map((t) =>
      `<li style="margin:6px 0"><a href="${esc(t.url)}" style="color:#d7263d">${esc(t.nazev || 'Bez názvu')}</a> · ${esc(t.autor || '')}</li>`).join('')}</ul>`
  : '';
const tvar = (n) => (n === 1 ? 'nový text' : n < 5 ? 'nové texty' : 'nových textů');
const sekceZaves = zavesNove
  ? `<p style="margin:16px 0 0">Za závěsem ${zavesNove === 1 ? 'přibyl' : zavesNove < 5 ? 'přibyly' : 'přibylo'} ${zavesNove} ${tvar(zavesNove)}. <a href="${esc(web)}/za-zavesem/" style="color:#d7263d">Nahlédnout</a></p>`
  : '';
const sekcePisou = pisou.length
  ? `<h2 style="font-family:Georgia,serif;font-size:20px;margin:28px 0 8px">Včera večer psali</h2><ul style="padding-left:18px;margin:0">${pisou.map((p) =>
      `<li style="margin:6px 0"><strong>${esc(p.jmeno)}</strong>${p.co ? ` · ${esc(p.co)}` : ''}</li>`).join('')}</ul>`
  : '';
const html = `<!doctype html><html lang="cs"><body style="margin:0;background:#f6efe9">
<div style="max-width:560px;margin:0 auto;padding:32px 24px;font-family:-apple-system,Segoe UI,Roboto,sans-serif;color:#24161c;line-height:1.6">
  <div style="font-family:Georgia,serif;font-size:26px">Krajka <span style="color:#d7263d">&amp;</span> chilli</div>
  <div style="color:#7a6a70;font-size:14px;margin-bottom:24px">Večerní šálek · ${esc(datum)}</div>
  <div style="background:#fff;border-left:4px solid #d7263d;padding:18px 20px;border-radius:6px">
    <div style="font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#a51c2f">Výzva dne</div>
    <div style="font-family:Georgia,serif;font-size:20px;margin-top:6px">${esc(vyzva)}</div>
  </div>
  ${sekceNove}${sekceZaves}${sekcePisou}
  <div style="margin:32px 0 8px">
    <a href="${esc(web)}/dnes-pisu/" style="background:#d7263d;color:#fff;padding:12px 22px;border-radius:999px;text-decoration:none;font-weight:600">Dnes píšu</a>
    <a href="${esc(web)}/poslat/" style="color:#a51c2f;margin-left:16px">Poslat text</a>
  </div>
  <p style="color:#7a6a70;font-size:12px;margin-top:32px">Dostáváš to jako člen klubu Krajka a chilli. Nechceš už? Odpověz na tenhle e-mail slovem „odhlásit“.</p>
</div></body></html>`;
const predmet = `Večerní šálek: ${vyzva.length > 60 ? vyzva.slice(0, 57) + '…' : vyzva}`;

const clenove = (env.CLENOVE || '').split(/[,\s]+/).map((s) => s.trim()).filter(Boolean);
console.log(`Předmět: ${predmet}\nNové texty: ${nove.length}, za závěsem: ${zavesNove}, píšících: ${pisou.length}, příjemců: ${clenove.length}`);

if (env.DRY_RUN) { console.log(html); process.exit(0); }
if (!env.RESEND_API_KEY || !env.ODESILATEL || clenove.length === 0) {
  console.error('Chybí RESEND_API_KEY, ODESILATEL nebo CLENOVE.');
  process.exit(1);
}

// Každý člen dostane vlastní e-mail (adresy ostatních neuvidí). Resend batch = max 100 na dávku.
for (let i = 0; i < clenove.length; i += 100) {
  const davka = clenove.slice(i, i + 100).map((to) => ({
    from: env.ODESILATEL, to: [to], subject: predmet, html,
    ...(env.ODPOVEDI_NA ? { reply_to: env.ODPOVEDI_NA } : {}),
  }));
  const r = await fetch('https://api.resend.com/emails/batch', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(davka),
  });
  if (!r.ok) { console.error('Resend chyba', r.status, await r.text()); process.exit(1); }
}
console.log('Odesláno.');

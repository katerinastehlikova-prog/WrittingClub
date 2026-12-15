// Večerní e-mail klubu Krajka a chilli. Spouští GitHub Actions (viz .github/workflows).
// Příjemci: členové registrovaní na webu (/pridej-se/, schválení na /sprava/) + případně secret CLENOVE (ti dostávají denně).
// Členové s frekvencí „týdně“ dostanou jen v neděli souhrn za 7 dní.
// Proměnné: RESEND_API_KEY, CLENOVE (nepovinné, e-maily oddělené čárkou), ODESILATEL, SITE_URL, EMAIL_KLIC,
// volitelně ODPOVEDI_NA, DRY_RUN=1 (jen vypíše e-mail), VYNUTIT=1 (ignoruje kontrolu hodiny).
import { readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { vyzvaDne, datumPraha } from '../data/vyzva-dne.js';

const env = process.env;
const ted = new Date();
const hodinaPraha = Number(ted.toLocaleString('en-GB', { timeZone: 'Europe/Prague', hour: '2-digit', hour12: false }));
if (!env.VYNUTIT && hodinaPraha !== 20) {
  console.log(`V Praze je ${hodinaPraha} h, e-mail jde jen ve 20 h. Končím.`);
  process.exit(0);
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const web = (env.SITE_URL || '').replace(/\/$/, '');

// 1) Výzva dne: stejná jako na webu (rotace podle data v Praze, viz data/vyzva-dne.js)
const vyzvy = JSON.parse(readFileSync('data/vyzvy.json', 'utf8'));
const vyzva = vyzvaDne(vyzvy, datumPraha(ted));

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
const tvar = (n) => (n === 1 ? 'nový text' : n < 5 ? 'nové texty' : 'nových textů');
const datum = ted.toLocaleDateString('cs-CZ', { timeZone: 'Europe/Prague', weekday: 'long', day: 'numeric', month: 'long' });
function sestav({ nove, pisou, zavesNove }, tydenni, odberUrl) {
  const h2 = 'font-family:Georgia,serif;font-size:20px;margin:28px 0 8px';
  const sekceNove = nove.length
    ? `<h2 style="${h2}">${tydenni ? 'Tento týden na webu' : 'Nově na webu'}</h2><ul style="padding-left:18px;margin:0">${nove.map((t) =>
        `<li style="margin:6px 0"><a href="${esc(t.url)}" style="color:#d7263d">${esc(t.nazev || 'Bez názvu')}</a> · ${esc(t.autor || '')}</li>`).join('')}</ul>`
    : '';
  const sekceZaves = zavesNove
    ? `<p style="margin:16px 0 0">Za závěsem ${zavesNove === 1 ? 'přibyl' : zavesNove < 5 ? 'přibyly' : 'přibylo'} ${zavesNove} ${tvar(zavesNove)}. <a href="${esc(web)}/za-zavesem/" style="color:#d7263d">Nahlédnout</a></p>`
    : '';
  const sekcePisou = pisou.length
    ? `<h2 style="${h2}">${tydenni ? 'Tento týden psali' : 'Včera večer psali'}</h2><ul style="padding-left:18px;margin:0">${pisou.map((p) =>
        `<li style="margin:6px 0"><strong>${esc(p.jmeno)}</strong>${p.co ? ` · ${esc(p.co)}` : ''}</li>`).join('')}</ul>`
    : '';
  const paticka = odberUrl
    ? `<a href="${esc(odberUrl)}" style="color:#7a6a70">Změnit frekvenci nebo se odhlásit</a>`
    : 'Nechceš už? Odpověz na tenhle e-mail slovem „odhlásit“.';
  const html = `<!doctype html><html lang="cs"><body style="margin:0;background:#f6efe9">
<div style="max-width:560px;margin:0 auto;padding:32px 24px;font-family:-apple-system,Segoe UI,Roboto,sans-serif;color:#24161c;line-height:1.6">
  <div style="font-family:Georgia,serif;font-size:26px">Krajka <span style="color:#d7263d">&amp;</span> chilli</div>
  <div style="color:#7a6a70;font-size:14px;margin-bottom:24px">${tydenni ? 'Nedělní souhrn' : 'Večerní šálek'} · ${esc(datum)}</div>
  <div style="background:#fff;border-left:4px solid #d7263d;padding:18px 20px;border-radius:6px">
    <div style="font-family:Georgia,serif;font-style:italic;color:#7a6a70;margin-bottom:10px">Zastav se. Deset minut, ty a jedna věta.</div>
    <div style="font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#a51c2f">${tydenni ? 'Výzva na tento večer' : 'Výzva dne'}</div>
    <div style="font-family:Georgia,serif;font-size:20px;margin-top:6px">${esc(vyzva)}</div>
  </div>
  ${sekceNove}${sekceZaves}${sekcePisou}
  <div style="margin:32px 0 8px">
    <a href="${esc(web)}/dnes-pisu/" style="background:#d7263d;color:#fff;padding:12px 22px;border-radius:999px;text-decoration:none;font-weight:600">Dnes píšu</a>
    <a href="${esc(web)}/poslat/" style="color:#a51c2f;margin-left:16px">Poslat text</a>
  </div>
  <p style="color:#7a6a70;font-size:12px;margin-top:32px">Dostáváš to jako člen klubu Krajka a chilli. ${paticka}</p>
</div></body></html>`;
  const kratka = vyzva.length > 50 ? vyzva.slice(0, 47) + '…' : vyzva;
  return { predmet: `${tydenni ? 'Nedělní souhrn' : 'Večerní šálek'}: ${kratka}`, html };
}

// 5) Příjemci
const registrovani = await api('/api/odber', []);
const zSecretu = (env.CLENOVE || '').split(/[,\s]+/).map((s) => s.trim().toLowerCase()).filter(Boolean)
  .filter((e) => !registrovani.some((r) => r.email === e))
  .map((email) => ({ email, frekvence: 'denne' }));
const prijemci = [...registrovani, ...zSecretu].filter((c) => c.frekvence === 'denne' || (c.frekvence === 'tydne' && nedele));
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

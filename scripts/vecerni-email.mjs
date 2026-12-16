// Večerní e-mail klubu Krajka a chilli (Večerní šálek čaje, 20:00). Spouští GitHub Actions (viz .github/workflows).
// Příjemci: členové registrovaní na webu (/pridej-se/, schválení na /sprava/) s frekvencí „denne“ (jen večer) nebo „obe“
// (ráno i večer) + případně secret CLENOVE (ti dostávají denně). Členové „tydne“ dostanou jen v neděli souhrn za 7 dní.
// Ranní espresso v 8:00 posílá scripts/ranni-email.mjs.
// Proměnné: RESEND_API_KEY, CLENOVE (nepovinné, e-maily oddělené čárkou), ODESILATEL, SITE_URL, EMAIL_KLIC,
// volitelně ODPOVEDI_NA, DRY_RUN=1 (jen vypíše e-mail), VYNUTIT=1 (ignoruje kontrolu hodiny),
// TEST=1 (pošle jen adresám ze secretu CLENOVE, obrázky přibalí do e-mailu – jde to i před nasazením webu).
import { readFileSync } from 'node:fs';
import { vyzvaDne, datumPraha } from '../data/vyzva-dne.js';
import { vecerniEmail } from '../src/lib/email-ramec.js';
import { env, web, hlidejHodinu, obsah, vsichniClenove, odkazy, zkrat, odesli, zprava } from './email-spolecne.mjs';

hlidejHodinu(20, 'Večerní šálek čaje');
const ted = new Date();

// Výzva dne: stejná jako na webu (rotace podle data v Praze, viz data/vyzva-dne.js)
const vyzvy = JSON.parse(readFileSync('data/vyzvy.json', 'utf8'));
const vyzva = vyzvaDne(vyzvy, datumPraha(ted));
const nedele = ted.toLocaleDateString('en-GB', { timeZone: 'Europe/Prague', weekday: 'long' }) === 'Sunday';

// Za závěsem jen počet a odkaz: Resend explicitní obsah zakazuje.
const datum = ted.toLocaleDateString('cs-CZ', { timeZone: 'Europe/Prague', weekday: 'long', day: 'numeric', month: 'long' });
function sestav(obsahOkna, tydenni, odberUrl, muzaUrl = '') {
  const html = vecerniEmail({ web, vyzva, datum, tydenni, odberUrl, muzaUrl, ...obsahOkna });
  return { predmet: `${tydenni ? 'Nedělní souhrn' : 'Večerní šálek čaje'}: ${zkrat(vyzva)}`, html };
}

const denne = (c) => c.frekvence === 'denne' || c.frekvence === 'obe';
const { registrovani, zSecretu } = await vsichniClenove();
const prijemci = [...registrovani, ...zSecretu].filter((c) => env.TEST || denne(c) || (c.frekvence === 'tydne' && nedele));
const denni = prijemci.some((c) => env.TEST || denne(c)) ? await obsah(24) : null;
const tydenni = prijemci.some((c) => c.frekvence === 'tydne') ? await obsah(168) : null;

const zpravy = prijemci.map((c) => {
  const { odberUrl, muzaUrl } = odkazy(c);
  const tyden = c.frekvence === 'tydne';
  const { predmet, html } = sestav(tyden ? tydenni : denni, tyden, odberUrl, muzaUrl);
  return zprava(c, predmet, html, odberUrl);
});

console.log(`Neděle: ${nedele}. Registrovaných: ${registrovani.length}, ze secretu: ${zSecretu.length}, dnes odesíláme: ${zpravy.length} (denně ${prijemci.filter(denne).length}, týdně ${prijemci.filter((c) => c.frekvence === 'tydne').length}).`);
if (denni) console.log(`Denní: nové ${denni.nove.length}, za závěsem ${denni.zavesNove}, píšících ${denni.pisou.length}`);
if (tydenni) console.log(`Týdenní: nové ${tydenni.nove.length}, za závěsem ${tydenni.zavesNove}, píšících ${tydenni.pisou.length}`);

if (env.DRY_RUN) {
  if (zpravy[0]) console.log(`Předmět: ${zpravy[0].subject}\n${zpravy[0].html}`);
  else console.log(sestav(await obsah(24), false, '').html);
  process.exit(0);
}
await odesli(zpravy, ['hlavicka.jpg', 'dnes-pisu.png', 'poslat-text.png']);

// Večerní e-mail klubu Krajka & chilli (Večerní šálek čaje, 20:00). Spouští GitHub Actions (viz .github/workflows).
// Příjemci: členové registrovaní na webu (/pridej-se/, schválení na /sprava/) s frekvencí „denne“ (jen večer) nebo „obe“
// (ráno i večer) + případně secret CLENOVE (ti dostávají denně). Členové „tydne“ dostanou jen v neděli souhrn za 7 dní.
// Ranní espresso v 8:00 posílá scripts/ranni-email.mjs.
// Proměnné: RESEND_API_KEY, CLENOVE (nepovinné, e-maily oddělené čárkou), ODESILATEL, SITE_URL, EMAIL_KLIC,
// volitelně ODPOVEDI_NA, DRY_RUN=1 (jen vypíše e-mail), VYNUTIT=1 (ignoruje kontrolu hodiny),
// TEST=1 (pošle jen adresám ze secretu CLENOVE, obrázky přibalí do e-mailu – jde to i před nasazením webu).
import { readFileSync } from 'node:fs';
import { vyzvaDne, datumPraha, denTydne } from '../data/vyzva-dne.js';
import { ZAVES_VYZVY } from '../functions/_zaves-vyzvy.js';
import { vecerniEmail } from '../src/lib/email-ramec.js';
import { denKlic, doplnOsloveni } from '../src/lib/texty-emailu.js';
import { env, web, hlidejHodinu, obsah, vsichniClenove, odkazy, zkrat, odesli, zprava, textyEmailu } from './email-spolecne.mjs';

hlidejHodinu(20, 'Večerní šálek čaje');
const ted = new Date();

// Výzva dne: stejná jako na webu i ve správě (data/kalendar-vyzev.json, mimo kalendář záložní rotace)
const KALENDAR = JSON.parse(readFileSync('data/kalendar-vyzev.json', 'utf8'));
const dnes = datumPraha(ted);
const vyzva = vyzvaDne(KALENDAR.dny, JSON.parse(readFileSync('data/vyzvy.json', 'utf8')), dnes);
// 1. den v měsíci: nová měsíční sada výzev. Ve středu s variantou: jen odkaz za závěsem (obsah varianty do e-mailu nesmí).
const MESICE = ['leden', 'únor', 'březen', 'duben', 'květen', 'červen', 'červenec', 'srpen', 'září', 'říjen', 'listopad', 'prosinec'];
const tema = KALENDAR.temata[dnes.slice(0, 7)];
const mesic = dnes.endsWith('-01') && tema?.tema
  ? { nazev: MESICE[Number(dnes.slice(5, 7)) - 1], tema: tema.tema, popis: tema.popis, url: `${web}/vyzvy/#${dnes.slice(0, 7)}` }
  : null;
const zavesStreda = denTydne(dnes) === 3 && Boolean(ZAVES_VYZVY[dnes]);
const nedele = ted.toLocaleDateString('en-GB', { timeZone: 'Europe/Prague', weekday: 'long' }) === 'Sunday';

// Za závěsem jen počet a odkaz: Resend explicitní obsah zakazuje.
// Úvod pro dnešní den v týdnu ze správy (nedělní souhrn bere neděli), {oslovení} = jméno v 5. pádě.
const uvodDne = (await textyEmailu()).vecer[denKlic(dnes)];
const datum = ted.toLocaleDateString('cs-CZ', { timeZone: 'Europe/Prague', weekday: 'long', day: 'numeric', month: 'long' });
function sestav(obsahOkna, tydenni, odberUrl, muzaUrl = '', jmeno = '') {
  const html = vecerniEmail({ web, vyzva, datum, den: dnes, uvod: doplnOsloveni(uvodDne, jmeno), tydenni, odberUrl, muzaUrl, mesic: tydenni ? null : mesic, zavesStreda: zavesStreda && !tydenni, ...obsahOkna });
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
  const { predmet, html } = sestav(tyden ? tydenni : denni, tyden, odberUrl, muzaUrl, c.jmeno);
  return zprava(c, predmet, html, odberUrl);
});

console.log(`Neděle: ${nedele}. Registrovaných: ${registrovani.length}, ze secretu: ${zSecretu.length}, dnes odesíláme: ${zpravy.length} (denně ${prijemci.filter(denne).length}, týdně ${prijemci.filter((c) => c.frekvence === 'tydne').length}).`);
if (denni) console.log(`Denní: nové ${denni.nove.length}, za závěsem ${denni.zavesNove}`);
if (tydenni) console.log(`Týdenní: nové ${tydenni.nove.length}, za závěsem ${tydenni.zavesNove}`);

if (env.DRY_RUN) {
  if (zpravy[0]) console.log(`Předmět: ${zpravy[0].subject}\n${zpravy[0].html}`);
  else console.log(sestav(await obsah(24), false, '').html);
  process.exit(0);
}
await odesli(zpravy, ['hlavicka.jpg', 'poslat-text.png']);

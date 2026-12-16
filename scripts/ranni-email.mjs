// Ranní espresso klubu Krajka a chilli (8:00): krátká rozcvička na 5 minut ve světlém vzhledu. Spouští GitHub Actions.
// Příjemci: registrovaní členové s frekvencí „rano“ (jen ráno) nebo „obe“ (ráno i večer).
// Členové „jen ráno“ dostanou navíc novinky z webu za 24 h a večerní výzvu „na později“ (večerní e-mail jim nechodí).
// Proměnné stejné jako u večerního e-mailu (viz scripts/vecerni-email.mjs). TEST=1 pošle zkoušku adresám ze secretu CLENOVE.
import { readFileSync } from 'node:fs';
import { vyzvaDne, ranniVyzva, datumPraha } from '../data/vyzva-dne.js';
import { ranniEmail } from '../src/lib/email-ramec.js';
import { env, web, hlidejHodinu, obsah, vsichniClenove, odkazy, zkrat, odesli, zprava } from './email-spolecne.mjs';

hlidejHodinu(8, 'Ranní espresso');
const ted = new Date();
const dnes = datumPraha(ted);
// Stejný kalendář jako web a správa (data/kalendar-vyzev.json), mimo kalendář záložní rotace.
const KALENDAR = JSON.parse(readFileSync('data/kalendar-vyzev.json', 'utf8'));
const vyzva = ranniVyzva(KALENDAR.dny, JSON.parse(readFileSync('data/vyzvy-rano.json', 'utf8')), dnes);
const vecerniVyzva = vyzvaDne(KALENDAR.dny, JSON.parse(readFileSync('data/vyzvy.json', 'utf8')), dnes);
const datum = ted.toLocaleDateString('cs-CZ', { timeZone: 'Europe/Prague', weekday: 'long', day: 'numeric', month: 'long' });

const { registrovani, zSecretu } = await vsichniClenove();
const prijemci = [...registrovani, ...zSecretu].filter((c) => env.TEST || c.frekvence === 'rano' || c.frekvence === 'obe');
const jenRano = (c) => c.frekvence === 'rano' || (env.TEST && c.frekvence !== 'obe');
const novinky = prijemci.some(jenRano) ? await obsah(24) : { nove: [], zavesNove: 0 };

const sestav = (c) => {
  const { odberUrl, muzaUrl } = odkazy(c);
  const html = ranniEmail({ web, vyzva, datum, jenRano: jenRano(c), vecerniVyzva, odberUrl, muzaUrl, nove: novinky.nove, zavesNove: novinky.zavesNove });
  return zprava(c, `Ranní espresso: ${zkrat(vyzva)}`, html, odberUrl);
};
const zpravy = prijemci.map(sestav);

console.log(`Registrovaných: ${registrovani.length}, ze secretu: ${zSecretu.length}, dnes ráno odesíláme: ${zpravy.length} (jen ráno ${prijemci.filter(jenRano).length}, ráno i večer ${prijemci.filter((c) => c.frekvence === 'obe').length}).`);
if (env.DRY_RUN) {
  console.log(`Předmět: Ranní espresso: ${zkrat(vyzva)}\n${(zpravy[0] || sestav({ email: '', frekvence: 'rano' })).html}`);
  process.exit(0);
}
await odesli(zpravy, ['hlavicka-rano.jpg', 'dnes-pisu-rano.png', 'poslat-text-rano.png']);

// Posune data/zverejneno.js na aktuální měsíc v Praze (nebo MESIC=YYYY-MM). Jen dopředu, nikdy zpátky.
// Spouští .github/workflows/zverejneni-vyzev.yml. Kalendář nemá-li ten měsíc, posune se jen na poslední měsíc kalendáře.
import { readFileSync, writeFileSync } from 'node:fs';
import { ZVEREJNENO } from '../data/zverejneno.js';
const KALENDAR = JSON.parse(readFileSync('data/kalendar-vyzev.json', 'utf8'));
import { datumPraha } from '../data/vyzva-dne.js';

const cil = process.env.MESIC || datumPraha().slice(0, 7);
if (!/^\d{4}-\d{2}$/.test(cil)) { console.error(`Špatný měsíc: ${cil}`); process.exit(1); }
const posledni = Object.keys(KALENDAR.dny).sort().at(-1).slice(0, 7);
const novy = cil > posledni ? posledni : cil;
if (novy <= ZVEREJNENO) { console.log(`Zveřejněno do ${ZVEREJNENO}, není co dělat.`); process.exit(0); }
const soubor = 'data/zverejneno.js';
writeFileSync(soubor, readFileSync(soubor, 'utf8').replace(/ZVEREJNENO = '[^']*'/, `ZVEREJNENO = '${novy}'`));
console.log(`Zveřejňuji výzvy do ${novy}.`);

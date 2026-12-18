// Texty e-mailů, které kurátorka upravuje ve správě (/sprava/#emaily):
// - Ranní espresso a Večerní šálek: úvodní text zvlášť pro každý den v týdnu (7 × 2),
// - uvítací e-mail: předmět, podtitul, odstavce, tip, závěr a podpis,
// - e-mail autorovi po schválení, vrácení a zamítnutí textu (předmět a zpráva, před odesláním jde ještě upravit).
// Výchozí texty jsou tady v repu, úpravy jen v KV PISU (klíč nastaveni:texty-emailu, ukládá se jen to, co se liší).
// Čte to správa (functions/sprava/texty-emailu.js), uvítání (functions/sprava/uvitani.js)
// i ranní a večerní skript (přes /api/texty-emailu, při výpadku jedou výchozí texty).
//
// Zástupný text {oslovení} se nahradí jménem v 5. pádě (Eva → Evo). Kde jméno chybí, zmizí i s čárkou.
import { osloveni } from './sklonovani.js';

export const KLIC_KV = 'nastaveni:texty-emailu';

export const DNY = ['po', 'ut', 'st', 'ct', 'pa', 'so', 'ne'];
export const NAZVY_DNU = { po: 'Pondělí', ut: 'Úterý', st: 'Středa', ct: 'Čtvrtek', pa: 'Pátek', so: 'Sobota', ne: 'Neděle' };

// Úvod pod hlavičkou e-mailu (dřív pevná věta, teď s oslovením).
export const VYCHOZI_RANO = '{oslovení}, pět minut, než ti den sebere slova.';
export const VYCHOZI_VECER = '{oslovení}, zastav se. Deset minut, ty a jedna věta.';

// Pole uvítacího e-mailu v pořadí, jak jdou v e-mailu. **tučně** funguje v odstavcích.
export const POLE_UVITANI = [
  { klic: 'predmet', nazev: 'Předmět a nadpis', max: 150, radek: true, vychozi: '{oslovení}, pojď dál do světa slov a příběhů.' },
  { klic: 'podtitul', nazev: 'Podtitul pod nadpisem', max: 400, vychozi: 'Tady se píše každý den. Bez kritiky, ale i bez výmluv. Deset minut na to ponořit se do svých myšlenek a nechat ruku psát.' },
  { klic: 'vyzvy', nazev: 'Odstavec Výzvy nejsou povinné', max: 600, vychozi: 'Piš i mimo ně. Povídku, báseň, deník postavy. Nebo seriál na pokračování: ve formuláři Poslat text zvol formu „Na pokračování“, dej sérii název a posílej díl po dílu. Na webu se poskládají za sebou.' },
  { klic: 'knoflik', nazev: 'Odstavec Knoflík, který se bude hodit', max: 600, vychozi: '**Poslat text** je formulář pro hotové kousky, bez účtu. Kurátorka si text přečte a vydá ho na webu. Když něco drhne, napíše ti.' },
  { klic: 'tip', nazev: 'Tip na první večer', max: 400, vychozi: 'Nastav si budík na deset minut a piš bez mazání. Škrtat můžeš zítra. Dnešní verze má jediný úkol: existovat.' },
  { klic: 'zaver', nazev: 'Závěrečná věta', max: 300, vychozi: 'Těším se na tvoje první slova.' },
  { klic: 'podpis', nazev: 'Podpis', max: 100, radek: true, vychozi: 'Kateřina z Krajky & chilli' },
];

// E-mail autorovi ze správy (Ke schválení → Schválit, Vrátit, Zamítnout). Kurátorka ho před odesláním ještě vidí a může upravit.
// Zástupné texty: {oslovení} (jméno v 5. pádě), {nazev}, {odkaz} (adresa textu na webu), {poslat} (formulář Poslat text).
// Řádek v [hranatých závorkách] je místo pro osobní větu. Dokud tam zůstane, správa před odesláním upozorní.
export const AKCE_AUTOR = ['schvalit', 'vratit', 'zamitnout'];
const PODPIS_KURATORKY = 'kurátorka\nKrajka & chilli';
export const POLE_AUTOR = [
  { klic: 'schvalit_predmet', nazev: 'Schválení: předmět', max: 150, radek: true, vychozi: 'Tvůj text „{nazev}“ je venku' },
  { klic: 'schvalit_telo', nazev: 'Schválení: zpráva', max: 3000, vychozi: `Ahoj {oslovení},

díky za „{nazev}“. Právě jsem ho vydala, za pár minut bude na webu:
{odkaz}

[Sem napiš jednu větu, co tě na textu chytlo.]

Těším se na další. Piš dál, klidně každý den.

${PODPIS_KURATORKY}` },
  { klic: 'vratit_predmet', nazev: 'Vrácení: předmět', max: 150, radek: true, vychozi: 'K textu „{nazev}“: jedna úprava a vydám ho' },
  { klic: 'vratit_telo', nazev: 'Vrácení: zpráva', max: 3000, vychozi: `Ahoj {oslovení},

díky za „{nazev}“. Moc se mi líbí a skoro je hotový. Než ho vydám, poprosím o úpravu:

[Sem napiš, co upravit. Konkrétně a laskavě, třeba: „Zkrať úvod na polovinu, ať se rychleji dostaneme k jádru.“]

Upravenou verzi pošli znovu přes formulář:
{poslat}

${PODPIS_KURATORKY}` },
  { klic: 'zamitnout_predmet', nazev: 'Zamítnutí: předmět', max: 150, radek: true, vychozi: 'K textu „{nazev}“' },
  { klic: 'zamitnout_telo', nazev: 'Zamítnutí: zpráva', max: 3000, vychozi: `Ahoj {oslovení},

díky za „{nazev}“. Tentokrát ho nevydám.

[Sem napiš proč, jednou větou. Třeba: „Nesedí do žádného z našich žánrů.“]

Budu ráda za další text. Výzva dne čeká na webu každý den.

${PODPIS_KURATORKY}` },
];

export const MAX_UVOD = 600;

export const TYPY = {
  rano: { nazev: 'Ranní espresso', klice: DNY, max: MAX_UVOD },
  vecer: { nazev: 'Večerní šálek čaje', klice: DNY, max: MAX_UVOD },
  uvitani: { nazev: 'Uvítací e-mail', klice: POLE_UVITANI.map((p) => p.klic), max: 600 },
  autor: { nazev: 'E-maily autorům', klice: POLE_AUTOR.map((p) => p.klic), max: 3000 },
};

// Pole s vlastním názvem, délkou a výchozím textem (uvítání, e-maily autorům).
const POLE = { uvitani: POLE_UVITANI, autor: POLE_AUTOR };
const pole = (typ, klic) => POLE[typ]?.find((p) => p.klic === klic);

export function vychoziText(typ, klic) {
  if (typ === 'rano') return VYCHOZI_RANO;
  if (typ === 'vecer') return VYCHOZI_VECER;
  return pole(typ, klic)?.vychozi ?? '';
}

export function vychoziTexty() {
  const o = {};
  for (const [typ, { klice }] of Object.entries(TYPY)) o[typ] = Object.fromEntries(klice.map((k) => [k, vychoziText(typ, k)]));
  return o;
}

// Úprava textu z formuláře: sjednotí konce řádků, max. jeden prázdný řádek, ořízne délku.
export function cistyText(typ, klic, text) {
  const max = pole(typ, klic)?.max ?? TYPY[typ]?.max ?? 600;
  const radek = pole(typ, klic)?.radek;
  let t = String(text ?? '').replace(/\r\n?/g, '\n').replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  if (radek) t = t.replace(/\s+/g, ' ');
  return t.slice(0, max);
}

// Uložené úpravy (jen rozdíly) + výchozí texty → úplná sada. Neznámé klíče a prázdné texty zahodí.
export function sloucTexty(ulozene) {
  const vysledek = vychoziTexty();
  if (!ulozene || typeof ulozene !== 'object') return vysledek;
  for (const [typ, { klice }] of Object.entries(TYPY)) {
    const u = ulozene[typ];
    if (!u || typeof u !== 'object') continue;
    for (const k of klice) {
      const t = typeof u[k] === 'string' ? cistyText(typ, k, u[k]) : '';
      if (t) vysledek[typ][k] = t;
    }
  }
  return vysledek;
}

const ZASTUPCE = /\{\s*osloven[íi]\s*\}/giu;
export const maOsloveni = (t) => new RegExp(ZASTUPCE.source, 'iu').test(t);

// {oslovení} → „Evo“. Bez jména: „{oslovení}, pět minut“ → „Pět minut“, „Dobré ráno, {oslovení}.“ → „Dobré ráno.“
export function doplnOsloveni(text, jmeno) {
  const o = osloveni(jmeno || '');
  if (o) return String(text ?? '').replace(ZASTUPCE, o);
  return String(text ?? '')
    // na začátku věty: zmizí i s čárkou a další slovo dostane velké písmeno
    .replace(/(^|[.!?…]\s+|\n)\{\s*osloven[íi]\s*\}\s*[,!.]?\s*(\p{L})?/giu, (_, pred, pismeno) => pred + (pismeno ? pismeno.toLocaleUpperCase('cs') : ''))
    // uprostřed věty: „Ahoj, {oslovení}.“ → „Ahoj.“
    .replace(/\s*,?\s*\{\s*osloven[íi]\s*\}/giu, '')
    .trim();
}

// Den v týdnu (klíč z DNY) pro datum YYYY-MM-DD.
export function denKlic(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return DNY[(new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7];
}

// {nazev}, {odkaz}, {poslat}… z hodnot. Neznámé zástupné texty nechá být.
export function vypln(sablona, hodnoty) {
  return String(sablona ?? '').replace(/\{(\w+)\}/g, (cele, klic) => hodnoty[klic] ?? cele);
}

export const maZavorku = (text) => /\[Sem napiš[^\]]*\]/.test(text);

// Předmět a zpráva autorovi pro akci (schvalit, vratit, zamitnout). texty = sada typu autor (výchozí + úpravy).
// h = { jmeno, nazev, odkaz, poslat }. Oslovení se doplní dřív než název, ať název s {…} nic nerozbije.
export function zpravaAutorovi(texty, akce, h) {
  const vezmi = (cast) => texty?.[`${akce}_${cast}`] || vychoziText('autor', `${akce}_${cast}`);
  const hodnoty = { ...h, jmeno: h.jmeno || '' };
  const dopln = (t) => vypln(doplnOsloveni(t, h.jmeno), hodnoty);
  return { predmet: dopln(vezmi('predmet')), telo: dopln(vezmi('telo')) };
}

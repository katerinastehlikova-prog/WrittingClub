// Texty e-mailů, které kurátorka upravuje ve správě (/sprava/#emaily):
// - Ranní espresso a Večerní šálek: úvodní text zvlášť pro každý den v týdnu (7 × 2),
// - uvítací e-mail: předmět, podtitul, odstavce, tip, závěr a podpis.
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

export const MAX_UVOD = 600;

export const TYPY = {
  rano: { nazev: 'Ranní espresso', klice: DNY, max: MAX_UVOD },
  vecer: { nazev: 'Večerní šálek čaje', klice: DNY, max: MAX_UVOD },
  uvitani: { nazev: 'Uvítací e-mail', klice: POLE_UVITANI.map((p) => p.klic), max: 600 },
};

export function vychoziText(typ, klic) {
  if (typ === 'rano') return VYCHOZI_RANO;
  if (typ === 'vecer') return VYCHOZI_VECER;
  return POLE_UVITANI.find((p) => p.klic === klic)?.vychozi ?? '';
}

export function vychoziTexty() {
  const o = {};
  for (const [typ, { klice }] of Object.entries(TYPY)) o[typ] = Object.fromEntries(klice.map((k) => [k, vychoziText(typ, k)]));
  return o;
}

// Úprava textu z formuláře: sjednotí konce řádků, max. jeden prázdný řádek, ořízne délku.
export function cistyText(typ, klic, text) {
  const max = POLE_UVITANI.find((p) => p.klic === klic && typ === 'uvitani')?.max ?? TYPY[typ]?.max ?? 600;
  const radek = typ === 'uvitani' && POLE_UVITANI.find((p) => p.klic === klic)?.radek;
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

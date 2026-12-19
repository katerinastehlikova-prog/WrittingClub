// Výzvy ke psaní: jediný zdroj pravdy je data/kalendar-vyzev.json (každý den večerní a ranní výzva).
// Čte z něj web (výzva dne, sekce Výzvy), večerní i ranní e-mail a správa (/sprava/#vyzvy, ukládá commitem).
// Varianty Za závěsem (středy) jsou jen na serveru: functions/_zaves-vyzvy.js + úpravy v KV ZAVES.
// Den, který v kalendáři chybí, dostane výzvu ze záložní rotace (data/vyzvy.json, data/vyzvy-rano.json).
export const KOTVA = { datum: '2026-12-15', text: 'pouliční lampy' };

// Dnešní datum v Praze jako YYYY-MM-DD.
export function datumPraha(d = new Date()) {
  return d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Prague' });
}

const dny = (iso) => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5; };

// Den v týdnu: 0 = neděle … 3 = středa … 6 = sobota.
export const denTydne = (iso) => new Date(dny(iso) * 864e5).getUTCDay();

// Záložní rotace (jen pro dny mimo kalendář): kotva 15. 12. 2026.
export function indexVyzvy(vyzvy, datum = datumPraha()) {
  const n = vyzvy.length;
  let start = vyzvy.findIndex((v) => v.includes(KOTVA.text));
  if (start < 0) start = 0;
  return (((start + dny(datum) - dny(KOTVA.datum)) % n) + n) % n;
}
export function indexRanni(vyzvy, datum = datumPraha()) {
  const n = vyzvy.length;
  return (((dny(datum) - dny(KOTVA.datum)) % n) + n) % n;
}

// Večerní výzva dne. kalendar = { 'YYYY-MM-DD': { vecer, rano } }, zaloha = pole záložních výzev.
export function vyzvaDne(kalendar, zaloha, datum = datumPraha()) {
  return kalendar?.[datum]?.vecer || zaloha[indexVyzvy(zaloha, datum)];
}

// Ranní rozcvička (Ranní espresso).
export function ranniVyzva(kalendar, zaloha, datum = datumPraha()) {
  return kalendar?.[datum]?.rano || zaloha[indexRanni(zaloha, datum)];
}

// ---- Odpověď na výzvu (formulář Poslat text, správa, stránka textu) ----
export const TYPY_VYZEV = { rano: 'ranní', vecer: 'večerní' };
const DATUM = /^\d{4}-\d{2}-\d{2}$/;
export const predchoziDen = (iso) => new Date((dny(iso) - 1) * 864e5).toISOString().slice(0, 10);

// Text výzvy pro den a typ (rano | vecer). Kalendář jen zveřejněné dny, mimo něj záložní rotace (stejně jako web a e-maily).
export function vyzvaPodle(kalendar, zaloha, zalohaRano, datum, typ) {
  if (!DATUM.test(String(datum)) || !TYPY_VYZEV[typ]) return '';
  return typ === 'rano' ? ranniVyzva(kalendar, zalohaRano, datum) : vyzvaDne(kalendar, zaloha, datum);
}

// Výzvy, na které jde odpovědět: dnešní ráno a večer, včerejší ráno a večer (datum v Praze).
export function volbyVyzev(kalendar, zaloha, zalohaRano, dnes = datumPraha()) {
  return [dnes, predchoziDen(dnes)].flatMap((datum) => ['rano', 'vecer'].map((typ) => ({
    datum, typ, hodnota: `${datum}|${typ}`, text: vyzvaPodle(kalendar, zaloha, zalohaRano, datum, typ),
  })));
}

// Hodnota „YYYY-MM-DD|rano“ → { datum, typ }, jinak null.
export function rozeberVolbu(hodnota) {
  const [datum, typ] = String(hodnota || '').split('|');
  return DATUM.test(datum || '') && TYPY_VYZEV[typ] ? { datum, typ } : null;
}

// Jen zveřejněné dny kalendáře (do měsíce YYYY-MM včetně), aby server počítal stejně jako prohlížeč.
export const zverejneneDny = (dnyKalendare, doMesice) =>
  Object.fromEntries(Object.entries(dnyKalendare).filter(([d]) => d.slice(0, 7) <= doMesice));

// Štítek na stránce textu: „Odpověď na výzvu · 19. prosince 2026, ráno“.
const MESICE_2 = ['ledna', 'února', 'března', 'dubna', 'května', 'června', 'července', 'srpna', 'září', 'října', 'listopadu', 'prosince'];
export function popisOdpovedi(datum, typ) {
  const d = DATUM.test(String(datum)) ? `${Number(datum.slice(8, 10))}. ${MESICE_2[Number(datum.slice(5, 7)) - 1]} ${datum.slice(0, 4)}` : '';
  const kdy = typ === 'rano' ? 'ráno' : typ === 'vecer' ? 'večer' : '';
  return ['Odpověď na výzvu', [d, kdy].filter(Boolean).join(', ')].filter(Boolean).join(' · ');
}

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

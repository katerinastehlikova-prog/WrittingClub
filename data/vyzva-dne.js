// Výzva dne: jedna výzva denně podle data v Praze. Sdílí ji web (prohlížeč i build) a večerní e-mail.
// 1) Kalendář (data/kalendar.js): má-li datum vlastní výzvu, platí ta.
// 2) Jinak stará rotace: kotva 15. 12. 2026 = výzva s pouliční lampou, každý den další z data/vyzvy.json, pak znovu od začátku.
// Pozor: přidání výzvy doprostřed vyzvy.json posune rotaci. Nové výzvy do rotace přidávej na konec.
export const KOTVA = { datum: '2026-12-15', text: 'pouliční lampy' };

// Dnešní datum v Praze jako YYYY-MM-DD.
export function datumPraha(d = new Date()) {
  return d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Prague' });
}

const dny = (iso) => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5; };

export function indexVyzvy(vyzvy, datum = datumPraha()) {
  const n = vyzvy.length;
  let start = vyzvy.findIndex((v) => v.includes(KOTVA.text));
  if (start < 0) start = 0;
  return (((start + dny(datum) - dny(KOTVA.datum)) % n) + n) % n;
}

// kalendar = { 'YYYY-MM-DD': 'text' } (nepovinné). Bez něj jen rotace.
export function vyzvaDne(vyzvy, datum = datumPraha(), kalendar = {}) {
  return kalendar[datum] ?? vyzvy[indexVyzvy(vyzvy, datum)];
}

// Den v týdnu (0 = neděle) pro datum YYYY-MM-DD, nezávisle na časovém pásmu.
export function denTydne(datum) {
  return new Date(dny(datum) * 864e5).getUTCDay();
}

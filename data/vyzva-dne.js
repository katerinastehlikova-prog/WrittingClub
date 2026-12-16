// Výzva dne: jedna výzva denně, rotace podle data v Praze. Sdílí ji web (prohlížeč i build) a večerní e-mail.
// Kotva: 15. 12. 2026 = výzva s pouliční lampou. Každý další den další výzva v pořadí z data/vyzvy.json, pak znovu od začátku.
// Pozor: přidání výzvy doprostřed seznamu posune rotaci. Nové výzvy přidávej na konec.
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

export function vyzvaDne(vyzvy, datum = datumPraha()) {
  return vyzvy[indexVyzvy(vyzvy, datum)];
}

// Ranní espresso: vlastní sada krátkých rozcviček (data/vyzvy-rano.json), rotace od stejné kotvy (15. 12. 2026 = první).
// Nové rozcvičky přidávej na konec, jinak se rotace posune.
export function ranniVyzva(vyzvy, datum = datumPraha()) {
  const n = vyzvy.length;
  return vyzvy[(((dny(datum) - dny(KOTVA.datum)) % n) + n) % n];
}

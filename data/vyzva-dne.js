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

// Sváteční výzvy: platí jen v daný den a mají přednost před rotací (rotace se neposouvá).
// Výzvy 16.–31. 12. 2026 napsané nově (pozitivní, drzé, krátké). Přebíjí rotaci jen ve svůj den.
export const SVATKY = {
  vecer: {
    '2026-12-16': 'Postava poruší jedno pravidlo. Svět se tím zlepší.',
    '2026-12-17': 'Babička zakládá punkovou kapelu. První zkouška.',
    '2026-12-18': 'Napiš manifest proti nudě. Nejvýš deset bodů.',
    '2026-12-19': 'Někdo poprvé řekne šéfovi ne. A nic se nezřítí.',
    '2026-12-20': 'Sousedi si vánočními světýlky blikají vzkazy. Co si píšou?',
    '2026-12-21': 'Nejdelší noc roku. Prospat ji je zbabělost.',
    '2026-12-22': 'Úřad pro splněná přání má otevřeno jen dnes. Fronta je dlouhá.',
    '2026-12-23': 'Dopis Ježíškovi bez jediné skromné věty.',
    '2026-12-24': 'Štědrý večer. Někdo u stolu konečně řekne, co si myslí. Všichni zatleskají.',
    '2026-12-25': 'Dárek, který tě úplně zaskočil. V dobrém.',
    '2026-12-26': 'Den po Vánocích. Útěk od stolu, než přinesou další cukroví.',
    '2026-12-27': 'Postava poprvé nahlas řekne, co chce. A dostane to.',
    '2026-12-28': 'Nejdrzejší dobrý skutek, jaký vymyslíš.',
    '2026-12-29': 'Kočka vede domácnost. Lidi jsou na zkušební době.',
    '2026-12-30': 'Předsevzetí, které porušíš schválně. A s radostí.',
    '2026-12-31': 'Silvestr. Deset minut do půlnoci a ještě jedna odvážná věc.',
  },
  rano: {
    '2026-12-16': 'Napiš, co dnes uděláš jinak, než se od tebe čeká.',
    '2026-12-17': 'Popiš svoje ranní kafe jako superhrdinu.',
    '2026-12-18': 'Tři slova, která dnes zakážeš. A čím je nahradíš.',
    '2026-12-19': 'Napiš pochvalu sama sobě. Bez skromnosti.',
    '2026-12-20': 'Vánoční úklid? Napiš, co necháš schválně ležet.',
    '2026-12-21': 'Nejkratší den roku. Napiš, co stihneš i tak.',
    '2026-12-22': 'Popiš cestu do práce jako výpravu za pokladem.',
    '2026-12-23': 'Seznam věcí, na které letos kašleš. A je ti líp.',
    '2026-12-24': 'Štědré ráno. Napiš, co by sis k Vánocům přála doopravdy.',
    '2026-12-25': 'Popiš vánoční stromek jako rockovou hvězdu.',
    '2026-12-26': 'Recenze včerejší večeře. Pět hvězd, nebo žádná.',
    '2026-12-27': 'Jedna věta, kterou by ses bála říct nahlas. Napiš ji.',
    '2026-12-28': 'Inzerát: Hledám dobrodružství, nejpozději do pátku.',
    '2026-12-29': 'Popiš ranní ulici jen zvuky.',
    '2026-12-30': 'Co sis letos dovolila poprvé?',
    '2026-12-31': 'Poslední ráno roku. Tři věty, které tu necháš.',
  },
};

export function vyzvaDne(vyzvy, datum = datumPraha()) {
  return SVATKY.vecer[datum] ?? vyzvy[indexVyzvy(vyzvy, datum)];
}

// Ranní espresso: vlastní sada krátkých rozcviček (data/vyzvy-rano.json), rotace od stejné kotvy (15. 12. 2026 = první).
// Nové rozcvičky přidávej na konec, jinak se rotace posune.
export function ranniVyzva(vyzvy, datum = datumPraha()) {
  if (SVATKY.rano[datum]) return SVATKY.rano[datum];
  const n = vyzvy.length;
  return vyzvy[(((dny(datum) - dny(KOTVA.datum)) % n) + n) % n];
}

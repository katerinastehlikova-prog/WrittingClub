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
// Výzvy 16.–31. 12. 2026 napsané nově (fikce, pozitivní, drzé, krátké). Přebíjí rotaci jen ve svůj den.
export const SVATKY = {
  vecer: {
    '2026-12-16': 'Čarodějka odmítne zachránit království. Má lepší plán.',
    '2026-12-17': 'Babička zakládá punkovou kapelu. První zkouška.',
    '2026-12-18': 'Detektivka, kde se pachatel chce nechat chytit. Jenže ho nikdo nehledá.',
    '2026-12-19': 'Robot dostane výpověď a založí odbory.',
    '2026-12-20': 'Sousedi si vánočními světýlky blikají vzkazy. Co si píšou?',
    '2026-12-21': 'Nejdelší noc roku. Hvězdy stávkují a někdo musí svítit za ně.',
    '2026-12-22': 'Úřad pro splněná přání má otevřeno jen dnes. Fronta je dlouhá.',
    '2026-12-23': 'Ježíškova pošta. Jeden dopis je tak drzý, že se mu nedá odolat.',
    '2026-12-24': 'Štědrý večer. Někdo u stolu konečně řekne, co si myslí. Všichni zatleskají.',
    '2026-12-25': 'Dárek pod stromkem otevře portál. Rodina ho chce reklamovat.',
    '2026-12-26': 'Den po Vánocích. Tři sourozenci plánují útěk od stolu jako bankovní loupež.',
    '2026-12-27': 'Postava poprvé nahlas řekne, co chce. A dostane to.',
    '2026-12-28': 'Někdo po městě tajně dělá dobré skutky. Policie po něm pátrá.',
    '2026-12-29': 'Kočka vede domácnost. Lidi jsou na zkušební době.',
    '2026-12-30': 'Vesmírná stanice slaví Nový rok podle šesti kalendářů. Hádka začíná.',
    '2026-12-31': 'Silvestr. Deset minut do půlnoci a hrdinka stihne ještě jednu šílenost.',
  },
  rano: {
    '2026-12-16': 'Jedna věta: drak si stěžuje na zákaznické lince.',
    '2026-12-17': 'Ranní kafe jako superhrdina. Jaká je jeho slabina?',
    '2026-12-18': 'Tři věty: detektiv se probudí a jeho klobouk je pryč.',
    '2026-12-19': 'Dialog dvou ponožek po praní. Třetí chybí.',
    '2026-12-20': 'První věta románu o sněhulákovi s velkými ambicemi.',
    '2026-12-21': 'Nejkratší den roku. Postava ho celý prožije v pěti větách.',
    '2026-12-22': 'Popiš ulici očima mimozemšťana na první výpravě.',
    '2026-12-23': 'Inzerát: Čarodějnice hledá učně. Jaké má podmínky?',
    '2026-12-24': 'Štědré ráno. Kapr ve vaně plánuje útěk.',
    '2026-12-25': 'Rozhovor s vánočním stromkem, který se cítí jako rocková hvězda.',
    '2026-12-26': 'Skřítek píše recenzi na Santovu dílnu. Pět hvězd, nebo žádná.',
    '2026-12-27': 'Postava najde v kapse lístek, který tam nedala. Co na něm stojí?',
    '2026-12-28': 'Inzerát: Rytíř hledá dobrodružství, nejpozději do pátku.',
    '2026-12-29': 'Ranní ulice jen zvuky. Jeden z nich do ní nepatří.',
    '2026-12-30': 'Poslední zápis cestovatele v čase. Jen tři věty.',
    '2026-12-31': 'Poslední ráno roku. Postava zakope časovou schránku. Co do ní dá?',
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

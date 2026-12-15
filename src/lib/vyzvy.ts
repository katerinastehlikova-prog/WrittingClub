import vyzvy from '../../data/vyzvy.json';

export interface Vyzva { text: string; slug: string; cislo: number; }

function slug(s: string): string {
  const cisty = s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return cisty.split('-').slice(0, 8).join('-') || 'vyzva';
}

// Slug z textu výzvy. Když se dva shodují, dostane druhý číslo.
export function vsechnyVyzvy(): Vyzva[] {
  const pouzite = new Set<string>();
  return (vyzvy as string[]).map((text, i) => {
    let s = slug(text);
    if (pouzite.has(s)) s = `${s}-${i + 1}`;
    pouzite.add(s);
    return { text, slug: s, cislo: i + 1 };
  });
}

// Krátké tipy, jak začít. Střídají se podle pořadí výzvy.
export const TIPY = [
  'Nastav si časovač na deset minut a piš bez zastavování. Neopravuj, nemaž. Upravovat můžeš zítra.',
  'Začni uprostřed děje. Čtenář nepotřebuje vědět, jak se postava ráno probudila.',
  'Zapoj smysly: co postava slyší, cítí, čeho se dotýká? Jedna vůně řekne víc než odstavec popisu.',
  'Napiš první větu, která tě samotnou překvapí. Zbytek se k ní přidá.',
  'Dej postavě jedno přání a jednu překážku. Příběh vznikne mezi nimi.',
  'Zkus to krátce: mikropovídka do 300 slov. Co vynecháš, je stejně důležité jako to, co napíšeš.',
];

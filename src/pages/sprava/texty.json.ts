// Seznam publikovaných i skrytých veřejných textů pro záložku Publikované ve správě. Vzniká při buildu,
// leží pod /sprava/, takže ji chrání heslo správy (middleware). Aktuální stav (co je kde) bere správa živě z GitHubu.
import type { APIRoute } from 'astro';
import { getCollection, type CollectionEntry } from 'astro:content';

type Zaznam = CollectionEntry<'texty'> | CollectionEntry<'skryte'>;
const radek = (t: Zaznam, stav: 'verejny' | 'skryty') => ({
  id: t.id, stav, nazev: t.data.nazev, autor: t.data.autor, zanr: t.data.zanr, forma: t.data.forma,
  datum: t.data.datum.getTime(), serie: t.data.serie || '', dil: t.data.dil ?? null,
  vyzva: t.data.vyzva || '', vyzvaDatum: t.data.vyzvaDatum || '', vyzvaTyp: t.data.vyzvaTyp || '',
  slov: ((t.body ?? '').match(/\S+/g) || []).length,
});

export const GET: APIRoute = async () => {
  const seznam = [
    ...(await getCollection('texty')).map((t) => radek(t, 'verejny')),
    ...(await getCollection('skryte')).map((t) => radek(t, 'skryty')),
  ];
  return new Response(JSON.stringify(seznam), { headers: { 'Content-Type': 'application/json' } });
};

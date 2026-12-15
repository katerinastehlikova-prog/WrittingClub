// Statistika autorů veřejných textů pro přehled členů ve správě. Vzniká při buildu,
// leží pod /sprava/, takže ji chrání heslo správy (middleware).
import type { APIRoute } from 'astro';
import { verejneTexty } from '../../lib/texty';
import { autori } from '../../lib/autori';

export const GET: APIRoute = async () => {
  const seznam = (await autori(await verejneTexty())).map((a) => ({
    klic: a.klic, jmeno: a.jmeno, slov: a.slov, vyzev: a.vyzev,
    posledni: a.posledni.getTime(), texty: a.texty.map((t) => t.id),
  }));
  return new Response(JSON.stringify(seznam), { headers: { 'Content-Type': 'application/json' } });
};

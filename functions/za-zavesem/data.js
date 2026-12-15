import { nactiIndex, klicSerie } from '../_lib.js';

// /za-zavesem/data          → seznam vydaných textů (bez těla)
// /za-zavesem/data?id=<id>  → jeden text + díly jeho série
// Chráněno middlewarem (heslo členů).
export async function onRequestGet({ request, env }) {
  if (!env.ZAVES) return Response.json({ chyba: 'Chybí KV úložiště ZAVES.' }, { status: 503 });
  const id = new URL(request.url).searchParams.get('id');
  const index = await nactiIndex(env);
  if (!id) return Response.json(index);

  const text = JSON.parse((await env.ZAVES.get(`text:${id}`)) || 'null');
  if (!text) return Response.json({ chyba: 'Text nenalezen.' }, { status: 404 });
  delete text.email;
  let dily = [];
  if (text.serie) {
    const k = klicSerie(text.serie);
    dily = index.filter((t) => t.serie && klicSerie(t.serie) === k)
      .sort((a, b) => (a.dil ?? Infinity) - (b.dil ?? Infinity) || a.vydano - b.vydano)
      .map((t) => ({ id: t.id, nazev: t.nazev }));
  }
  return Response.json({ text, dily });
}

import { FREKVENCE, klicClena, clenPodleTokenu, seznamClenu } from '../_lib.js';

// GET ?t=<token>  → stav odběru člena (pro stránku /odber/)
// GET ?klic=<EMAIL_KLIC> → aktivní členové pro večerní e-mail
// POST {t, akce: 'denne' | 'tydne' | 'odhlasit'}
export async function onRequestGet({ request, env }) {
  if (!env.PISU) return Response.json({ chyba: 'Chybí KV úložiště PISU.' }, { status: 503 });
  const url = new URL(request.url);
  const klic = url.searchParams.get('klic');
  if (klic) {
    if (!env.EMAIL_KLIC || klic !== env.EMAIL_KLIC) return new Response('Nepovoleno', { status: 403 });
    const aktivni = (await seznamClenu(env)).filter((c) => c.stav === 'aktivni')
      .map(({ email, jmeno, frekvence, token }) => ({ email, jmeno, frekvence, token }));
    return Response.json(aktivni, { headers: { 'Cache-Control': 'no-store' } });
  }
  const c = await clenPodleTokenu(env, url.searchParams.get('t'));
  if (!c) return Response.json({ chyba: 'Odkaz neplatí.' }, { status: 404 });
  return Response.json({ jmeno: c.jmeno, frekvence: c.frekvence, stav: c.stav }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function onRequestPost({ request, env }) {
  if (!env.PISU) return Response.json({ chyba: 'Chybí KV úložiště PISU.' }, { status: 503 });
  const { t, akce } = await request.json().catch(() => ({}));
  const c = await clenPodleTokenu(env, t);
  if (!c) return Response.json({ chyba: 'Odkaz neplatí.' }, { status: 404 });
  if (akce === 'odhlasit') {
    await env.PISU.delete(klicClena(c.email));
    await env.PISU.delete(`token:${c.token}`);
    return Response.json({ ok: true, stav: 'odhlasen' });
  }
  if (!FREKVENCE.includes(akce)) return Response.json({ chyba: 'Neznámá volba.' }, { status: 400 });
  c.frekvence = akce;
  await env.PISU.put(klicClena(c.email), JSON.stringify(c));
  return Response.json({ ok: true, frekvence: c.frekvence });
}

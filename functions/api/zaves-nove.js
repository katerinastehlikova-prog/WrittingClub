import { nactiIndex } from '../_lib.js';

// Pro večerní e-mail: kolik textů Za závěsem vyšlo za 24 h. Jen počet, žádné názvy ani text.
export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  if (!env.EMAIL_KLIC || url.searchParams.get('klic') !== env.EMAIL_KLIC) {
    return new Response('Nepovoleno', { status: 403 });
  }
  if (!env.ZAVES) return Response.json({ nove: 0 });
  const ted = Date.now();
  const nove = (await nactiIndex(env)).filter((t) => ted - t.vydano < 24 * 60 * 60 * 1000).length;
  return Response.json({ nove }, { headers: { 'Cache-Control': 'no-store' } });
}

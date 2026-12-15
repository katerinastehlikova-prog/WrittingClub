import { nactiIndex } from '../_lib.js';

// Pro večerní e-mail: kolik textů Za závěsem vyšlo za posledních N hodin (výchozí 24). Jen počet, žádné názvy ani text.
export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  if (!env.EMAIL_KLIC || url.searchParams.get('klic') !== env.EMAIL_KLIC) {
    return new Response('Nepovoleno', { status: 403 });
  }
  if (!env.ZAVES) return Response.json({ nove: 0 });
  const ted = Date.now();
  const hodin = Math.min(168, Math.max(1, Number(url.searchParams.get('hodin')) || 24));
  const nove = (await nactiIndex(env)).filter((t) => ted - t.vydano < hodin * 60 * 60 * 1000).length;
  return Response.json({ nove }, { headers: { 'Cache-Control': 'no-store' } });
}

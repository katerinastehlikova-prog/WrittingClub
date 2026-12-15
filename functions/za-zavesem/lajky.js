import { pocty, lajkuj } from '../_lajky.js';

// Lajky textů Za závěsem. Leží v KV ZAVES, chráněno heslem (middleware), mimo veřejné API.
export async function onRequestGet({ request, env }) {
  if (!env.ZAVES) return Response.json({}, { status: 503 });
  return pocty(env.ZAVES, request);
}

export async function onRequestPost({ request, env }) {
  if (!env.ZAVES) return Response.json({ chyba: 'Chybí KV úložiště ZAVES.' }, { status: 503 });
  return lajkuj(env.ZAVES, request, env, async (id) => Boolean(await env.ZAVES.get(`text:${id}`)));
}

import { pocty, lajkuj } from '../_lajky.js';

// Lajky veřejných textů (/texty/<id>/). Počty v KV PISU.
// Text musí existovat jako statická stránka, jinak lajk nepřijmeme.
export async function onRequestGet({ request, env }) {
  if (!env.PISU) return Response.json({}, { status: 503 });
  return pocty(env.PISU, request);
}

export async function onRequestPost({ request, env }) {
  if (!env.PISU) return Response.json({ chyba: 'Chybí KV úložiště PISU.' }, { status: 503 });
  const existuje = async (id) => {
    if (!env.ASSETS) return false;
    const r = await env.ASSETS.fetch(new URL(`/texty/${id}/`, request.url));
    return r.status === 200;
  };
  return lajkuj(env.PISU, request, env, existuje);
}

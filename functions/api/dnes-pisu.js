import { presmeruj } from '../_lib.js';

const DEN = 24 * 60 * 60 * 1000;

function pragDatum(d = new Date()) {
  return d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Prague' }); // YYYY-MM-DD
}

// Člen se přihlásí „dnes píšu“. Uloží se do KV pod dnešním datem.
export async function onRequestPost({ request, env }) {
  if (!env.PISU) return new Response('Chybí KV úložiště PISU.', { status: 503 });
  const f = await request.formData();
  if (f.get('web')) return presmeruj('/dnes-pisu/?ok=1');
  const jmeno = String(f.get('jmeno') || '').trim().slice(0, 60);
  const co = String(f.get('co') || '').trim().slice(0, 140);
  if (!jmeno) return presmeruj('/dnes-pisu/?chyba=1');

  const klic = `pisu:${pragDatum()}`;
  const seznam = JSON.parse((await env.PISU.get(klic)) || '[]');
  const i = seznam.findIndex((z) => z.jmeno.toLowerCase() === jmeno.toLowerCase());
  const zaznam = { jmeno, co, cas: Date.now() };
  if (i >= 0) seznam[i] = zaznam; else seznam.push(zaznam);
  await env.PISU.put(klic, JSON.stringify(seznam), { expirationTtl: 60 * 60 * 24 * 7 });
  return presmeruj('/dnes-pisu/?ok=1');
}

// Seznam za posledních N hodin (výchozí 24, max 168) pro e-mail (chráněno klíčem).
export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  if (!env.EMAIL_KLIC || url.searchParams.get('klic') !== env.EMAIL_KLIC) {
    return new Response('Nepovoleno', { status: 403 });
  }
  const ted = Date.now();
  const hodin = Math.min(168, Math.max(1, Number(url.searchParams.get('hodin')) || 24));
  const okno = hodin * 60 * 60 * 1000;
  const dny = new Set();
  for (let t = ted - okno; t <= ted + DEN; t += DEN) dny.add(pragDatum(new Date(Math.min(t, ted))));
  const vse = [];
  for (const d of dny) vse.push(...JSON.parse((await env.PISU.get(`pisu:${d}`)) || '[]'));
  const posledni = vse.filter((z) => ted - z.cas < okno).sort((a, b) => a.cas - b.cas);
  return Response.json(posledni, { headers: { 'Cache-Control': 'no-store' } });
}

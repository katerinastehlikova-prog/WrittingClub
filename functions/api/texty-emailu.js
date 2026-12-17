import { textyEmailu } from '../_texty-emailu.js';

// Texty ranního a večerního e-mailu pro skripty v GitHub Actions (scripts/email-spolecne.mjs).
// GET ?klic=<EMAIL_KLIC> → { rano: { po…ne }, vecer: { po…ne }, uvitani: {…} }
export async function onRequestGet({ request, env }) {
  const klic = new URL(request.url).searchParams.get('klic');
  if (!env.EMAIL_KLIC || klic !== env.EMAIL_KLIC) return new Response('Nepovoleno', { status: 403 });
  return Response.json(await textyEmailu(env), { headers: { 'Cache-Control': 'no-store' } });
}

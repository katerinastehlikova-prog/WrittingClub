import { klicClena, seznamClenu, FREKVENCE } from '../_lib.js';

// Evidence registrací a členů. Chráněno middlewarem (SPRAVA_HESLO).
export async function onRequestGet({ env }) {
  if (!env.PISU) return Response.json({ chyba: 'Chybí KV úložiště PISU.' }, { status: 503 });
  const clenove = (await seznamClenu(env)).map(({ token, ...c }) => c);
  return Response.json(clenove);
}

// {akce: 'schvalit' | 'zamitnout' | 'odebrat' | 'pozastavit' | 'obnovit' | 'denne' | 'tydne', email}
// Pozastavený člen zůstává v evidenci, ale večerní e-mail mu nechodí (odber posílá jen stav 'aktivni').
export async function onRequestPost({ request, env }) {
  if (!env.PISU) return Response.json({ chyba: 'Chybí KV úložiště PISU.' }, { status: 503 });
  const { akce, email } = await request.json().catch(() => ({}));
  const raw = email && (await env.PISU.get(klicClena(email)));
  if (!raw) return Response.json({ chyba: 'Člen nenalezen.' }, { status: 404 });
  const c = JSON.parse(raw);
  if (akce === 'schvalit') {
    c.stav = 'aktivni';
    c.schvaleno = Date.now();
    await env.PISU.put(klicClena(email), JSON.stringify(c));
    return Response.json({ ok: true });
  }
  if (akce === 'pozastavit' || akce === 'obnovit') {
    if (c.stav === 'ceka') return Response.json({ chyba: 'Člena nejdřív schval.' }, { status: 400 });
    c.stav = akce === 'pozastavit' ? 'pozastaveno' : 'aktivni';
    await env.PISU.put(klicClena(email), JSON.stringify(c));
    return Response.json({ ok: true, stav: c.stav });
  }
  if (FREKVENCE.includes(akce)) {
    c.frekvence = akce;
    await env.PISU.put(klicClena(email), JSON.stringify(c));
    return Response.json({ ok: true, frekvence: c.frekvence });
  }
  if (akce === 'zamitnout' || akce === 'odebrat') {
    await env.PISU.delete(klicClena(email));
    await env.PISU.delete(`token:${c.token}`);
    return Response.json({ ok: true });
  }
  return Response.json({ chyba: 'Neznámá akce.' }, { status: 400 });
}

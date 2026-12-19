import { nactiIndex, ulozIndex, bezTela } from '../_lib.js';

// Správa textů Za závěsem. Chráněno middlewarem (SPRAVA_HESLO).
// GET  → { cekajici: [...s textem], vydane: [...bez textu] }
// POST → akce: schvalit (volitelně s upraveným textem), zamitnout, stahnout
export async function onRequestGet({ env }) {
  if (!env.ZAVES) return Response.json({ chyba: 'Chybí KV úložiště ZAVES.' }, { status: 503 });
  const klice = await env.ZAVES.list({ prefix: 'cekajici:' });
  const cekajici = [];
  for (const k of klice.keys) {
    const t = await env.ZAVES.get(k.name);
    if (t) cekajici.push(JSON.parse(t));
  }
  cekajici.sort((a, b) => a.prijato - b.prijato);
  return Response.json({ cekajici, vydane: await nactiIndex(env) });
}

export async function onRequestPost({ request, env }) {
  if (!env.ZAVES) return Response.json({ chyba: 'Chybí KV úložiště ZAVES.' }, { status: 503 });
  const { akce, id, text: upraveny } = await request.json();
  if (!id || typeof id !== 'string') return Response.json({ chyba: 'Chybí id.' }, { status: 400 });

  if (akce === 'schvalit') {
    const ok = await schvalitZaves(env, id, upraveny);
    return ok ? Response.json({ ok: true }) : Response.json({ chyba: 'Text už ve frontě není.' }, { status: 404 });
  }
  if (akce === 'zamitnout') {
    await env.ZAVES.delete(`cekajici:${id}`);
    return Response.json({ ok: true });
  }
  if (akce === 'stahnout') {
    await env.ZAVES.delete(`text:${id}`);
    await env.ZAVES.delete(`lajk:${id}`);
    await ulozIndex(env, (await nactiIndex(env)).filter((x) => x.id !== id));
    return Response.json({ ok: true });
  }
  return Response.json({ chyba: 'Neznámá akce.' }, { status: 400 });
}

// Vydá čekající text Za závěsem (volitelně s upraveným tělem a názvem). Vrací uložený záznam, nebo null.
// novaVyzva: undefined = beze změny, null = odebrat, { vyzva, vyzvaDatum, vyzvaTyp } = nastavit.
export async function schvalitZaves(env, id, upraveny, novyNazev, novaVyzva) {
  const t = JSON.parse((await env.ZAVES.get(`cekajici:${id}`)) || 'null');
  if (!t) return null;
  if (typeof upraveny === 'string' && upraveny.trim()) {
    t.text = upraveny.replace(/\r\n/g, '\n').trim().slice(0, 300000);
    t.slov = (t.text.match(/\S+/g) || []).length;
  }
  if (typeof novyNazev === 'string' && novyNazev.trim()) t.nazev = novyNazev.replace(/\s+/g, ' ').trim().slice(0, 120);
  if (novaVyzva !== undefined) {
    delete t.vyzva; delete t.vyzvaDatum; delete t.vyzvaTyp;
    Object.assign(t, novaVyzva || {}, { vyzvaDne: Boolean(novaVyzva) });
  }
  t.vydano = Date.now();
  const verejny = { ...t };
  delete verejny.email; // e-mail autora se nikde nezveřejňuje
  await env.ZAVES.put(`text:${id}`, JSON.stringify(verejny));
  const index = (await nactiIndex(env)).filter((x) => x.id !== id);
  index.push(bezTela(verejny));
  await ulozIndex(env, index);
  await env.ZAVES.delete(`cekajici:${id}`);
  return t;
}

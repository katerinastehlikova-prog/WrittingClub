import { klicClena, seznamClenu, FREKVENCE, smazClena, presmeruj } from '../_lib.js';
import { nastaveniUvitani, posliUvitani } from './uvitani.js';

// Evidence registrací a členů. Chráněno middlewarem (SPRAVA_HESLO).
export async function onRequestGet({ env }) {
  if (!env.PISU) return Response.json({ chyba: 'Chybí KV úložiště PISU.' }, { status: 503 });
  const clenove = (await seznamClenu(env)).map(({ token, ...c }) => c);
  return Response.json(clenove);
}

// {akce: 'schvalit' | 'zamitnout' | 'odebrat' | 'pozastavit' | 'obnovit' | 'rano' | 'denne' | 'obe' | 'tydne', email}
// Pozastavený člen zůstává v evidenci, ale večerní e-mail mu nechodí (odber posílá jen stav 'aktivni').
export async function onRequestPost({ request, env }) {
  // Záložní cesta: obyčejný formulář (když prohlížeč fetch nepustí). Po akci zpět do správy s výsledkem v adrese.
  if (!(request.headers.get('Content-Type') || '').includes('json')) {
    const f = await request.formData().catch(() => null);
    const email = String(f?.get('email') || '');
    const jmeno = email && JSON.parse((env.PISU && (await env.PISU.get(klicClena(email)))) || '{}').jmeno;
    const r = await provedAkci(env, String(f?.get('akce') || ''), email, request);
    const d = await r.json();
    const q = new URLSearchParams(d.ok ? { clen: String(f.get('akce')), kdo: jmeno || email, ...(d.uvitani ? { uvitani: d.uvitani } : {}), ...(d.uvitaniDuvod ? { duvod: d.uvitaniDuvod } : {}) } : { clen: 'chyba', kdo: jmeno || email, proc: d.chyba || String(r.status) });
    return presmeruj(`/sprava/?${q}#lide`);
  }
  const { akce, email } = await request.json().catch(() => ({}));
  return provedAkci(env, akce, email, request);
}

async function provedAkci(env, akce, email, request) {
  if (!env.PISU) return Response.json({ chyba: 'Chybí KV úložiště PISU.' }, { status: 503 });
  const raw = email && (await env.PISU.get(klicClena(email)));
  if (!raw) return Response.json({ chyba: 'Člen nenalezen.' }, { status: 404 });
  const c = JSON.parse(raw);
  // Vracíme nový stav člena (bez tokenu), aby ho správa hned ukázala. Cloudflare KV může
  // pár desítek sekund po zápisu ještě vracet starou hodnotu, takže znovunačtení nestačí.
  const vystup = (extra = {}) => { const { token, ...bezTokenu } = c; return Response.json({ ok: true, clen: bezTokenu, ...extra }); };
  if (akce === 'schvalit') {
    if (c.stav === 'aktivni') return vystup();
    const novy = c.stav === 'ceka';
    c.stav = 'aktivni';
    c.schvaleno = Date.now();
    await env.PISU.put(klicClena(email), JSON.stringify(c));
    // Uvítací e-mail hned po schválení (ve správě jde vypnout). Chyba e-mailu schválení nevrací zpět.
    let uvitani = novy ? 'vypnuto-ve-sprave' : '';
    const info = {};
    if (novy && !c.uvitano && (await nastaveniUvitani(env)).zapnuto) {
      uvitani = await posliUvitani(env, c, request, info).catch((e) => { console.error('Uvítání', e); return 'chyba'; });
    }
    return vystup(uvitani ? { uvitani, ...(info.duvod ? { uvitaniDuvod: info.duvod } : {}) } : {});
  }
  if (akce === 'pozastavit' || akce === 'obnovit') {
    if (c.stav === 'ceka') return Response.json({ chyba: 'Člena nejdřív schval.' }, { status: 400 });
    c.stav = akce === 'pozastavit' ? 'pozastaveno' : 'aktivni';
    await env.PISU.put(klicClena(email), JSON.stringify(c));
    return vystup({ stav: c.stav });
  }
  if (FREKVENCE.includes(akce)) {
    c.frekvence = akce;
    await env.PISU.put(klicClena(email), JSON.stringify(c));
    return vystup({ frekvence: c.frekvence });
  }
  if (akce === 'zamitnout' || akce === 'odebrat') {
    await smazClena(env, c);
    return Response.json({ ok: true, smazano: true });
  }
  return Response.json({ chyba: 'Neznámá akce.' }, { status: 400 });
}

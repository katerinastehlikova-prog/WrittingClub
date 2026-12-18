import { klicClena, zajistiKod } from '../_lib.js';
import { posliEmail, emailZapnuty } from '../_email.js';
import { uvitaciEmail } from '../../src/lib/uvitani.js';
import { textyEmailu } from '../_texty-emailu.js';

// Uvítací e-mail novým členům. Chráněno middlewarem (SPRAVA_HESLO).
// Odchází sám po schválení člena (functions/sprava/clenove.js), pokud ho kurátorka ve správě nevypnula.
//
// GET  /sprava/uvitani                    → { nastaveni, resend }
// GET  /sprava/uvitani?nahled=1[&email=]  → HTML náhled (bez e-mailu na ukázkové člence)
// POST /sprava/uvitani { akce: 'nastaveni', zapnuto, heslo }  → uloží nastavení
// POST /sprava/uvitani { akce: 'poslat', email }              → pošle (znovu) jednomu členovi

const KLIC = 'nastaveni:uvitani';
export const VYCHOZI = { zapnuto: true, heslo: true };

export async function nastaveniUvitani(env) {
  try { return { ...VYCHOZI, ...JSON.parse((await env.PISU?.get(KLIC)) || '{}') }; } catch { return { ...VYCHOZI }; }
}

const adresaWebu = (env, request) => (env.SITE_URL || (request ? new URL(request.url).origin : '')).replace(/\/$/, '');

// texty = texty uvítání ze správy (/sprava/#emaily), bez nich výchozí.
export function sestavUvitani(env, web, clen, nastaveni, texty) {
  return uvitaciEmail({
    web,
    jmeno: clen.jmeno,
    frekvence: clen.frekvence,
    odberUrl: clen.token ? `${web}/odber/?t=${clen.token}` : '',
    muzaUrl: clen.kod ? `${web}/pridej-se/?muza=${clen.kod}` : '',
    heslo: nastaveni.heslo ? env.ZAVES_HESLO || '' : '',
    texty,
  });
}

// Pošle uvítání a poznamená si ho u člena (clen.uvitano). → stav z posliEmail ('odeslano', 'vypnuto', 'limit', 'chyba'…)
export async function posliUvitani(env, clen, request, info = {}) {
  const web = adresaWebu(env, request);
  if (!web) return 'bez-webu';
  await zajistiKod(env, clen);
  const e = sestavUvitani(env, web, clen, await nastaveniUvitani(env), (await textyEmailu(env)).uvitani);
  const stav = await posliEmail(env, { komu: clen.email, predmet: e.predmet, text: e.text, html: e.html }, info);
  if (stav === 'odeslano') {
    clen.uvitano = Date.now();
    await env.PISU.put(klicClena(clen.email), JSON.stringify(clen));
  }
  return stav;
}

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const nastaveni = await nastaveniUvitani(env);
  if (url.searchParams.get('nahled')) {
    const email = url.searchParams.get('email');
    const raw = email && env.PISU ? await env.PISU.get(klicClena(email)) : null;
    const clen = raw ? JSON.parse(raw) : { jmeno: 'Eva', frekvence: 'denne', token: 'ukazka-odkazu-na-odber', kod: 'ukazka' };
    const web = adresaWebu(env, request);
    const e = sestavUvitani(env, web, clen, nastaveni, (await textyEmailu(env)).uvitani);
    // Jen náhled: nic se neposílá ani neukládá
    return new Response(e.html.replace('<head>', `<head><title>${e.predmet.replace(/[<&]/g, '')}</title>`), {
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' },
    });
  }
  return Response.json({ nastaveni, resend: emailZapnuty(env), heslo: Boolean(env.ZAVES_HESLO) }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function onRequestPost({ request, env }) {
  if (!env.PISU) return Response.json({ chyba: 'Chybí KV úložiště PISU.' }, { status: 503 });
  const d = await request.json().catch(() => ({}));
  if (d.akce === 'nastaveni') {
    const nove = { zapnuto: Boolean(d.zapnuto), heslo: Boolean(d.heslo) };
    await env.PISU.put(KLIC, JSON.stringify(nove));
    return Response.json({ ok: true, nastaveni: nove });
  }
  if (d.akce === 'poslat') {
    const raw = d.email && (await env.PISU.get(klicClena(d.email)));
    if (!raw) return Response.json({ chyba: 'Člen nenalezen.' }, { status: 404 });
    const c = JSON.parse(raw);
    if (c.stav === 'ceka') return Response.json({ chyba: 'Člena nejdřív schval.' }, { status: 400 });
    const info = {};
    const stav = await posliUvitani(env, c, request, info);
    const { token, ...bezTokenu } = c;
    const chyba = stav === 'odeslano' ? '' : `${CHYBY[stav] || stav}${info.duvod ? ` ${info.duvod}` : ''}`;
    return Response.json({ ok: stav === 'odeslano', uvitani: stav, clen: bezTokenu, ...(chyba ? { chyba } : {}) });
  }
  return Response.json({ chyba: 'Neznámá akce.' }, { status: 400 });
}

export const CHYBY = {
  vypnuto: 'E-maily nejsou zapnuté (chybí Resend).',
  limit: 'Dnešní limit e-mailů je vyčerpaný, zkus to zítra.',
  chyba: 'E-mail neodešel (chyba Resendu).',
  'bez-emailu': 'Člen nemá platný e-mail.',
  'bez-webu': 'Chybí adresa webu (SITE_URL).',
};

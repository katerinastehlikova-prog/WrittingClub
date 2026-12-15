import { COOKIE, otisk, cookie, presmeruj, jeSprava } from './_lib.js';

function soukrome(odpoved) {
  const kopie = new Response(odpoved.body, odpoved);
  kopie.headers.set('Cache-Control', 'private, no-store');
  kopie.headers.set('X-Robots-Tag', 'noindex');
  return kopie;
}

// Chrání /za-zavesem/ (heslo členů) a /sprava/ (heslo Kateřiny). Bez platné cookie se obsah vůbec neodešle.
export async function onRequest(context) {
  const { request, env, next } = context;
  const url = new URL(request.url);

  if (url.pathname === '/sprava' || url.pathname.startsWith('/sprava/')) {
    if (!env.SPRAVA_HESLO) return new Response('Heslo správy není nastavené (SPRAVA_HESLO).', { status: 503 });
    if (await jeSprava(request, env)) return soukrome(await next());
    return presmeruj('/sprava-vstup/');
  }

  if (!url.pathname.startsWith('/za-zavesem')) return next();

  if (!env.ZAVES_HESLO) return new Response('Heslo není nastavené (ZAVES_HESLO).', { status: 503 });
  const ocekavany = await otisk(env.ZAVES_HESLO);
  if (cookie(request, COOKIE) === ocekavany) return soukrome(await next());
  return presmeruj(`/vstup/?dal=${encodeURIComponent(url.pathname + url.search)}`);
}

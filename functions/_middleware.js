import { COOKIE, otisk, cookie, presmeruj } from './_lib.js';

// Chrání vše pod /za-zavesem/. Bez platné cookie se HTML vůbec neodešle.
export async function onRequest(context) {
  const { request, env, next } = context;
  const url = new URL(request.url);
  if (!url.pathname.startsWith('/za-zavesem')) return next();

  if (!env.ZAVES_HESLO) return new Response('Heslo není nastavené (ZAVES_HESLO).', { status: 503 });
  const ocekavany = await otisk(env.ZAVES_HESLO);
  if (cookie(request, COOKIE) === ocekavany) {
    const odpoved = await next();
    const kopie = new Response(odpoved.body, odpoved);
    kopie.headers.set('Cache-Control', 'private, no-store');
    kopie.headers.set('X-Robots-Tag', 'noindex');
    return kopie;
  }
  return presmeruj(`/vstup/?dal=${encodeURIComponent(url.pathname)}`);
}

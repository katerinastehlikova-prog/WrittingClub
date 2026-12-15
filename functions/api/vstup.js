import { COOKIE, otisk, presmeruj } from '../_lib.js';

export async function onRequestPost({ request, env }) {
  const form = await request.formData();
  const heslo = String(form.get('heslo') || '');
  let dal = String(form.get('dal') || '/za-zavesem/');
  if (!dal.startsWith('/za-zavesem/')) dal = '/za-zavesem/';

  if (!env.ZAVES_HESLO || heslo !== env.ZAVES_HESLO) {
    await new Promise((r) => setTimeout(r, 800)); // zpomalí hádání hesla
    return presmeruj(`/vstup/?chyba=1&dal=${encodeURIComponent(dal)}`);
  }
  const hodnota = await otisk(env.ZAVES_HESLO);
  const tricetDni = 60 * 60 * 24 * 30;
  return presmeruj(dal, {
    'Set-Cookie': `${COOKIE}=${hodnota}; Path=/; Max-Age=${tricetDni}; HttpOnly; Secure; SameSite=Lax`,
  });
}

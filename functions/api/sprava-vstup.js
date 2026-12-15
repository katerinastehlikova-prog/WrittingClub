import { COOKIE_SPRAVA, otiskSpravy, presmeruj } from '../_lib.js';

export async function onRequestPost({ request, env }) {
  const form = await request.formData();
  const heslo = String(form.get('heslo') || '');
  if (!env.SPRAVA_HESLO || heslo !== env.SPRAVA_HESLO) {
    await new Promise((r) => setTimeout(r, 1000)); // zpomalí hádání hesla
    return presmeruj('/sprava-vstup/?chyba=1');
  }
  const hodnota = await otiskSpravy(env.SPRAVA_HESLO);
  return presmeruj('/sprava/', {
    'Set-Cookie': `${COOKIE_SPRAVA}=${hodnota}; Path=/; Max-Age=${60 * 60 * 24 * 30}; HttpOnly; Secure; SameSite=Strict`,
  });
}

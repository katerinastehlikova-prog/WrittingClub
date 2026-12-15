import { COOKIE_SPRAVA, otiskSpravy, presmeruj } from '../_lib.js';

// Ochrana proti hádání hesla: po 5 špatných pokusech z jedné IP je vstup na 15 minut zavřený.
const MAX_POKUSU = 5;
const OKNO = 15 * 60;

export async function onRequestPost({ request, env }) {
  const kv = env.PISU || env.ZAVES;
  const ip = request.headers.get('CF-Connecting-IP') || 'neznama';
  const klic = `pokusy-spravy:${ip}`;
  const pokusy = kv ? Number(await kv.get(klic)) || 0 : 0;
  if (pokusy >= MAX_POKUSU) return presmeruj('/sprava-vstup/?chyba=zamceno');

  const form = await request.formData();
  const heslo = String(form.get('heslo') || '');
  if (!env.SPRAVA_HESLO || heslo !== env.SPRAVA_HESLO) {
    if (kv) await kv.put(klic, String(pokusy + 1), { expirationTtl: OKNO });
    await new Promise((r) => setTimeout(r, 1000)); // zpomalí hádání hesla
    return presmeruj('/sprava-vstup/?chyba=1');
  }
  if (kv && pokusy) await kv.delete(klic);
  const hodnota = await otiskSpravy(env.SPRAVA_HESLO);
  return presmeruj('/sprava/', {
    'Set-Cookie': `${COOKIE_SPRAVA}=${hodnota}; Path=/; Max-Age=${60 * 60 * 24 * 30}; HttpOnly; Secure; SameSite=Strict`,
  });
}

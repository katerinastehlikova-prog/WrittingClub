import { presmeruj, FREKVENCE, klicClena, token, ODKUD, normKod, zajistiKod } from '../_lib.js';

// Registrace do klubu z webu. Kateřina ji pak schválí na /sprava/.
export async function onRequestPost({ request, env }) {
  if (!env.PISU) return new Response('Chybí KV úložiště PISU.', { status: 503 });
  const f = await request.formData();
  if (f.get('web')) return presmeruj('/pridej-se/?ok=1');
  const jmeno = String(f.get('jmeno') || '').trim().slice(0, 60);
  const email = String(f.get('email') || '').trim().toLowerCase().slice(0, 120);
  const frekvence = String(f.get('frekvence') || 'denne');
  const souhlas = f.get('souhlas') === 'ano';
  const vek = f.get('vek') === 'ano';
  if (!jmeno || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !FREKVENCE.includes(frekvence) || !souhlas || !vek) {
    return presmeruj('/pridej-se/?chyba=1');
  }
  const existujici = await env.PISU.get(klicClena(email));
  if (existujici) return presmeruj(`/pridej-se/?ok=1&f=${frekvence}`); // neprozrazujeme, kdo už je členem
  const t = token();
  // Kdo ho přivedl: kód z odkazu ?muza=… (jen existující člen, ne on sám).
  const muza = normKod(f.get('muza'));
  const priselOd = muza && (await env.PISU.get(`muza:${muza}`)) ? muza : '';
  let odkud = String(f.get('odkud') || '');
  if (!(odkud in ODKUD)) odkud = '';
  if (!odkud && priselOd) odkud = 'doporuceni';
  const clen = { email, jmeno, frekvence, stav: 'ceka', registrovano: Date.now(), token: t,
    ...(odkud ? { odkud } : {}), ...(priselOd ? { priselOd } : {}) };
  await env.PISU.put(klicClena(email), JSON.stringify(clen));
  await env.PISU.put(`token:${t}`, email);
  await zajistiKod(env, clen);
  return presmeruj(`/pridej-se/?ok=1&f=${frekvence}`);
}

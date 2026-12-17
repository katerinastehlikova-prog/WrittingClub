// Odeslání jednoho e-mailu přes Resend z Cloudflare (e-maily autorům i uvítání nových členů).
// Hlídá společný denní limit: Resend Free má 100/den dohromady s ranním a večerním e-mailem.
export const LIMIT_EMAILU = 20;
const uloziste = (env) => env.PISU || env.ZAVES;
const dnes = () => new Date().toISOString().slice(0, 10);
export const emailZapnuty = (env) => Boolean(env.RESEND_API_KEY && env.ODESILATEL);
export const platnyEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(s || ''));

export async function odeslanoDnes(env) {
  const kv = uloziste(env);
  return kv ? Number(await kv.get(`emaily:${dnes()}`)) || 0 : 0;
}

// → 'odeslano' | 'bez-emailu' | 'vypnuto' | 'limit' | 'chyba'
export async function posliEmail(env, { komu, predmet, text, html }) {
  if (!platnyEmail(komu)) return 'bez-emailu';
  if (!emailZapnuty(env)) return 'vypnuto';
  const pocet = await odeslanoDnes(env);
  if (pocet >= LIMIT_EMAILU) return 'limit';
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: env.ODESILATEL,
      to: [komu],
      subject: String(predmet || 'Krajka & chilli').slice(0, 200),
      text,
      ...(html ? { html } : {}),
      ...(env.ODPOVEDI_NA ? { reply_to: env.ODPOVEDI_NA } : {}),
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) { console.error('Resend', r.status, await r.text()); return 'chyba'; }
  await uloziste(env)?.put(`emaily:${dnes()}`, String(pocet + 1), { expirationTtl: 60 * 60 * 48 });
  return 'odeslano';
}

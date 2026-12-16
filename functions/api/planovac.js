// Přesné spuštění denních e-mailů. Volá ho Cloudflare Worker workers/planovac (Cron Trigger) v 8:00 a 20:00
// pražského času; GitHub cron je jen záloha, protože se zpožďuje i o hodinu.
// Spustí workflow Ranní / Večerní e-mail (workflow_dispatch, planovac=true) tokenem GITHUB_TOKEN webu
// (potřebuje oprávnění Actions: Read and write). Bez tajemství: spouští jen v prvních 15 minutách
// 8. a 20. hodiny a nejvýš jednou denně (značka v KV PISU), takže cizí volání nic nezkazí.

const SLOTY = { 8: { nazev: 'rano', workflow: 'ranni-email.yml' }, 20: { nazev: 'vecer', workflow: 'vecerni-email.yml' } };
export const OKNO_MINUT = 15;

export function slot(d = new Date()) {
  const cas = d.toLocaleString('sv-SE', { timeZone: 'Europe/Prague' }); // YYYY-MM-DD HH:MM:SS
  const [datum, hms] = cas.split(' ');
  const [h, m] = hms.split(':').map(Number);
  const s = SLOTY[h % 24];
  return s && m < OKNO_MINUT ? { ...s, datum } : null;
}

export async function onRequestPost({ env }) {
  const s = slot();
  if (!s) return new Response('Teď se nic nespouští.', { status: 200 });
  if (!env.PISU || !env.GITHUB_TOKEN || !env.GITHUB_REPO) return new Response('Chybí PISU, GITHUB_TOKEN nebo GITHUB_REPO.', { status: 503 });

  const klic = `planovac:${s.nazev}:${s.datum}`;
  if (await env.PISU.get(klic)) return new Response('Dnes už spuštěno.', { status: 200 });
  await env.PISU.put(klic, String(Date.now()), { expirationTtl: 60 * 60 * 48 });

  const r = await fetch(`https://api.github.com/repos/${env.GITHUB_REPO}/actions/workflows/${s.workflow}/dispatches`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.GITHUB_TOKEN}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'krajka-a-chilli-web',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ ref: 'main', inputs: { zkouska: false, jen_mne: false, planovac: true } }),
  });
  if (r.status !== 204) {
    await env.PISU.delete(klic); // další pokus plánovače to zkusí znovu
    const chyba = await r.text();
    console.error('GitHub dispatch', r.status, chyba);
    return new Response(`GitHub ${r.status}: ${chyba.slice(0, 300)}`, { status: 502 });
  }
  return new Response(`Spuštěno: ${s.workflow}`, { status: 202 });
}

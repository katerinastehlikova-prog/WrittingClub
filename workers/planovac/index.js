// Plánovač denních e-mailů. Cloudflare Cron Trigger je přesný na minutu, GitHub cron se zpožďuje
// i o hodinu. Worker v 8:00 a 20:00 pražského času spustí workflow Ranní / Večerní e-mail
// (workflow_dispatch s planovac=true). GitHub cron zůstává jako záloha; dvojímu odeslání brání
// značka v Actions cache (viz scripts/email-spolecne.mjs).
//
// Cron triggery běží v UTC: 6, 7, 18 a 19 UTC pokryjí 8:00 a 20:00 v zimě i v létě, worker si sám
// ověří pražskou hodinu a spustí jen ten správný.
// Secret GITHUB_TOKEN: fine-grained token jen na repo WrittingClub, oprávnění Actions: Read and write.

const REPO = 'katerinastehlikova-prog/WrittingClub';
const PLAN = { 8: 'ranni-email.yml', 20: 'vecerni-email.yml' };

export const hodinaVPraze = (d = new Date()) =>
  Number(d.toLocaleString('en-GB', { timeZone: 'Europe/Prague', hour: '2-digit', hour12: false })) % 24;

export async function spust(workflow, token, fetchFn = fetch) {
  for (let pokus = 1; pokus <= 3; pokus++) {
    const r = await fetchFn(`https://api.github.com/repos/${REPO}/actions/workflows/${workflow}/dispatches`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'krajkachilli-planovac',
        'X-GitHub-Api-Version': '2022-11-28',
      },
      body: JSON.stringify({ ref: 'main', inputs: { zkouska: false, jen_mne: false, planovac: true } }),
    });
    if (r.status === 204) { console.log(`Spuštěno ${workflow} (pokus ${pokus}).`); return true; }
    console.error(`GitHub ${r.status} u ${workflow} (pokus ${pokus}): ${await r.text()}`);
    if (r.status === 401 || r.status === 403 || r.status === 404 || r.status === 422) break;
    await new Promise((ok) => setTimeout(ok, 5000 * pokus));
  }
  return false;
}

export default {
  async scheduled(udalost, env, ctx) {
    const h = hodinaVPraze(new Date(udalost.scheduledTime));
    const workflow = PLAN[h];
    if (!workflow) { console.log(`V Praze je ${h} h, nic se nespouští.`); return; }
    ctx.waitUntil(spust(workflow, env.GITHUB_TOKEN));
  },
};

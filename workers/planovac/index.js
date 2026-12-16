// Plánovač denních e-mailů klubu Krajka a chilli. Samostatný Cloudflare Worker jen s Cron Triggerem
// (je přesný na minutu, GitHub cron se zpožďuje i o hodinu). Nemá žádná tajemství: jen zavolá web
// (functions/api/planovac.js), který si sám ověří pražský čas a spustí workflow Ranní / Večerní e-mail.
//
// Cron triggery (UTC): 0 6,7,18,19 * * *  → 8:00 a 20:00 v Praze v zimě i v létě (web nesprávné hodiny ignoruje).
// Kdyby první pokus selhal, zkusí to ještě dvakrát.

const URL_PLANOVACE = 'https://krajkachilli.cz/api/planovac';

export async function zavolej(fetchFn = fetch, pauza = (ms) => new Promise((ok) => setTimeout(ok, ms))) {
  for (let pokus = 1; pokus <= 3; pokus++) {
    try {
      const r = await fetchFn(URL_PLANOVACE, { method: 'POST', headers: { 'User-Agent': 'krajkachilli-planovac' } });
      const text = await r.text();
      console.log(`Pokus ${pokus}: ${r.status} ${text}`);
      if (r.status < 500 && r.status !== 424) return r.status;
    } catch (e) {
      console.error(`Pokus ${pokus}: ${e}`);
    }
    await pauza(20000 * pokus);
  }
  return 0;
}

export default {
  async scheduled(_udalost, _env, ctx) {
    ctx.waitUntil(zavolej());
  },
};

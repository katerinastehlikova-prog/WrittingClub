import { seznamClenu } from '../_lib.js';

// Veřejný žebříček „Múza měsíce“: kdo tento měsíc přivedl do klubu nejvíc nových členů.
// Počítají se jen pozvaní, které kurátorka schválila. Vrací jen jméno (pseudonym) a počet, nic dalšího.
const mesicPraha = (t) => new Date(t).toLocaleDateString('sv-SE', { timeZone: 'Europe/Prague' }).slice(0, 7);

export async function onRequestGet({ env }) {
  if (!env.PISU) return Response.json([], { status: 503 });
  const clenove = await seznamClenu(env);
  const ted = mesicPraha(Date.now());
  const podleKodu = new Map(clenove.filter((c) => c.kod && c.stav === 'aktivni').map((c) => [c.kod, c]));
  const pocty = new Map();
  for (const c of clenove) {
    if (c.stav !== 'aktivni' || !c.priselOd || !c.schvaleno || mesicPraha(c.schvaleno) !== ted) continue;
    const muza = podleKodu.get(c.priselOd);
    if (muza) pocty.set(muza.kod, { jmeno: muza.jmeno, pocet: (pocty.get(muza.kod)?.pocet || 0) + 1 });
  }
  const poradi = [...pocty.values()].sort((a, b) => b.pocet - a.pocet || a.jmeno.localeCompare(b.jmeno, 'cs')).slice(0, 5);
  return Response.json(poradi, { headers: { 'Cache-Control': 'public, max-age=600' } });
}

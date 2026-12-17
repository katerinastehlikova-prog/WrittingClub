// Lajky u textů. Bez účtů: počet leží v Cloudflare KV pod klíčem lajk:<id>.
// Jeden zápis do KV na jeden lajk (Cloudflare Free má 1000 zápisů denně), otisky IP se drží ve stejném záznamu.
// Ochrana: prohlížeč si pamatuje lajk v localStorage, server pustí z jedné IP nejvýš MAX_NA_IP lajků na text
// (víc lidí na jedné wifi). IP se neukládá, jen zkrácený solený otisk.
export const MAX_NA_IP = 3;
export const MAX_AKCI_NA_IP = 12; // lajk + odlajkování dohromady na IP a text (ať přepínání nevyčerpá denní zápisy KV)
const PAMET_IP = 500;   // kolik posledních otisků IP si záznam pamatuje
const MAX_ID = 20;      // kolik textů jde načíst jedním GET

export const platneId = (id) => typeof id === 'string' && /^[a-z0-9][a-z0-9_\-/]{0,119}$/i.test(id) && !id.includes('//');

async function otiskIp(request, sul) {
  const ip = request.headers.get('CF-Connecting-IP') || 'neznama';
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`lajk:${sul}:${ip}`));
  return [...new Uint8Array(h)].slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('');
}

const nacti = async (kv, id) => JSON.parse((await kv.get(`lajk:${id}`)) || 'null') || { n: 0, ip: {} };
const json = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });

// GET ?id=a&id=b → { a: 3, b: 0 }
export async function pocty(kv, request) {
  const ids = [...new Set(new URL(request.url).searchParams.getAll('id'))].filter(platneId).slice(0, MAX_ID);
  const vysledek = {};
  for (const id of ids) vysledek[id] = (await nacti(kv, id)).n;
  return json(vysledek);
}

// POST {"id": "..."} → { n, novy }; {"id", "zpet": true} → { n, zpet } (odlajkování). existuje(id) ověří, že text opravdu existuje (žádné smetí v KV).
export async function lajkuj(kv, request, env, existuje) {
  const typ = request.headers.get('Content-Type') || '';
  let id, zpet = false;
  if (typ.includes('application/json')) {
    try { ({ id, zpet = false } = await request.json()); } catch { return json({ chyba: 'Neplatný požadavek.' }, 400); }
  } else if (typ.includes('form')) {
    // Záloha pro prohlížeče, které fetch nepustí: obyčejný formulář do skrytého rámu.
    // Jen z vlastního webu (formulář vždy posílá Origin a cizí stránka ho podvrhnout neumí).
    const origin = request.headers.get('Origin');
    if (!origin || origin !== new URL(request.url).origin) return json({ chyba: 'Špatný požadavek.' }, 403);
    const f = await request.formData().catch(() => null);
    id = f?.get('id');
    zpet = f?.get('zpet') === '1';
  } else return json({ chyba: 'Čekám JSON.' }, 415);
  if (!platneId(id) || !(await existuje(id))) return json({ chyba: 'Text nenalezen.' }, 404);

  const z = await nacti(kv, id);
  const o = await otiskIp(request, env.LAJK_SUL || env.EMAIL_KLIC || 'krajka-a-chilli');
  z.a ||= {};
  if ((z.a[o] || 0) >= MAX_AKCI_NA_IP) return json({ n: z.n, novy: false, limit: true }, 429);
  z.a[o] = (z.a[o] || 0) + 1;
  for (const k of Object.keys(z.a).slice(0, Math.max(0, Object.keys(z.a).length - PAMET_IP))) delete z.a[k];

  if (zpet) {
    // Odlajkovat jde jen lajk, který z této IP opravdu přišel. Cizí lajky nikdo nesmaže.
    if (!z.ip[o]) return json({ n: z.n, zpet: false });
    z.ip[o] -= 1;
    if (!z.ip[o]) delete z.ip[o];
    z.n = Math.max(0, z.n - 1);
    try { await kv.put(`lajk:${id}`, JSON.stringify(z)); } catch (e) {
      console.warn('Odlajkování se neuložilo:', e);
      return json({ chyba: 'Teď to nejde, zkus to za chvíli.' }, 503);
    }
    return json({ n: z.n, zpet: true });
  }

  if ((z.ip[o] || 0) >= MAX_NA_IP) return json({ n: z.n, novy: false, limit: true }, 429);

  z.n += 1;
  // Pořadí v objektu = pořadí přidání: otisk přesuneme na konec a nejstarší nad PAMET_IP zapomeneme.
  const pocetIp = (z.ip[o] || 0) + 1;
  delete z.ip[o];
  z.ip[o] = pocetIp;
  const klice = Object.keys(z.ip);
  for (const k of klice.slice(0, Math.max(0, klice.length - PAMET_IP))) delete z.ip[k];
  try {
    await kv.put(`lajk:${id}`, JSON.stringify(z));
  } catch (e) {
    // KV pustí 1 zápis za sekundu na klíč a 1000 denně na Free. Při přetížení lajk neuložíme.
    console.warn('Lajk se neuložil:', e);
    return json({ chyba: 'Teď to nejde, zkus to za chvíli.' }, 503);
  }
  return json({ n: z.n, novy: true });
}

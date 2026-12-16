// Náhledové obrázky pro sdílení odkazů: /og/klub.png a /og/<id textu>.png (generuje se při buildu).
// Texty Za závěsem tu nikdy nejsou: v repozitáři neleží (jen v Cloudflare KV), sdílí se jen obecný náhled.
import type { APIRoute, GetStaticPaths } from 'astro';
import { verejneTexty } from '../../lib/texty';
import { ZANRY, FORMY } from '../../lib/kategorie';
import { stromKlub, stromText, vykresli } from '../../lib/og';

export const getStaticPaths = (async () => {
  const texty = await verejneTexty();
  return [
    { params: { nahled: 'klub' }, props: { strom: stromKlub() } },
    ...texty.map((t) => ({
      params: { nahled: t.id },
      props: {
        strom: stromText({
          nazev: t.data.nazev,
          autor: t.data.autor,
          stitek: t.data.serie && t.data.dil ? `${ZANRY[t.data.zanr].nazev} · díl ${t.data.dil}` : `${ZANRY[t.data.zanr].nazev} · ${FORMY[t.data.forma].replace(/ \(.*\)$/, '')}`,
        }),
      },
    })),
  ];
}) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ props }) =>
  new Response(new Uint8Array(await vykresli(props.strom)), { headers: { 'Content-Type': 'image/png' } });

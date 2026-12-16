// Náhledové obrázky pro sdílení odkazů: /og/klub.jpg a /og/<id textu>.jpg (generuje se při buildu).
// Texty Za závěsem tu nikdy nejsou: v repozitáři neleží (jen v Cloudflare KV), sdílí se jen obecný náhled.
import type { APIRoute, GetStaticPaths } from 'astro';
import { verejneTexty } from '../../lib/texty';
import { ZANRY, FORMY } from '../../lib/kategorie';
import sharp from 'sharp';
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

// JPEG místo PNG: PNG s fotkou měl ~360 kB a WhatsApp/Messenger větší náhledy (přes ~300 kB) často neukážou.
export const GET: APIRoute = async ({ props }) => {
  const jpg = await sharp(await vykresli(props.strom)).jpeg({ quality: 84, mozjpeg: true, chromaSubsampling: '4:4:4' }).toBuffer();
  return new Response(new Uint8Array(jpg), { headers: { 'Content-Type': 'image/jpeg' } });
};

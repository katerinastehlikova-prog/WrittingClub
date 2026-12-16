// Ikony webu (apple-touch-icon 180, PWA/Google 192 a 512), generované při buildu ze stejného ampersandu jako favicon.
import type { APIRoute, GetStaticPaths } from 'astro';
import { stromIkona, vykresli } from '../lib/og';

export const getStaticPaths = (() => ['180', '192', '512'].map((rozmer) => ({ params: { rozmer } }))) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ params }) => {
  const r = Number(params.rozmer);
  // apple-touch-icon bez zaoblení: iOS si rohy zaoblí sám
  return new Response(new Uint8Array(await vykresli(stromIkona(r, r !== 180), r, r)), { headers: { 'Content-Type': 'image/png' } });
};

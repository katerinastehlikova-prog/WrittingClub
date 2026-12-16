import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// Stránky, které nemají být ve vyhledávačích (soukromé, formuláře po odeslání, 18+).
const SKRYTE = ['/za-zavesem', '/vstup', '/sprava', '/odber', '/dekujeme', '/muj-profil', '/404'];

export default defineConfig({
  // Absolutní adresy (kanonické URL, náhledy odkazů og:image) – v Cloudflare Pages z proměnné SITE_URL.
  site: (process.env.SITE_URL || 'https://krajkachilli.cz').replace(/\/$/, ''),
  trailingSlash: 'ignore',
  integrations: [
    sitemap({ filter: (url) => !SKRYTE.some((s) => new URL(url).pathname.startsWith(s)) }),
  ],
});

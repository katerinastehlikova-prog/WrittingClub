import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// Stránky, které nemají být ve vyhledávačích (soukromé, formuláře po odeslání, 18+).
const SKRYTE = ['/za-zavesem', '/vstup', '/sprava', '/odber', '/dekujeme', '/muj-profil', '/404'];

export default defineConfig({
  site: 'https://krajkaachilli.cz',
  trailingSlash: 'ignore',
  integrations: [
    sitemap({ filter: (url) => !SKRYTE.some((s) => new URL(url).pathname.startsWith(s)) }),
  ],
});

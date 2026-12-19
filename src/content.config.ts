import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const schemaTextu = z.object({
  nazev: z.string(),
  autor: z.string(),
  // Za závěsem tu záměrně chybí: ty texty leží jen v Cloudflare KV, ne v repozitáři.
  // Kdyby se sem omylem dostal, build selže.
  zanr: z.enum(['fantasy-a-scifi', 'detektivka-a-napeti', 'romantika', 'humor']),
  forma: z.enum(['mikropovidka', 'povidka', 'novela', 'na-pokracovani', 'poezie', 'denik-a-eseje']),
  datum: z.coerce.date(),
  vyzvaDne: z.boolean().default(false),
  // Odpověď na konkrétní výzvu (od 19. 12. 2026): text výzvy, den (YYYY-MM-DD) a ranní/večerní. Starší texty je nemají.
  vyzva: z.string().optional(),
  vyzvaDatum: z.preprocess((v) => (v instanceof Date ? v.toISOString().slice(0, 10) : v), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).optional(),
  vyzvaTyp: z.enum(['rano', 'vecer']).optional(),
  perex: z.string().optional(),
  upozorneni: z.string().optional(),
  serie: z.string().optional(),
  dil: z.number().int().positive().optional(),
});

const texty = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/texty' }),
  schema: schemaTextu,
});

// Skryté texty: kurátorka je ve /sprava/ stáhla z webu (vratně). Soubor se jen přesune do src/content/skryte,
// web je nikde neukazuje (žádná stránka, profil ani žebříček), jen správa je vidí a umí vrátit.
const skryte = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/skryte' }),
  schema: schemaTextu,
});

// Profily autorů: src/content/autori/<klíč>.md, klíč = jméno bez diakritiky a mezer (viz lib/autori.ts).
const autori = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/autori' }),
  schema: z.object({
    jmeno: z.string(),
    foto: z.string().optional(),
    web: z.string().url().optional(),
  }),
});

export const collections = { texty, skryte, autori };

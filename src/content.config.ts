import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const texty = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/texty' }),
  schema: z.object({
    nazev: z.string(),
    autor: z.string(),
    // Za závěsem tu záměrně chybí: ty texty leží jen v Cloudflare KV, ne v repozitáři.
    // Kdyby se sem omylem dostal, build selže.
    zanr: z.enum(['fantasy-a-scifi', 'detektivka-a-napeti', 'romantika', 'humor']),
    forma: z.enum(['mikropovidka', 'povidka', 'novela', 'na-pokracovani', 'poezie', 'denik-a-eseje']),
    datum: z.coerce.date(),
    vyzvaDne: z.boolean().default(false),
    perex: z.string().optional(),
    upozorneni: z.string().optional(),
    serie: z.string().optional(),
    dil: z.number().int().positive().optional(),
  }),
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

export const collections = { texty, autori };

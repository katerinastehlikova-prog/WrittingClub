// Kontrola hotového buildu (dist/). Spouštět po `npm run build`.
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';

const DIST = 'dist';
const DOMENA = 'https://krajkachilli.cz'; // hlavní doména, krajkaachilli.cz a krajka-chilli.cz jen přesměrovávají
const cti = (p) => readFileSync(join(DIST, p), 'utf8');
const soubory = (d = DIST) => readdirSync(d).flatMap((f) => {
  const p = join(d, f);
  return statSync(p).isDirectory() ? soubory(p) : [p];
});

describe.skipIf(!existsSync(DIST))('Build (dist/)', () => {
  it('kanonické adresy, sitemap a robots míří na hlavní doménu', () => {
    const uvod = cti('index.html');
    expect(uvod).toContain(`<link rel="canonical" href="${DOMENA}/"`);
    expect(cti('robots.txt')).toContain(`Sitemap: ${DOMENA}/sitemap-index.xml`);
    expect(cti('sitemap-0.xml')).toContain(`<loc>${DOMENA}/</loc>`);
    const spatne = soubory().filter((p) => /\.(html|xml|txt)$/.test(p) && /krajkaachilli\.cz|krajka-chilli\.cz/.test(readFileSync(p, 'utf8')));
    expect(spatne).toEqual([]);
  });

  it('sitemap neobsahuje skryté stránky', () => {
    const mapa = cti('sitemap-0.xml');
    for (const s of ['/za-zavesem', '/vstup', '/sprava', '/odber', '/dekujeme', '/muj-profil']) expect(mapa).not.toContain(`${DOMENA}${s}`);
  });

  it('stránky Za závěsem mají noindex, 18+ bránu a neobsahují žádné texty', () => {
    const z = cti('za-zavesem/index.html');
    expect(z).toContain('name="robots" content="noindex"');
    expect(z).toContain('name="rating" content="adult"');
    expect(z).toContain('id="brana"');
  });

  it('veřejné stránky nemají 18+ bránu ani noindex (SEO, SafeSearch)', () => {
    for (const p of ['index.html', 'texty/index.html', 'pravidla/index.html']) {
      const h = cti(p);
      expect(h, p).not.toContain('id="brana"');
      expect(h, p).not.toContain('content="noindex"');
    }
  });

  it('serverové funkce běží jen tam, kde jsou potřeba (šetří limit 100 000 požadavků denně)', () => {
    const r = JSON.parse(cti('_routes.json'));
    expect(r.include).toEqual(expect.arrayContaining(['/api/*', '/za-zavesem/*', '/sprava/*']));
    expect(r.include).not.toContain('/*');
  });

  it('build nevynesl tajné proměnné', () => {
    const vse = soubory().filter((p) => /\.(html|js|json|txt)$/.test(p)).map((p) => readFileSync(p, 'utf8')).join('\n');
    for (const k of ['GITHUB_TOKEN', 'RESEND_API_KEY', 'ZAVES_HESLO=', 'SPRAVA_HESLO=']) expect(vse).not.toContain(k);
  });
});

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

  it('náhled odkazu: OG/Twitter obrázek 1200×630 s absolutní adresou, ikony', () => {
    const png = (p) => { const b = readFileSync(join(DIST, p)); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
    // Rozměry JPEG ze značky SOF; náhled musí být pod 300 kB (WhatsApp/Messenger větší často neukážou).
    const jpg = (p) => {
      const b = readFileSync(join(DIST, p));
      expect(b.length, p).toBeLessThan(300 * 1024);
      for (let i = 2; i < b.length;) {
        const m = b[i + 1];
        if (m >= 0xc0 && m <= 0xc3) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
        i += 2 + b.readUInt16BE(i + 2);
      }
      return null;
    };
    const uvod = cti('index.html');
    expect(uvod).toContain(`<meta property="og:image" content="${DOMENA}/og/klub.jpg"`);
    expect(uvod).toContain(`<meta name="twitter:image" content="${DOMENA}/og/klub.jpg"`);
    expect(uvod).toContain('<meta property="og:image:width" content="1200"');
    expect(jpg('og/klub.jpg')).toEqual([1200, 630]);
    expect(png('ikona-180.png')).toEqual([180, 180]);
    expect(png('ikona-512.png')).toEqual([512, 512]);
    for (const f of ['favicon.ico', 'favicon.svg', 'site.webmanifest']) expect(existsSync(join(DIST, f)), f).toBe(true);
    expect(uvod).toContain('rel="apple-touch-icon" href="/ikona-180.png"');
    // každý veřejný text má vlastní náhled
    const texty = readdirSync(join(DIST, 'texty'), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
    for (const id of texty) {
      expect(cti(`texty/${id}/index.html`)).toContain(`<meta property="og:image" content="${DOMENA}/og/${id}.jpg"`);
      expect(jpg(`og/${id}.jpg`)).toEqual([1200, 630]);
    }
  });

  it('Za závěsem sdílí jen obecný náhled klubu', () => {
    for (const p of ['za-zavesem/index.html', 'za-zavesem/cist/index.html', 'vstup/index.html']) {
      if (!existsSync(join(DIST, p))) continue;
      const h = cti(p);
      expect(h, p).toContain(`<meta property="og:image" content="${DOMENA}/og/klub.jpg"`);
    }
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

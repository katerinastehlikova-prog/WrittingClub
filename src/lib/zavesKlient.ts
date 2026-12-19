// Vykreslení textů Za závěsem v prohlížeči. Texty přicházejí z Cloudflare KV jako čistý text
// s jednoduchým markdownem (## kapitola, ### předěl, *** oddělovač, *kurzíva*, **tučně**).
import { FORMY } from './kategorie';
import { popisOdpovedi } from '../../data/vyzva-dne.js';

export interface ZavesText {
  id: string; nazev: string; autor: string; forma: keyof typeof FORMY; datum: string; vydano: number;
  perex?: string; upozorneni?: string; serie?: string; dil?: number | null; vyzvaDne?: boolean; vyzva?: string; vyzvaDatum?: string; vyzvaTyp?: 'rano' | 'vecer'; slov?: number; text?: string;
}

export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const inline = (s: string) => esc(s)
  .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
  .replace(/\*(.+?)\*/g, '<em>$1</em>')
  .replace(/\n/g, '<br>');

export function vykresli(text: string): string {
  return text.trim().split(/\n\s*\n/).map((blok) => {
    const b = blok.trim();
    if (/^(\*\s*\*\s*\*|-{3,}|\*{3,})$/.test(b)) return '<hr>';
    if (b.startsWith('### ')) return `<h3>${inline(b.slice(4))}</h3>`;
    if (b.startsWith('## ')) return `<h2>${inline(b.slice(3))}</h2>`;
    return `<p>${inline(b)}</p>`;
  }).join('\n');
}

export function stitky(t: ZavesText): string {
  const casti: string[] = ['Za závěsem', FORMY[t.forma] ?? ''];
  if (t.serie) casti.push(t.dil ? `${t.serie}, díl ${t.dil}` : t.serie);
  if (t.vyzvaDne) casti.push('Výzva dne');
  return casti.filter(Boolean).join(' · ');
}

// Štítek „Odpověď na výzvu“ pod názvem (jen stránka textu, ne seznamy). Odkaz = seznam za závěsem s filtrem té výzvy.
const textyVyzvy = (t: ZavesText) => `/za-zavesem/?vyzva=${t.vyzvaDatum ? `${t.vyzvaDatum}${t.vyzvaTyp ? `-${t.vyzvaTyp}` : ''}` : 'ano'}`;
export const odpovedVyzvy = (t: ZavesText) => (t.vyzva
  ? `<p class="odpoved-vyzvy"><span>${esc(popisOdpovedi(t.vyzvaDatum, t.vyzvaTyp))}</span><a href="${esc(textyVyzvy(t))}" title="Všechny texty k této výzvě">${esc(t.vyzva)}</a></p>`
  : '');

export const datum = (d: string | number) =>
  new Date(d).toLocaleDateString('cs-CZ', { day: 'numeric', month: 'long', year: 'numeric' });

export const odkaz = (id: string) => `/za-zavesem/cist/?id=${encodeURIComponent(id)}`;

export function karta(t: ZavesText): string {
  return `<a class="karta" href="${odkaz(t.id)}">
  <div class="stitky">${esc(stitky(t))}</div>
  <h3>${esc(t.nazev)}</h3>
  ${t.perex ? `<p>${esc(t.perex)}</p>` : ''}
  <div class="podpis">${esc(t.autor)} · ${esc(datum(t.datum))}</div>
</a>`;
}

// Stejný klíč jako klicAutora() v lib/autori.ts.
export const klicAutora = (jmeno: string) => jmeno.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'anonym';

export const profilZaZavesem = (jmeno: string) => `/za-zavesem/?autor=${encodeURIComponent(klicAutora(jmeno))}`;

const tvar = (n: number, j: string, d: string, p: string) => `${n.toLocaleString('cs-CZ')} ${n === 1 ? j : n >= 2 && n <= 4 ? d : p}`;
const MESICE = ['Leden', 'Únor', 'Březen', 'Duben', 'Květen', 'Červen', 'Červenec', 'Srpen', 'Září', 'Říjen', 'Listopad', 'Prosinec'];
export const klicMesice = (d: string) => d.slice(0, 7);
export const nazevMesice = (k: string) => `${MESICE[Number(k.slice(5, 7)) - 1]} ${k.slice(0, 4)}`;

// Měsíční žebříček Za závěsem: stejné kategorie jako veřejný (components/Zebricek.astro).
export function zebricek(texty: ZavesText[], mesic: string): string {
  const vMesici = texty.filter((t) => klicMesice(t.datum) === mesic);
  const lide = new Map<string, { jmeno: string; texty: ZavesText[] }>();
  for (const t of vMesici) {
    const k = klicAutora(t.autor);
    if (!lide.has(k)) lide.set(k, { jmeno: t.autor, texty: [] });
    lide.get(k)!.texty.push(t);
  }
  const serie = (ts: ZavesText[]) => {
    const dny = [...new Set(ts.map((t) => Math.floor(Date.parse(t.datum) / 864e5)))].sort((a, b) => a - b);
    let nej = 0, akt = 0, pred = NaN;
    for (const d of dny) { akt = d === pred + 1 ? akt + 1 : 1; nej = Math.max(nej, akt); pred = d; }
    return nej;
  };
  const kat: [string, string, [string, string, string], (ts: ZavesText[]) => number][] = [
    ['Nejpilnější pero', 'Nejvíc textů', ['text', 'texty', 'textů'], (ts) => ts.length],
    ['Maratonec', 'Nejvíc napsaných slov', ['slovo', 'slova', 'slov'], (ts) => ts.reduce((s, t) => s + (t.slov || 0), 0)],
    ['Denní rituál', 'Nejvíc textů podle výzvy dne', ['výzva', 'výzvy', 'výzev'], (ts) => ts.filter((t) => t.vyzvaDne).length],
    ['Bez přestávky', 'Nejdelší řada dní s textem', ['den', 'dny', 'dní'], (ts) => { const s = serie(ts); return s > 1 ? s : 0; }],
  ];
  const bloky = kat.map(([nazev, popis, jedn, fn]) => {
    const poradi = [...lide.values()].map((a) => ({ a, h: fn(a.texty) })).filter((x) => x.h > 0)
      .sort((x, y) => y.h - x.h || x.a.jmeno.localeCompare(y.a.jmeno, 'cs')).slice(0, 5);
    return `<div class="kategorie-blok"><h3>${esc(nazev)}</h3><p class="popis">${esc(popis)}</p>${poradi.length === 0
      ? '<p class="prazdno">Zatím nikdo. Buď první.</p>'
      : `<ol>${poradi.map((r, i) => `<li${i === 0 ? ' class="prvni"' : ''}><a href="${profilZaZavesem(r.a.jmeno)}"><div class="portret"><span aria-hidden="true">${esc(r.a.jmeno.trim().charAt(0).toUpperCase())}</span></div><span class="jmeno">${esc(r.a.jmeno)}</span></a><span class="hodnota">${esc(tvar(r.h, ...jedn))}</span></li>`).join('')}</ol>`}</div>`;
  }).join('');
  return `<div class="nadpis-sekce"><h2>Žebříček za závěsem · ${esc(nazevMesice(mesic))}</h2><p>Každý měsíc od nuly. Tento měsíc ${esc(tvar(vMesici.length, 'text', 'texty', 'textů'))}.</p></div><div class="kategorie">${bloky}</div>`;
}

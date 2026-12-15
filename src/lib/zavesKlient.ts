// Vykreslení textů Za závěsem v prohlížeči. Texty přicházejí z Cloudflare KV jako čistý text
// s jednoduchým markdownem (## kapitola, ### předěl, *** oddělovač, *kurzíva*, **tučně**).
import { FORMY } from './kategorie';

export interface ZavesText {
  id: string; nazev: string; autor: string; forma: keyof typeof FORMY; datum: string; vydano: number;
  perex?: string; upozorneni?: string; serie?: string; dil?: number | null; vyzvaDne?: boolean; slov?: number; text?: string;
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

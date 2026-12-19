// Filtry, hledání, řazení a stránkování seznamu textů. Běží v prohlížeči nad seznamem, který stránka už má
// (veřejné texty z HTML, Za závěsem z /za-zavesem/data). Stav drží URL, takže funguje sdílení odkazu i tlačítko Zpět.
// Lajky se načtou až při řazení „Nejoblíbenější“ (šetří denní limit Functions).

export const NA_STRANU = 10;

export interface Polozka {
  id: string; nazev: string; autor: string; zanr?: string; forma: string;
  datum: number; slov: number;
  odpoved: boolean;   // odpověď na výzvu (nové pole vyzva i starší vyzvaDne)
  vyzva?: string;     // text výzvy
  vyzvaDatum?: string; vyzvaTyp?: string;
}

export type Razeni = 'nove' | 'lajky' | 'nejdelsi' | 'nejkratsi' | 'autor';
export const RAZENI: Record<Razeni, string> = {
  nove: 'Nejnovější', lajky: 'Nejoblíbenější', nejdelsi: 'Nejdelší', nejkratsi: 'Nejkratší', autor: 'Autor A až Z',
};

export interface Stav {
  q: string; zanr: string; forma: string; autor: string;
  vyzva: string;      // '' = všechny texty, 'ano' = jen odpovědi na výzvy, 'YYYY-MM-DD' nebo 'YYYY-MM-DD-rano|vecer'
  razeni: Razeni; strana: number;
}

export const PRAZDNY: Stav = { q: '', zanr: '', forma: '', autor: '', vyzva: '', razeni: 'nove', strana: 1 };

export const bezDiakritiky = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// Stejný klíč jako klicAutora() v lib/autori.ts (profil autora i ?autor= za závěsem).
export const klicAutora = (jmeno: string) => bezDiakritiky(jmeno)
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'anonym';

export const klicVyzvy = (p: Pick<Polozka, 'vyzvaDatum' | 'vyzvaTyp'>) =>
  p.vyzvaDatum ? (p.vyzvaTyp ? `${p.vyzvaDatum}-${p.vyzvaTyp}` : p.vyzvaDatum) : '';

const PLATNA_VYZVA = /^(ano|\d{4}-\d{2}-\d{2}(-(rano|vecer))?)$/;

export function ctiStav(search: string): Stav {
  const u = new URLSearchParams(search);
  const razeni = u.get('razeni') as Razeni;
  const vyzva = u.get('vyzva') || '';
  return {
    q: (u.get('q') || '').slice(0, 100),
    zanr: u.get('zanr') || '',
    forma: u.get('forma') || '',
    autor: u.get('autor') || '',
    vyzva: PLATNA_VYZVA.test(vyzva) ? vyzva : '',
    razeni: razeni in RAZENI ? razeni : 'nove',
    strana: Math.max(1, Math.floor(Number(u.get('strana'))) || 1),
  };
}

export function zapisStav(s: Stav): string {
  const u = new URLSearchParams();
  if (s.q.trim()) u.set('q', s.q.trim());
  for (const k of ['zanr', 'forma', 'autor', 'vyzva'] as const) if (s[k]) u.set(k, s[k]);
  if (s.razeni !== 'nove') u.set('razeni', s.razeni);
  if (s.strana > 1) u.set('strana', String(s.strana));
  const q = u.toString();
  return q ? `?${q}` : '';
}

/** Projde položka filtry? `krome` vynechá jeden filtr (počty u voleb toho filtru). */
export function projde(p: Polozka, s: Stav, krome?: 'zanr' | 'forma' | 'autor' | 'vyzva'): boolean {
  if (krome !== 'zanr' && s.zanr && p.zanr !== s.zanr) return false;
  if (krome !== 'forma' && s.forma && p.forma !== s.forma) return false;
  if (krome !== 'autor' && s.autor && klicAutora(p.autor) !== s.autor) return false;
  if (krome !== 'vyzva' && s.vyzva) {
    if (!p.odpoved) return false;
    if (s.vyzva !== 'ano') {
      const k = klicVyzvy(p);
      // Den bez ranní/večerní = obě výzvy toho dne
      if (k !== s.vyzva && !(s.vyzva.length === 10 && p.vyzvaDatum === s.vyzva)) return false;
    }
  }
  const q = bezDiakritiky(s.q).trim();
  if (q) {
    const kde = bezDiakritiky(`${p.nazev} ${p.autor}`);
    if (!q.split(/\s+/).every((slovo) => kde.includes(slovo))) return false;
  }
  return true;
}

export function serad(polozky: Polozka[], razeni: Razeni, lajky?: Map<string, number>): Polozka[] {
  const nove = (a: Polozka, b: Polozka) => b.datum - a.datum || a.nazev.localeCompare(b.nazev, 'cs');
  const fn: Record<Razeni, (a: Polozka, b: Polozka) => number> = {
    nove,
    lajky: (a, b) => (lajky?.get(b.id) ?? 0) - (lajky?.get(a.id) ?? 0) || nove(a, b),
    nejdelsi: (a, b) => b.slov - a.slov || nove(a, b),
    nejkratsi: (a, b) => a.slov - b.slov || nove(a, b),
    autor: (a, b) => a.autor.localeCompare(b.autor, 'cs', { sensitivity: 'base' }) || nove(a, b),
  };
  return [...polozky].sort(fn[razeni]);
}

export function vyber(polozky: Polozka[], s: Stav, lajky?: Map<string, number>) {
  const vsechny = serad(polozky.filter((p) => projde(p, s)), s.razeni, lajky);
  const stran = Math.max(1, Math.ceil(vsechny.length / NA_STRANU));
  const strana = Math.min(s.strana, stran);
  return { vsechny, stran, strana, naStrance: vsechny.slice((strana - 1) * NA_STRANU, strana * NA_STRANU) };
}

const MESICE = ['ledna', 'února', 'března', 'dubna', 'května', 'června', 'července', 'srpna', 'září', 'října', 'listopadu', 'prosince'];
export const popisDne = (d: string) => `${Number(d.slice(8, 10))}. ${MESICE[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;
const zkrat = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1).replace(/\s+\S*$/, '')}…` : s);

/** Konkrétní výzvy, na které existují texty: nejnovější den první, večer před ránem. */
export function seznamVyzev(polozky: Polozka[]) {
  const mapa = new Map<string, { klic: string; datum: string; typ: string; text: string }>();
  for (const p of polozky) {
    const klic = klicVyzvy(p);
    if (!p.odpoved || !klic || mapa.has(klic)) continue;
    mapa.set(klic, { klic, datum: p.vyzvaDatum!, typ: p.vyzvaTyp || '', text: p.vyzva || '' });
  }
  return [...mapa.values()].sort((a, b) => b.datum.localeCompare(a.datum) || b.typ.localeCompare(a.typ));
}

export const popisVyzvy = (v: { datum: string; typ: string; text: string }) =>
  `${popisDne(v.datum)}${v.typ === 'rano' ? ', ráno' : v.typ === 'vecer' ? ', večer' : ''}${v.text ? ` · ${zkrat(v.text, 48)}` : ''}`;

export const tvar = (n: number, j: string, d: string, p: string) =>
  `${n.toLocaleString('cs-CZ')} ${n === 1 ? j : n >= 2 && n <= 4 ? d : p}`;

// ---------- Prohlížeč ----------

export interface Moznosti {
  zanry?: Record<string, string>;   // klíč → název, jen když se dá filtrovat podle žánru
  formy: Record<string, string>;
  lajkyApi: string;
  /** Po každém vykreslení (např. Za závěsem přepíše nadpis jménem autora). */
  poVykresleni?: (s: Stav, vysledky: Polozka[]) => void;
}

export function polozkaZKarty(el: HTMLElement): Polozka {
  const d = el.dataset;
  return {
    id: d.id || '', nazev: d.nazev || '', autor: d.autor || '', zanr: d.zanr, forma: d.forma || '',
    datum: Number(d.datum) || 0, slov: Number(d.slov) || 0, odpoved: d.odpoved === '1',
    vyzva: d.vyzva || undefined, vyzvaDatum: d.vyzvaDatum || undefined, vyzvaTyp: d.vyzvaTyp || undefined,
  };
}

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function zapojFiltr(koren: HTMLElement, polozky: { p: Polozka; el: HTMLElement }[], m: Moznosti) {
  const $ = <T extends Element = HTMLElement>(sel: string) => koren.querySelector<T>(sel)!;
  const seznam = $('[data-seznam]');
  const pocet = $('[data-pocet]');
  const strankovani = $('[data-strankovani]');
  const hledat = $<HTMLInputElement>('input[name=q]');
  const forma = $<HTMLSelectElement>('select[name=forma]');
  const autor = $<HTMLSelectElement>('select[name=autor]');
  const vyzva = $<HTMLSelectElement>('select[name=vyzva]');
  const jenVyzvy = $<HTMLButtonElement>('[data-jen-vyzvy]');
  const razeni = $<HTMLSelectElement>('select[name=razeni]');
  const zanry = $('[data-zanry]');
  const panel = $('[data-panel]');
  const prepni = $<HTMLButtonElement>('[data-prepni]');
  const vse = polozky.map((x) => x.p);
  const prvek = new Map(polozky.map((x) => [x.p.id, x.el]));
  const autori = [...new Map(vse.map((p) => [klicAutora(p.autor), p.autor])).entries()]
    .sort((a, b) => a[1].localeCompare(b[1], 'cs', { sensitivity: 'base' }));
  const vyzvy = seznamVyzev(vse);
  let stav = ctiStav(location.search);
  let lajky: Map<string, number> | null = null;
  let nacitamLajky = false;

  razeni.innerHTML = Object.entries(RAZENI).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('');
  if (!m.zanry) zanry.remove();

  const volby = (sel: HTMLSelectElement, prvni: string, moznosti: [string, string][], filtr: 'forma' | 'autor' | 'vyzva', vybrano: string) => {
    const pocty = (k: string) => vse.filter((p) => projde(p, { ...stav, [filtr]: k })).length;
    const radky = moznosti.map(([k, nazev]) => {
      const n = pocty(k);
      return `<option value="${esc(k)}"${n === 0 && k !== vybrano ? ' disabled' : ''}>${esc(nazev)} (${n})</option>`;
    });
    sel.innerHTML = `<option value="">${esc(prvni)}</option>${radky.join('')}`;
    sel.value = vybrano;
  };

  function nakresliVolby() {
    if (m.zanry) {
      const n = (k: string) => vse.filter((p) => projde(p, { ...stav, zanr: k })).length;
      zanry.innerHTML = [['', 'Vše'], ...Object.entries(m.zanry)].map(([k, nazev]) =>
        `<button type="button" class="chip" data-zanr="${esc(k)}" aria-pressed="${stav.zanr === k}">${esc(nazev)} <span>${n(k)}</span></button>`).join('');
    }
    volby(forma, 'Všechny formy', Object.entries(m.formy).filter(([k]) => vse.some((p) => p.forma === k)), 'forma', stav.forma);
    volby(autor, 'Všichni autoři', autori, 'autor', stav.autor);
    const konkretni: [string, string][] = vyzvy.map((v) => [v.klic, popisVyzvy(v)]);
    // Odkaz na celý den (?vyzva=2026-12-19): ráno i večer
    if (/^\d{4}-\d{2}-\d{2}$/.test(stav.vyzva) && !konkretni.some(([k]) => k === stav.vyzva)) {
      konkretni.unshift([stav.vyzva, `${popisDne(stav.vyzva)}, ráno i večer`]);
    }
    volby(vyzva, 'Konkrétní výzva', konkretni, 'vyzva', stav.vyzva === 'ano' ? '' : stav.vyzva);
    jenVyzvy.setAttribute('aria-pressed', String(Boolean(stav.vyzva)));
    const nVyzvy = vse.filter((p) => projde(p, { ...stav, vyzva: 'ano' })).length;
    jenVyzvy.querySelector('span')!.textContent = String(nVyzvy);
    razeni.value = stav.razeni;
    if (document.activeElement !== hledat) hledat.value = stav.q;
    const aktivni = ['forma', 'autor', 'zanr'].filter((k) => stav[k as keyof Stav] && !(k === 'zanr' && !m.zanry)).length
      + (stav.razeni !== 'nove' ? 1 : 0);
    prepni.textContent = aktivni ? `Filtrovat (${aktivni})` : 'Filtrovat';
  }

  function nactiLajky() {
    if (lajky || nacitamLajky) return;
    nacitamLajky = true;
    const ids = vse.map((p) => p.id);
    const davky: string[][] = [];
    for (let i = 0; i < ids.length; i += 20) davky.push(ids.slice(i, i + 20));
    Promise.all(davky.map((d) => fetch(`${m.lajkyApi}?${d.map((id) => `id=${encodeURIComponent(id)}`).join('&')}`, { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json() : {})).catch(() => ({}))))
      .then((vysledky) => {
        lajky = new Map(Object.entries(Object.assign({}, ...vysledky)).map(([k, v]) => [k, Number(v) || 0]));
        for (const [id, el] of prvek) {
          const n = lajky.get(id) ?? 0;
          const podpis = el.querySelector('.podpis');
          if (podpis && n > 0 && !podpis.querySelector('.karta-lajky')) {
            podpis.insertAdjacentHTML('beforeend', `<span class="karta-lajky"> · ♥ ${n}</span>`);
          }
        }
        nacitamLajky = false;
        vykresli();
      });
  }

  function odkazStrany(n: number) { return location.pathname + zapisStav({ ...stav, strana: n }); }

  function vykresli() {
    if (stav.razeni === 'lajky') nactiLajky();
    const { vsechny, stran, strana, naStrance } = vyber(vse, stav, lajky ?? undefined);
    stav.strana = strana;
    nakresliVolby();
    seznam.replaceChildren(...naStrance.map((p) => prvek.get(p.id)!));
    seznam.classList.toggle('lajky-nactene', Boolean(lajky));
    pocet.textContent = vsechny.length === 0 ? ''
      : `${tvar(vsechny.length, 'text', 'texty', 'textů')}${stran > 1 ? ` · strana ${strana} z ${stran}` : ''}`
        + (stav.razeni === 'lajky' && !lajky ? ' · načítám lajky…' : '');
    const prazdno = $('[data-prazdno]');
    prazdno.hidden = vsechny.length > 0;
    strankovani.innerHTML = stran > 1 ? [
      strana > 1 ? `<a href="${esc(odkazStrany(strana - 1))}" data-strana="${strana - 1}" rel="prev">← Předchozí</a>` : '<span></span>',
      `<span class="strana">${strana} / ${stran}</span>`,
      strana < stran ? `<a href="${esc(odkazStrany(strana + 1))}" data-strana="${strana + 1}" rel="next" class="tlacitko">Další →</a>` : '<span></span>',
    ].join('') : '';
    m.poVykresleni?.(stav, vsechny);
  }

  // push = nový záznam v historii (Zpět vrátí předchozí filtr). Psaní do hledání historii nezahlcuje.
  function zmen(zmena: Partial<Stav>, push = true) {
    stav = { ...stav, strana: 1, ...zmena };
    const url = location.pathname + zapisStav(stav) + location.hash;
    if (push) history.pushState(null, '', url); else history.replaceState(null, '', url);
    vykresli();
  }

  let casovac: ReturnType<typeof setTimeout> | undefined;
  hledat.addEventListener('input', () => {
    clearTimeout(casovac);
    casovac = setTimeout(() => zmen({ q: hledat.value }, false), 200);
  });
  koren.querySelector('form')?.addEventListener('submit', (e) => { e.preventDefault(); clearTimeout(casovac); zmen({ q: hledat.value }, false); });
  forma.addEventListener('change', () => zmen({ forma: forma.value }));
  autor.addEventListener('change', () => zmen({ autor: autor.value }));
  vyzva.addEventListener('change', () => zmen({ vyzva: vyzva.value || 'ano' }));
  jenVyzvy.addEventListener('click', () => zmen({ vyzva: stav.vyzva ? '' : 'ano' }));
  razeni.addEventListener('change', () => zmen({ razeni: razeni.value as Razeni }));
  zanry.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-zanr]');
    if (b) zmen({ zanr: b.dataset.zanr || '' });
  });
  koren.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const a = t.closest<HTMLAnchorElement>('a[data-strana]');
    if (a) {
      e.preventDefault();
      stav = { ...stav, strana: Number(a.dataset.strana) };
      history.pushState(null, '', odkazStrany(stav.strana));
      vykresli();
      koren.scrollIntoView({ block: 'start' });
    } else if (t.closest('[data-zrusit]')) {
      hledat.value = '';
      zmen({ ...PRAZDNY, razeni: stav.razeni });
    }
  });
  prepni.addEventListener('click', () => {
    const otevreno = panel.classList.toggle('otevreny');
    prepni.setAttribute('aria-expanded', String(otevreno));
  });
  addEventListener('popstate', () => { stav = ctiStav(location.search); hledat.value = stav.q; vykresli(); });

  koren.classList.add('zapojeny');
  vykresli();
}

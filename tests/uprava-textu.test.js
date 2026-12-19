// Úprava názvu a textu ve správě (Ke schválení i Publikované) a e-mail autorovi s oslovením v 5. pádě.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { falesneKV, json, get } from './pomocnici.js';
import { onRequestPost as frontaPost, nastavNazev, nazevZHlavicky } from '../functions/sprava/fronta.js';
import { onRequestGet as pubGet, onRequestPost as pubPost, vyzvaZHlavicky } from '../functions/sprava/publikovane.js';
import { vyzvaZVolby } from '../functions/_vyzva.js';
import { onRequestPost as emailyPost, onRequestGet as emailyGet } from '../functions/sprava/texty-emailu.js';
import { zpravaAutorovi, vychoziTexty, maZavorku } from '../src/lib/texty-emailu.js';

const REPO = 'klub/web';
const ID = '2026-12-15-lampa-ab12';
const b64 = (s) => Buffer.from(s).toString('base64');
const zB64 = (s) => Buffer.from(s, 'base64').toString();
let env, volani, soubory;

// Falešný GitHub: soubory (cesta → obsah, sha), PR 9 z větve text/<ID>.
function falesnyGithub() {
  volani = [];
  vi.stubGlobal('fetch', vi.fn(async (url, opt = {}) => {
    const metoda = opt.method || 'GET';
    const telo = opt.body ? JSON.parse(opt.body) : null;
    const u = String(url);
    volani.push({ url: u, metoda, telo });
    const ok = (d, s = 200) => new Response(JSON.stringify(d), { status: s });
    if (u.startsWith('https://api.resend.com')) return ok({ id: 'm1' });
    const cesta = u.replace(`https://api.github.com/repos/${REPO}`, '').split('?')[0];
    const pr = {
      number: 9, state: 'open', title: 'Nový text: Lampa', head: { ref: `text/${ID}`, repo: { full_name: REPO } },
      body: `<!-- meta: ${JSON.stringify({ nazev: 'Lampa', autor: 'Eva', email: 'eva@example.cz' })} -->`,
    };
    if (cesta === '/pulls/9') return ok(pr);
    if (cesta === '/pulls/9/files') return ok([{ filename: `src/content/texty/${ID}.md` }]);
    if (cesta === '/pulls/9/merge') return ok({ merged: true });
    const slozka = cesta.match(/^\/contents\/(src\/content\/[a-z]+)$/);
    if (slozka) {
      const v = Object.keys(soubory).filter((p) => p.startsWith(`${slozka[1]}/`));
      return v.length ? ok(v.map((path) => ({ type: 'file', name: path.split('/').pop(), path, sha: soubory[path].sha }))) : ok({}, 404);
    }
    const soubor = cesta.match(/^\/contents\/(.+\.md)$/);
    if (soubor && soubory[soubor[1]]) {
      const s = soubory[soubor[1]];
      if (metoda === 'GET') return ok({ sha: s.sha, content: b64(s.obsah) });
      if (telo.sha !== s.sha) return ok({ message: 'conflict' }, 409);
      soubory[soubor[1]] = { sha: `${s.sha}+`, obsah: zB64(telo.content) };
      return ok({});
    }
    return ok({}, 404);
  }));
}
const put = () => volani.filter((v) => v.metoda === 'PUT' && v.url.includes('/contents/'));

beforeEach(() => {
  soubory = {
    [`src/content/texty/${ID}.md`]: { sha: 's1', obsah: '---\nnazev: "Lampa"\nautor: "Eva"\n---\n\nSvětlo blikalo.\n' },
    'src/content/skryte/most.md': { sha: 'm1', obsah: '---\nnazev: Most\nautor: "Jan"\n---\n\nVoda.\n' },
  };
  falesnyGithub();
  env = {
    GITHUB_TOKEN: 't', GITHUB_REPO: REPO, SITE_URL: 'https://krajkachilli.cz',
    RESEND_API_KEY: 'r', ODESILATEL: 'Krajka & chilli <klub@example.cz>', ODPOVEDI_NA: 'k@example.cz',
    PISU: falesneKV(),
    ZAVES: falesneKV({
      index: JSON.stringify([{ id: 'z1', nazev: 'Hedvábí', autor: 'Ona', vydano: 20, slov: 2 }]),
      'text:z1': JSON.stringify({ id: 'z1', nazev: 'Hedvábí', autor: 'Ona', vydano: 20, slov: 2, text: 'tajné tělo' }),
      'cekajici:z2': JSON.stringify({ id: 'z2', nazev: 'Noc', autor: 'Ona', email: 'o@example.cz', text: 'a b', prijato: 1 }),
    }),
  };
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('Hlavička textu', () => {
  it('přepíše název a umí ho přečíst s uvozovkami i bez', () => {
    expect(nastavNazev('nazev: "A"\nautor: "B"', 'Nový „název“')).toBe('nazev: "Nový „název“"\nautor: "B"');
    expect(nastavNazev('autor: "B"', 'X')).toBe('nazev: "X"\nautor: "B"');
    expect(nazevZHlavicky('nazev: "Až \\"se\\""\nautor: x')).toBe('Až "se"');
    expect(nazevZHlavicky('nazev: Most')).toBe('Most');
  });
});

describe('Ke schválení: úprava názvu', () => {
  it('běžný text: nový název v hlavičce i v commitu, tělo beze změny', async () => {
    const r = await frontaPost({ request: json('/sprava/fronta', { akce: 'schvalit', zdroj: 'web', id: ID, pr: 9, text: 'Světlo blikalo.', nazev: '  Lampa  v noci ' }), env });
    expect((await r.json()).ok).toBe(true);
    expect(put()).toHaveLength(1);
    expect(zB64(put()[0].telo.content)).toBe('---\nnazev: "Lampa v noci"\nautor: "Eva"\n---\n\nSvětlo blikalo.\n');
    expect(volani.find((v) => v.url.endsWith('/merge')).telo.commit_title).toBe('Vydáno: Lampa v noci (Eva)');
  });
  it('Za závěsem: nový název a text, přepočítaná slova, v indexu bez e-mailu', async () => {
    await frontaPost({ request: json('/sprava/fronta', { akce: 'schvalit', zdroj: 'zaves', id: 'z2', text: 'jedna dvě tři', nazev: 'Bílá noc' }), env });
    const t = JSON.parse(await env.ZAVES.get('text:z2'));
    expect(t).toMatchObject({ nazev: 'Bílá noc', text: 'jedna dvě tři', slov: 3 });
    expect(t.email).toBeUndefined();
    expect(JSON.parse(await env.ZAVES.get('index')).find((x) => x.id === 'z2').nazev).toBe('Bílá noc');
  });
});

describe('Publikované: úprava názvu a textu', () => {
  it('běžný text: načte, uloží commitem do hlavní větve se sha', async () => {
    const d = await (await pubGet({ request: get(`/sprava/publikovane?zdroj=web&id=${ID}`), env })).json();
    expect(d).toEqual({ nazev: 'Lampa', text: 'Světlo blikalo.', verze: 's1', vyzva: '', vyzvaDatum: '', vyzvaTyp: '' });
    const r = await pubPost({ request: json('/sprava/publikovane', { akce: 'upravit', zdroj: 'web', id: ID, nazev: 'Lampa II', text: 'Tma.\r\n', verze: 's1' }), env });
    expect(await r.json()).toMatchObject({ ok: true });
    expect(soubory[`src/content/texty/${ID}.md`].obsah).toBe('---\nnazev: "Lampa II"\nautor: "Eva"\n---\n\nTma.\n');
    expect(put()[0].telo.branch).toBeUndefined(); // výchozí větev
  });
  it('skrytý text jde upravit taky', async () => {
    await pubPost({ request: json('/sprava/publikovane', { akce: 'upravit', zdroj: 'web', id: 'most', nazev: 'Most', text: 'Řeka.' }), env });
    expect(soubory['src/content/skryte/most.md'].obsah).toBe('---\nnazev: "Most"\nautor: "Jan"\n---\n\nŘeka.\n');
  });
  it('mezitím změněný text nepřepíše', async () => {
    const r = await pubPost({ request: json('/sprava/publikovane', { akce: 'upravit', zdroj: 'web', id: ID, nazev: 'X', text: 'Y', verze: 'stara' }), env });
    expect(r.status).toBe(409);
    expect(put()).toHaveLength(0);
  });
  it('prázdný název nebo text odmítne', async () => {
    const r = await pubPost({ request: json('/sprava/publikovane', { akce: 'upravit', zdroj: 'web', id: ID, nazev: ' ', text: 'Y' }), env });
    expect(r.status).toBe(400);
  });
  it('Za závěsem: přepíše text i index, lajky nechá', async () => {
    await env.ZAVES.put('lajk:z1', '{"n":3}');
    const d = await (await pubGet({ request: get('/sprava/publikovane?zdroj=zaves&id=z1'), env })).json();
    expect(d.text).toBe('tajné tělo');
    const r = await pubPost({ request: json('/sprava/publikovane', { akce: 'upravit', zdroj: 'zaves', id: 'z1', nazev: 'Samet', text: 'nové tajné tělo', verze: d.verze }), env });
    expect(r.status).toBe(200);
    expect(JSON.parse(await env.ZAVES.get('text:z1'))).toMatchObject({ nazev: 'Samet', text: 'nové tajné tělo', slov: 3 });
    const index = JSON.parse(await env.ZAVES.get('index'));
    expect(index[0]).toMatchObject({ id: 'z1', nazev: 'Samet', slov: 3 });
    expect(JSON.stringify(index)).not.toContain('tajné');
    expect(await env.ZAVES.get('lajk:z1')).toBe('{"n":3}');
    const znovu = await pubPost({ request: json('/sprava/publikovane', { akce: 'upravit', zdroj: 'zaves', id: 'z1', nazev: 'X', text: 'Y', verze: d.verze }), env });
    expect(znovu.status).toBe(409);
  });
});

describe('Publikované: výzva u vydaného textu (výběr za celý měsíc)', () => {
  const KAL = (datum, typ) => vyzvaZVolby(`${datum}|${typ}`, { jenNedavne: false }).vyzva;
  it('běžný text: přidá výzvu z kalendáře (text dopočítá server), pak ji změní a odebere', async () => {
    const r = await pubPost({ request: json('/sprava/publikovane', { akce: 'upravit', zdroj: 'web', id: ID, nazev: 'Lampa', text: 'Světlo blikalo.', vyzva: '2026-12-01|vecer' }), env });
    expect(await r.json()).toMatchObject({ ok: true });
    const obsah = soubory[`src/content/texty/${ID}.md`].obsah;
    expect(obsah).toContain(`vyzva: ${JSON.stringify(KAL('2026-12-01', 'vecer'))}`);
    expect(obsah).toContain('vyzvaDatum: "2026-12-01"\nvyzvaTyp: vecer');
    expect(obsah).toContain('vyzvaDne: true');
    const d = await (await pubGet({ request: get(`/sprava/publikovane?zdroj=web&id=${ID}`), env })).json();
    expect(d).toMatchObject({ vyzva: KAL('2026-12-01', 'vecer'), vyzvaDatum: '2026-12-01', vyzvaTyp: 'vecer' });

    await pubPost({ request: json('/sprava/publikovane', { akce: 'upravit', zdroj: 'web', id: ID, nazev: 'Lampa', text: 'Světlo blikalo.', vyzva: '2026-12-02|rano', verze: d.verze }), env });
    const zmena = soubory[`src/content/texty/${ID}.md`].obsah;
    expect(zmena.match(/^vyzva:/gm)).toHaveLength(1);
    expect(zmena).toContain('vyzvaDatum: "2026-12-02"\nvyzvaTyp: rano');

    await pubPost({ request: json('/sprava/publikovane', { akce: 'upravit', zdroj: 'web', id: ID, nazev: 'Lampa', text: 'Světlo blikalo.', vyzva: '' }), env });
    const bez = soubory[`src/content/texty/${ID}.md`].obsah;
    expect(bez).not.toMatch(/^vyzva(Datum|Typ)?:/m);
    expect(bez).toContain('vyzvaDne: false');
    expect(bez).toContain('\n---\n\nSvětlo blikalo.\n');
  });
  it('bez pole vyzva zůstane výzva beze změny, stejná výzva nic necommitne', async () => {
    await pubPost({ request: json('/sprava/publikovane', { akce: 'upravit', zdroj: 'web', id: ID, nazev: 'Lampa', text: 'Světlo blikalo.', vyzva: '2026-12-03|rano' }), env });
    const po = soubory[`src/content/texty/${ID}.md`].obsah;
    await pubPost({ request: json('/sprava/publikovane', { akce: 'upravit', zdroj: 'web', id: ID, nazev: 'Lampa', text: 'Světlo blikalo.' }), env });
    await pubPost({ request: json('/sprava/publikovane', { akce: 'upravit', zdroj: 'web', id: ID, nazev: 'Lampa', text: 'Světlo blikalo.', vyzva: '2026-12-03|rano' }), env });
    expect(soubory[`src/content/texty/${ID}.md`].obsah).toBe(po);
    expect(put()).toHaveLength(1);
  });
  it('vlastní text výzvy z prohlížeče nebere, nesmysl a budoucí den odmítne', async () => {
    for (const vyzva of ['2026-12-01|obed', 'cokoli', { vyzva: 'Moje výzva' }, '2099-01-01|rano']) {
      const r = await pubPost({ request: json('/sprava/publikovane', { akce: 'upravit', zdroj: 'web', id: ID, nazev: 'Lampa', text: 'Světlo blikalo.', vyzva }), env });
      expect(r.status).toBe(400);
    }
    expect(put()).toHaveLength(0);
  });
  it('Za závěsem: výzva v záznamu i v indexu (filtr výzev), tělo ani e-mail v indexu ne', async () => {
    const d = await (await pubGet({ request: get('/sprava/publikovane?zdroj=zaves&id=z1'), env })).json();
    expect(d.vyzva).toBe('');
    const r = await pubPost({ request: json('/sprava/publikovane', { akce: 'upravit', zdroj: 'zaves', id: 'z1', nazev: 'Hedvábí', text: 'tajné tělo', verze: d.verze, vyzva: '2026-12-16|vecer' }), env });
    expect(r.status).toBe(200);
    const vyzva = { vyzva: KAL('2026-12-16', 'vecer'), vyzvaDatum: '2026-12-16', vyzvaTyp: 'vecer', vyzvaDne: true };
    expect(JSON.parse(await env.ZAVES.get('text:z1'))).toMatchObject({ ...vyzva, text: 'tajné tělo' });
    const index = JSON.parse(await env.ZAVES.get('index'));
    expect(index[0]).toMatchObject({ id: 'z1', ...vyzva });
    expect(JSON.stringify(index)).not.toContain('tajné');
    const seznam = await (await pubGet({ request: get('/sprava/publikovane'), env })).json();
    expect(seznam.texty.find((t) => t.id === 'z1')).toMatchObject({ vyzvaDatum: '2026-12-16', vyzvaTyp: 'vecer' });

    await pubPost({ request: json('/sprava/publikovane', { akce: 'upravit', zdroj: 'zaves', id: 'z1', nazev: 'Hedvábí', text: 'tajné tělo', vyzva: '' }), env });
    const bez = JSON.parse(await env.ZAVES.get('index'))[0];
    expect(bez.vyzva).toBeUndefined();
    expect(bez.vyzvaDne).toBe(false);
  });
  it('přečte výzvu z hlavičky i s datem bez uvozovek', () => {
    expect(vyzvaZHlavicky('nazev: X\nvyzva: "Pes \\"Ťap\\""\nvyzvaDatum: 2026-12-19\nvyzvaTyp: rano'))
      .toEqual({ vyzva: 'Pes "Ťap"', vyzvaDatum: '2026-12-19', vyzvaTyp: 'rano' });
    expect(vyzvaZHlavicky('nazev: X\nvyzvaDne: true')).toEqual({ vyzva: '', vyzvaDatum: '', vyzvaTyp: '' });
  });
});

describe('E-mail autorovi: editovatelné šablony s oslovením', () => {
  const h = { jmeno: 'Petr', nazev: 'Lampa', odkaz: 'https://krajkachilli.cz/texty/lampa/', poslat: 'https://krajkachilli.cz/poslat/' };
  it('výchozí schválení: oslovení v 5. pádě, název, odkaz, řádek pro osobní větu', () => {
    const z = zpravaAutorovi(vychoziTexty().autor, 'schvalit', h);
    expect(z.predmet).toBe('Tvůj text „Lampa“ je venku');
    expect(z.telo.startsWith('Ahoj Petře,\n\ndíky za „Lampa“.')).toBe(true);
    expect(z.telo).toContain(h.odkaz);
    expect(z.telo).toMatch(/kurátorka\nKrajka & chilli$/);
    expect(maZavorku(z.telo)).toBe(true);
  });
  it('bez jména zmizí oslovení i s mezerou, pseudonym zůstane', () => {
    expect(zpravaAutorovi(vychoziTexty().autor, 'zamitnout', { ...h, jmeno: '' }).telo.startsWith('Ahoj,\n\ndíky')).toBe(true);
    expect(zpravaAutorovi(vychoziTexty().autor, 'vratit', { ...h, jmeno: 'Černá vdova' }).telo.startsWith('Ahoj Černá vdova,')).toBe(true);
  });
  it('výchozí texty dodržují tone of voice: bez vykřičníků, pomlček a rodu v závorce', () => {
    for (const t of Object.values(vychoziTexty().autor)) {
      expect(t).not.toMatch(/!|–|—|\(a\)/);
    }
  });
  it('správa uloží upravenou šablonu a náhled ukáže oslovení', async () => {
    const post = async (telo) => (await emailyPost({ request: json('/sprava/texty-emailu', telo), env })).json();
    const d = await post({ akce: 'ulozit', typ: 'autor', klic: 'schvalit_telo', text: 'Čau {oslovení}, „{nazev}“ je venku.\n\n\n\nkurátorka' });
    expect(d.upraveno.autor).toEqual(['schvalit_telo']);
    expect(d.texty.autor.schvalit_telo).toBe('Čau {oslovení}, „{nazev}“ je venku.\n\nkurátorka');
    const n = await post({ akce: 'nahled', typ: 'autor', klic: 'schvalit_predmet', jmeno: 'Eva', texty: { schvalit_predmet: 'Hotovo, {oslovení}' } });
    expect(n.predmet).toBe('Hotovo, Evo');
    expect(n.html).toContain('Čau Evo, „Půlnoční tramvaj“ je venku.');
    const g = await (await emailyGet({ env })).json();
    expect(g.texty.autor.schvalit_telo).toContain('Čau {oslovení}');
  });
});

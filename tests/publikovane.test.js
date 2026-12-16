// Testy záložky Publikované ve správě (/sprava/publikovane): skrýt, obnovit, smazat
// veřejné texty (soubory na GitHubu) i Za závěsem (Cloudflare KV), včetně lajků a sérií.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { falesneKV, json, get, formular } from './pomocnici.js';
import { onRequestGet, onRequestPost } from '../functions/sprava/publikovane.js';
import { onRequestGet as zavesData } from '../functions/za-zavesem/data.js';

const REPO = 'klub/web';
let env;
let volani;
let repo; // cesta → sha blobu (stav hlavní větve)
let konfliktu; // kolikrát má PATCH ref selhat (někdo mezitím commitnul)

function falesnyGithub() {
  volani = [];
  vi.stubGlobal('fetch', vi.fn(async (url, opt = {}) => {
    const metoda = opt.method || 'GET';
    const telo = opt.body ? JSON.parse(opt.body) : null;
    const cesta = String(url).replace(`https://api.github.com/repos/${REPO}`, '');
    volani.push({ cesta, metoda, telo });
    const ok = (d, s = 200) => new Response(JSON.stringify(d), { status: s });
    if (cesta === '') return ok({ default_branch: 'main' });
    const slozka = cesta.match(/^\/contents\/(src\/content\/[a-z]+)$/);
    if (slozka) {
      const soubory = Object.entries(repo).filter(([p]) => p.startsWith(`${slozka[1]}/`));
      if (!soubory.length) return ok({ message: 'Not Found' }, 404);
      return ok(soubory.map(([path, sha]) => ({ type: 'file', name: path.split('/').pop(), path, sha })));
    }
    if (cesta === '/git/ref/heads/main') return ok({ object: { sha: 'c1' } });
    if (cesta === '/git/commits/c1') return ok({ tree: { sha: 't1' } });
    if (cesta === '/git/trees') return ok({ sha: 't2' });
    if (cesta === '/git/commits') return ok({ sha: 'c2' });
    if (cesta === '/git/refs/heads/main' && metoda === 'PATCH') {
      if (konfliktu-- > 0) return ok({ message: 'Update is not a fast forward' }, 422);
      const strom = volani.filter((v) => v.cesta === '/git/trees').at(-1).telo.tree;
      for (const z of strom) { if (z.sha === null) delete repo[z.path]; else repo[z.path] = z.sha; }
      return ok({});
    }
    return ok({ message: 'Not Found' }, 404);
  }));
}
const commity = () => volani.filter((v) => v.cesta === '/git/commits' && v.metoda === 'POST');

// Statický seznam z buildu (/sprava/texty.json) přes ASSETS
const assets = (seznam) => ({ fetch: async (u) => (String(u).endsWith('/sprava/texty.json') ? Response.json(seznam) : new Response('', { status: 404 })) });

beforeEach(() => {
  repo = {
    'src/content/texty/lampa.md': 'b-lampa',
    'src/content/texty/most-1.md': 'b-most1',
    'src/content/texty/most-2.md': 'b-most2',
    'src/content/skryte/README.txt': 'b-readme',
  };
  konfliktu = 0;
  falesnyGithub();
  env = {
    GITHUB_TOKEN: 't', GITHUB_REPO: REPO,
    PISU: falesneKV({ 'lajk:lampa': JSON.stringify({ n: 4, ip: {} }) }),
    ZAVES: falesneKV({
      index: JSON.stringify([{ id: 'z1', nazev: 'Hedvábí', autor: 'Ona', forma: 'povidka', vydano: 20, slov: 900 }]),
      'text:z1': JSON.stringify({ id: 'z1', nazev: 'Hedvábí', autor: 'Ona', forma: 'povidka', vydano: 20, slov: 900, text: 'tajné tělo' }),
      'lajk:z1': JSON.stringify({ n: 7, ip: {} }),
    }),
    ASSETS: assets([
      { id: 'lampa', stav: 'verejny', nazev: 'Lampa', autor: 'Eva', zanr: 'humor', forma: 'povidka', datum: 30, serie: '', dil: null, slov: 120 },
      { id: 'most-1', stav: 'verejny', nazev: 'Most I', autor: 'Jan', zanr: 'romantika', forma: 'na-pokracovani', datum: 10, serie: 'Most', dil: 1, slov: 500 },
      { id: 'most-2', stav: 'verejny', nazev: 'Most II', autor: 'Jan', zanr: 'romantika', forma: 'na-pokracovani', datum: 11, serie: 'most', dil: 2, slov: 600 },
    ]),
  };
});
afterEach(() => { vi.unstubAllGlobals(); });

const seznam = async () => (await (await onRequestGet({ request: get('/sprava/publikovane'), env })).json()).texty;
const akce = (telo) => onRequestPost({ request: json('/sprava/publikovane', telo), env });

describe('Publikované: seznam', () => {
  it('spojí veřejné texty z GitHubu a Za závěsem z KV, s lajky a sériemi, bez těla textu', async () => {
    const t = await seznam();
    expect(t.map((x) => x.id)).toEqual(['lampa', 'z1', 'most-2', 'most-1']); // od nejnovějšího
    expect(t.find((x) => x.id === 'lampa')).toMatchObject({ zdroj: 'web', stav: 'verejny', nazev: 'Lampa', lajku: 4, prestavuje: false });
    expect(t.find((x) => x.id === 'z1')).toMatchObject({ zdroj: 'zaves', stav: 'verejny', lajku: 7 });
    expect(t.find((x) => x.id === 'most-1').dilu).toBe(2); // série bez ohledu na velikost písmen
    expect(JSON.stringify(t)).not.toContain('tajné tělo');
  });

  it('pozná, že web ještě ukazuje starý stav (čeká na přestavbu)', async () => {
    repo['src/content/skryte/lampa.md'] = repo['src/content/texty/lampa.md'];
    delete repo['src/content/texty/lampa.md'];
    const lampa = (await seznam()).find((x) => x.id === 'lampa');
    expect(lampa).toMatchObject({ stav: 'skryty', prestavuje: true, nazev: 'Lampa' });
  });

  it('bez GitHubu ukáže aspoň Za závěsem a řekne proč', async () => {
    const d = await (await onRequestGet({ request: get('/sprava/publikovane'), env: { ...env, GITHUB_TOKEN: '' } })).json();
    expect(d.texty.map((x) => x.id)).toEqual(['z1']);
    expect(d.chyby[0]).toContain('GITHUB_TOKEN');
  });
});

describe('Publikované: veřejné texty', () => {
  it('Skrýt přesune soubor do src/content/skryte jedním commitem a lajky nechá', async () => {
    const r = await akce({ akce: 'skryt', zdroj: 'web', id: 'lampa' });
    expect(r.status).toBe(200);
    expect(commity()).toHaveLength(1);
    expect(repo['src/content/skryte/lampa.md']).toBe('b-lampa'); // stejný obsah, nic se nepřepisuje
    expect(repo['src/content/texty/lampa.md']).toBeUndefined();
    expect(await env.PISU.get('lajk:lampa')).not.toBeNull();
  });

  it('Obnovit vrátí skrytý text zpět na web', async () => {
    await akce({ akce: 'skryt', zdroj: 'web', id: 'lampa' });
    const r = await akce({ akce: 'obnovit', zdroj: 'web', id: 'lampa' });
    expect(r.status).toBe(200);
    expect(repo['src/content/texty/lampa.md']).toBe('b-lampa');
    expect(repo['src/content/skryte/lampa.md']).toBeUndefined();
  });

  it('Smazat odstraní soubor i lajky, ostatní díly série zůstanou', async () => {
    env.PISU.data.set('lajk:most-1', JSON.stringify({ n: 2, ip: {} }));
    const r = await akce({ akce: 'smazat', zdroj: 'web', id: 'most-1' });
    expect(r.status).toBe(200);
    expect(repo['src/content/texty/most-1.md']).toBeUndefined();
    expect(repo['src/content/texty/most-2.md']).toBe('b-most2');
    expect(await env.PISU.get('lajk:most-1')).toBeNull();
    expect(await env.PISU.get('lajk:lampa')).not.toBeNull();
  });

  it('jde smazat i skrytý text', async () => {
    await akce({ akce: 'skryt', zdroj: 'web', id: 'lampa' });
    await akce({ akce: 'smazat', zdroj: 'web', id: 'lampa' });
    expect(Object.keys(repo).filter((p) => p.includes('lampa'))).toEqual([]);
  });

  it('když mezitím přibyl jiný commit, zkusí to znovu nad novým stavem', async () => {
    konfliktu = 1;
    const r = await akce({ akce: 'skryt', zdroj: 'web', id: 'lampa' });
    expect(r.status).toBe(200);
    expect(commity()).toHaveLength(2);
    expect(repo['src/content/skryte/lampa.md']).toBe('b-lampa');
  });

  it('nesmyslné akce odmítne a nic necommitne', async () => {
    expect((await akce({ akce: 'obnovit', zdroj: 'web', id: 'lampa' })).status).toBe(409);
    expect((await akce({ akce: 'smazat', zdroj: 'web', id: 'neexistuje' })).status).toBe(404);
    expect((await akce({ akce: 'smazat', zdroj: 'web', id: '../_middleware' })).status).toBe(400);
    expect((await akce({ akce: 'vypalit', zdroj: 'web', id: 'lampa' })).status).toBe(400);
    expect((await akce({ akce: 'smazat', zdroj: 'jinde', id: 'lampa' })).status).toBe(400);
    expect((await onRequestPost({ request: formular('/sprava/publikovane', { akce: 'smazat', zdroj: 'web', id: 'lampa' }), env })).status).toBe(415);
    expect(commity()).toHaveLength(0);
  });
});

describe('Publikované: Za závěsem', () => {
  const index = async () => JSON.parse(await env.ZAVES.get('index')).map((t) => t.id);

  it('Skrýt zmizí členům hned (index i čtení), lajky zůstanou; Obnovit vrátí', async () => {
    expect((await akce({ akce: 'skryt', zdroj: 'zaves', id: 'z1' })).status).toBe(200);
    expect(await index()).toEqual([]);
    expect((await zavesData({ request: get('/za-zavesem/data?id=z1'), env })).status).toBe(404);
    expect(await env.ZAVES.get('lajk:z1')).not.toBeNull();
    expect((await seznam()).find((x) => x.id === 'z1')).toMatchObject({ stav: 'skryty', lajku: 7 });

    expect((await akce({ akce: 'obnovit', zdroj: 'zaves', id: 'z1' })).status).toBe(200);
    expect(await index()).toEqual(['z1']);
    expect(JSON.parse(await env.ZAVES.get('index'))[0].text).toBeUndefined(); // v indexu nikdy tělo
    expect((await zavesData({ request: get('/za-zavesem/data?id=z1'), env })).status).toBe(200);
  });

  it('Smazat odstraní text, index i lajky', async () => {
    expect((await akce({ akce: 'smazat', zdroj: 'zaves', id: 'z1' })).status).toBe(200);
    expect(await index()).toEqual([]);
    for (const k of ['text:z1', 'skryto:z1', 'lajk:z1']) expect(await env.ZAVES.get(k)).toBeNull();
  });

  it('neexistující text = 404', async () => {
    expect((await akce({ akce: 'smazat', zdroj: 'zaves', id: 'z9' })).status).toBe(404);
  });
});

// Přehled členů ve správě: souhrn, párování s autory, lajky, pozastavení e-mailů.
import { describe, it, expect, beforeEach } from 'vitest';
import { falesneKV, json, get } from './pomocnici.js';
import { onRequestGet as prehled } from '../functions/sprava/prehled.js';
import { onRequestPost as clenovePost } from '../functions/sprava/clenove.js';
import { onRequestGet as odberGet } from '../functions/api/odber.js';

const DEN = 24 * 60 * 60 * 1000;
let env;
const clen = (email, jmeno, stav, starsi = 1, frekvence = 'denne') =>
  env.PISU.put(`clen:${email}`, JSON.stringify({ email, jmeno, stav, frekvence, registrovano: Date.now() - starsi * DEN, token: `tok-${email}` }));

beforeEach(async () => {
  env = {
    EMAIL_KLIC: 'k', PISU: falesneKV(), ZAVES: falesneKV(),
    ASSETS: { fetch: async () => Response.json([
      { klic: 'eva-novakova', jmeno: 'Eva Nováková', slov: 900, posledni: Date.now() - 2 * DEN, texty: ['a', 'b'] },
      { klic: 'cizi-pero', jmeno: 'Cizí Pero', slov: 100, posledni: Date.now(), texty: ['c'] },
    ]) },
  };
  await clen('eva@x.cz', 'eva novakova', 'aktivni', 30);
  await clen('jan@x.cz', 'Jan', 'aktivni', 2, 'tydne');
  await clen('ola@x.cz', 'Ola', 'ceka', 1);
  await env.PISU.put('lajk:a', JSON.stringify({ n: 3, ip: {} }));
  await env.PISU.put('lajk:b', JSON.stringify({ n: 2, ip: {} }));
  await env.ZAVES.put('index', JSON.stringify([{ id: 'z', autor: 'Eva Nováková', slov: 50, vydano: Date.now() }]));
  await env.ZAVES.put('lajk:z', JSON.stringify({ n: 4, ip: {} }));
});

describe('Přehled členů', () => {
  it('spočítá souhrn a spáruje příspěvky podle jména bez diakritiky', async () => {
    const d = await (await prehled({ request: get('/sprava/prehled'), env })).json();
    expect(d.souhrn).toMatchObject({ aktivni: 2, ceka: 1, noviTyden: 2, denne: 1, tydne: 1, pisiciTyden: 1 });
    const eva = d.clenove.find((c) => c.email === 'eva@x.cz');
    expect(eva.prispevky).toMatchObject({ textu: 2, zaves: 1, slov: 950, lajku: 9 });
    expect(eva.token).toBeUndefined(); // tajný odkaz na odhlášení se do prohlížeče neposílá
    expect(d.autoriMimo.map((a) => a.jmeno)).toEqual(['Cizí Pero']);
  });

  it('pozastavený člen nedostává večerní e-mail, po obnovení zase ano', async () => {
    const prijemci = async () => (await (await odberGet({ request: get('/api/odber?klic=k'), env })).json()).map((c) => c.email);
    await clenovePost({ request: json('/sprava/clenove', { akce: 'pozastavit', email: 'jan@x.cz' }), env });
    expect(await prijemci()).not.toContain('jan@x.cz');
    expect((await (await prehled({ request: get('/sprava/prehled'), env })).json()).souhrn.pozastaveno).toBe(1);
    await clenovePost({ request: json('/sprava/clenove', { akce: 'obnovit', email: 'jan@x.cz' }), env });
    expect(await prijemci()).toContain('jan@x.cz');
  });

  it('změní frekvenci, čekajícího člena pozastavit nejde', async () => {
    await clenovePost({ request: json('/sprava/clenove', { akce: 'tydne', email: 'eva@x.cz' }), env });
    expect(JSON.parse(env.PISU.data.get('clen:eva@x.cz')).frekvence).toBe('tydne');
    const r = await clenovePost({ request: json('/sprava/clenove', { akce: 'pozastavit', email: 'ola@x.cz' }), env });
    expect(r.status).toBe(400);
  });

  it('bez statického souboru autorů ukáže aspoň členy', async () => {
    const d = await (await prehled({ request: get('/sprava/prehled'), env: { ...env, ASSETS: undefined } })).json();
    expect(d.clenove).toHaveLength(3);
  });
});

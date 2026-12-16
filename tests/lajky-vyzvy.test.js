// Výzva dne (rotace podle data) a lajky (počty v KV, limit na IP, Za závěsem pod heslem).
import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { falesneKV, json, get } from './pomocnici.js';
import { vyzvaDne, indexVyzvy, datumPraha } from '../data/vyzva-dne.js';
import { onRequestGet as lajkyGet, onRequestPost as lajkyPost } from '../functions/api/lajky.js';
import { onRequestGet as zavesLajkyGet, onRequestPost as zavesLajkyPost } from '../functions/za-zavesem/lajky.js';
import { onRequest as middleware } from '../functions/_middleware.js';
import { MAX_NA_IP } from '../functions/_lajky.js';

const vyzvy = JSON.parse(readFileSync('data/vyzvy.json', 'utf8'));

describe('Výzva dne', () => {
  it('15. 12. 2026 začíná pouliční lampou', () => {
    expect(vyzvaDne(vyzvy, '2026-12-15')).toMatch(/pouliční lampy/);
  });
  it('každý den další výzva, po konci seznamu znovu od začátku', () => {
    const start = indexVyzvy(vyzvy, '2026-12-15');
    expect(indexVyzvy(vyzvy, '2026-12-16')).toBe((start + 1) % vyzvy.length);
    expect(indexVyzvy(vyzvy, '2027-01-01')).toBe((start + 17) % vyzvy.length);
    const den = new Date(Date.UTC(2026, 11, 15 + vyzvy.length)).toISOString().slice(0, 10);
    expect(indexVyzvy(vyzvy, den)).toBe(start);
  });
  it('funguje i pro data před startem a přes změnu času', () => {
    expect(indexVyzvy(vyzvy, '2026-12-14')).toBe((indexVyzvy(vyzvy, '2026-12-15') - 1 + vyzvy.length) % vyzvy.length);
    expect(indexVyzvy(vyzvy, '2027-03-29') - indexVyzvy(vyzvy, '2027-03-28')).toBe(1);
  });
  it('sváteční výzva platí jen ve svůj den a rotaci neposune', () => {
    expect(vyzvaDne(vyzvy, '2026-12-24')).toMatch(/Štědrý večer/);
    expect(vyzvaDne(vyzvy, '2026-12-31')).toMatch(/Silvestr/);
    expect(vyzvaDne(vyzvy, '2027-01-02')).toBe(vyzvy[indexVyzvy(vyzvy, '2027-01-02')]);
    expect(indexVyzvy(vyzvy, '2026-12-27') - indexVyzvy(vyzvy, '2026-12-23')).toBe(4);
  });
  it('datum se bere v Praze, ne v UTC', () => {
    expect(datumPraha(new Date('2026-12-15T23:30:00Z'))).toBe('2026-12-16');
    expect(datumPraha(new Date('2026-12-15T19:00:00Z'))).toBe('2026-12-15');
  });
});

const ip = (adresa) => ({ 'CF-Connecting-IP': adresa });
let env;
beforeEach(() => {
  env = {
    PISU: falesneKV(), ZAVES: falesneKV({ 'text:hedvabi': '{"id":"hedvabi"}' }), EMAIL_KLIC: 'k', ZAVES_HESLO: 'h',
    ASSETS: { fetch: async (u) => new Response('', { status: new URL(u).pathname === '/texty/ukazka/' ? 200 : 404 }) },
  };
});

describe('Lajky veřejných textů', () => {
  it('lajk zvýší počet a GET ho vrátí', async () => {
    const r = await lajkyPost({ request: json('/api/lajky', { id: 'ukazka' }, 'POST', ip('1.1.1.1')), env });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ n: 1, novy: true });
    const g = await lajkyGet({ request: get('/api/lajky?id=ukazka&id=jiny'), env });
    expect(await g.json()).toEqual({ ukazka: 1, jiny: 0 });
  });
  it('z jedné IP nejvýš MAX_NA_IP lajků na text, jiná IP projde', async () => {
    for (let i = 0; i < MAX_NA_IP; i++) await lajkyPost({ request: json('/api/lajky', { id: 'ukazka' }, 'POST', ip('2.2.2.2')), env });
    const r = await lajkyPost({ request: json('/api/lajky', { id: 'ukazka' }, 'POST', ip('2.2.2.2')), env });
    expect(r.status).toBe(429);
    expect((await r.json()).n).toBe(MAX_NA_IP);
    const jina = await lajkyPost({ request: json('/api/lajky', { id: 'ukazka' }, 'POST', ip('3.3.3.3')), env });
    expect((await jina.json()).n).toBe(MAX_NA_IP + 1);
  });
  it('IP se neukládá v čitelné podobě', async () => {
    await lajkyPost({ request: json('/api/lajky', { id: 'ukazka' }, 'POST', ip('9.8.7.6')), env });
    expect(env.PISU.data.get('lajk:ukazka')).not.toContain('9.8.7.6');
  });
  it('neexistující text nebo podivné id odmítne a nic nezapíše', async () => {
    for (const id of ['neexistuje', '../x', '', 42]) {
      const r = await lajkyPost({ request: json('/api/lajky', { id }, 'POST', ip('1.1.1.1')), env });
      expect(r.status, String(id)).toBe(404);
    }
    expect(env.PISU.data.size).toBe(0);
  });
  it('bez JSON hlavičky odmítne (formulář z cizího webu)', async () => {
    const req = new Request('https://test.local/api/lajky', { method: 'POST', body: 'id=ukazka', headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
    expect((await lajkyPost({ request: req, env })).status).toBe(415);
  });
  it('přetížené KV vrátí 503 místo pádu', async () => {
    env.PISU.put = async () => { throw new Error('429 Too Many Requests'); };
    const r = await lajkyPost({ request: json('/api/lajky', { id: 'ukazka' }, 'POST', ip('1.1.1.1')), env });
    expect(r.status).toBe(503);
  });
});

describe('Lajky Za závěsem', () => {
  it('bez hesla middleware lajky nepustí', async () => {
    const r = await middleware({ request: get('/za-zavesem/lajky?id=hedvabi'), env, next: () => new Response('x') });
    expect(r.status).toBe(303);
  });
  it('lajk se uloží do ZAVES, ne do veřejného KV', async () => {
    const r = await zavesLajkyPost({ request: json('/za-zavesem/lajky', { id: 'hedvabi' }, 'POST', ip('1.1.1.1')), env });
    expect(await r.json()).toEqual({ n: 1, novy: true });
    expect(env.ZAVES.data.has('lajk:hedvabi')).toBe(true);
    expect(env.PISU.data.size).toBe(0);
    expect(await (await zavesLajkyGet({ request: get('/za-zavesem/lajky?id=hedvabi'), env })).json()).toEqual({ hedvabi: 1 });
  });
  it('veřejný text za závěsem lajknout nejde a naopak', async () => {
    expect((await zavesLajkyPost({ request: json('/za-zavesem/lajky', { id: 'ukazka' }, 'POST', ip('1.1.1.1')), env })).status).toBe(404);
    expect((await lajkyPost({ request: json('/api/lajky', { id: 'hedvabi' }, 'POST', ip('1.1.1.1')), env })).status).toBe(404);
  });
});

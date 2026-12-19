// Odpověď na výzvu dne: formulář uloží text, datum a typ výzvy (PR i Za závěsem), správa ji umí změnit nebo odebrat.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { falesneKV, formular, json } from './pomocnici.js';
import { onRequestPost as poslat } from '../functions/api/poslat.js';
import { onRequestPost as frontaPost } from '../functions/sprava/fronta.js';
import { vyzvaZVolby, nastavVyzvu } from '../functions/_vyzva.js';
import { volbyVyzev, rozeberVolbu, popisOdpovedi, datumPraha, predchoziDen, vyzvaDne, ranniVyzva } from '../data/vyzva-dne.js';
import { vecerniEmail, ranniEmail } from '../src/lib/email-ramec.js';
import KAL from '../data/kalendar-vyzev.json';
import ZALOHA from '../data/vyzvy.json';
import ZALOHA_RANO from '../data/vyzvy-rano.json';

const zB64 = (s) => Buffer.from(s, 'base64').toString();
const dnes = datumPraha();
const vcera = predchoziDen(dnes);
let env, volani;

beforeEach(() => {
  volani = [];
  vi.stubGlobal('fetch', vi.fn(async (url, opt = {}) => {
    volani.push({ url: String(url), metoda: opt.method || 'GET', telo: opt.body ? JSON.parse(opt.body) : null });
    const u = String(url);
    if (u.endsWith('/repos/a/b')) return Response.json({ default_branch: 'main' });
    if (u.includes('/git/ref/heads/')) return Response.json({ object: { sha: 'x' } });
    return Response.json({});
  }));
  env = { GITHUB_TOKEN: 't', GITHUB_REPO: 'a/b', ZAVES: falesneKV(), PISU: falesneKV() };
});
afterEach(() => { vi.unstubAllGlobals(); });

const zaklad = (navic = {}) => ({ nazev: 'Ponožky', autor: 'Eva', zanr: 'humor', forma: 'mikropovidka', text: 'Kde je třetí?', ...navic });
const souborPr = () => zB64(volani.find((v) => v.metoda === 'PUT' && v.url.includes('/contents/')).telo.content);

describe('Volby výzev', () => {
  it('dnes a včera, ráno a večer, stejný text jako web a e-maily', () => {
    const v = volbyVyzev(KAL.dny, ZALOHA, ZALOHA_RANO, '2026-12-19');
    expect(v.map((x) => x.hodnota)).toEqual(['2026-12-19|rano', '2026-12-19|vecer', '2026-12-18|rano', '2026-12-18|vecer']);
    expect(v[0].text).toBe(KAL.dny['2026-12-19'].rano);
    expect(v[3].text).toBe(KAL.dny['2026-12-18'].vecer);
  });
  it('přes přelom roku a mimo kalendář záložní rotace', () => {
    expect(predchoziDen('2027-01-01')).toBe('2026-12-31');
    const v = volbyVyzev({}, ZALOHA, ZALOHA_RANO, '2030-03-01');
    expect(v[1].text).toBe(vyzvaDne({}, ZALOHA, '2030-03-01'));
    expect(v[2]).toMatchObject({ datum: '2030-02-28', typ: 'rano', text: ranniVyzva({}, ZALOHA_RANO, '2030-02-28') });
  });
  it('rozebere jen platnou hodnotu', () => {
    expect(rozeberVolbu('2026-12-19|rano')).toEqual({ datum: '2026-12-19', typ: 'rano' });
    for (const zla of ['', '2026-12-19', '2026-12-19|poledne', 'x|rano', '2026-12-19|rano<script>']) expect(rozeberVolbu(zla)).toBeNull();
  });
  it('popis štítku s datem a typem', () => {
    expect(popisOdpovedi('2026-12-19', 'rano')).toBe('Odpověď na výzvu · 19. prosince 2026, ráno');
    expect(popisOdpovedi('2027-01-02', 'vecer')).toBe('Odpověď na výzvu · 2. ledna 2027, večer');
  });
  it('server bere ve formuláři jen dnešek a včerejšek, správa jakýkoli den', () => {
    expect(vyzvaZVolby(`${vcera}|vecer`)).toMatchObject({ vyzvaDatum: vcera, vyzvaTyp: 'vecer' });
    expect(vyzvaZVolby('2026-01-01|rano')).toBeNull();
    expect(vyzvaZVolby('2026-12-16|rano', { jenNedavne: false })).toEqual({ vyzva: KAL.dny['2026-12-16'].rano, vyzvaDatum: '2026-12-16', vyzvaTyp: 'rano' });
  });
});

describe('Formulář Poslat text', () => {
  it('běžný text: výzva v hlavičce .md i v popisu PR (text, datum, typ)', async () => {
    const r = await poslat({ request: formular('/api/poslat', zaklad({ vyzvaDne: 'ano', vyzvaVolba: `${dnes}|rano`, vyzva: 'podvržený text' })), env });
    expect(r.headers.get('Location')).toBe('/dekujeme/');
    const md = souborPr();
    const text = vyzvaZVolby(`${dnes}|rano`).vyzva;
    expect(md).toContain('vyzvaDne: true\n');
    expect(md).toContain(`vyzva: ${JSON.stringify(text)}\nvyzvaDatum: "${dnes}"\nvyzvaTyp: rano\n`);
    expect(md).not.toContain('podvržený');
    const pr = volani.find((v) => v.url.endsWith('/pulls')).telo.body;
    expect(JSON.parse(pr.match(/<!-- meta: (\{.*\}) -->/)[1])).toMatchObject({ vyzva: text, vyzvaDatum: dnes, vyzvaTyp: 'rano' });
  });
  it('bez zaškrtnutí žádná výzva, se starou volbou jen vyzvaDne', async () => {
    await poslat({ request: formular('/api/poslat', zaklad({ vyzvaVolba: `${dnes}|rano` })), env });
    expect(souborPr()).not.toMatch(/^vyzva(Datum|Typ)?:/m);
    expect(souborPr()).toContain('vyzvaDne: false');
    volani = [];
    await poslat({ request: formular('/api/poslat', zaklad({ vyzvaDne: 'ano', vyzvaVolba: '2020-01-01|rano' })), env });
    expect(souborPr()).toContain('vyzvaDne: true');
    expect(souborPr()).not.toMatch(/^vyzva:/m);
  });
  it('Za závěsem: výzva v KV záznamu', async () => {
    await poslat({ request: formular('/api/poslat', zaklad({ zanr: 'za-zavesem', dospely: 'ano', vyzvaDne: 'ano', vyzvaVolba: `${vcera}|vecer` })), env });
    const [klic] = [...env.ZAVES.data.keys()];
    expect(JSON.parse(env.ZAVES.data.get(klic))).toMatchObject({ vyzvaDne: true, vyzva: vyzvaZVolby(`${vcera}|vecer`).vyzva, vyzvaDatum: vcera, vyzvaTyp: 'vecer' });
  });
});

describe('Správa: změna a odebrání výzvy před vydáním', () => {
  it('hlavička .md: nastaví, přepíše a odebere', () => {
    const v = { vyzva: 'A "b"', vyzvaDatum: '2026-12-19', vyzvaTyp: 'vecer' };
    const s = nastavVyzvu('nazev: "X"\nvyzvaDne: false', v);
    expect(s).toBe('nazev: "X"\nvyzvaDne: true\nvyzva: "A \\"b\\""\nvyzvaDatum: "2026-12-19"\nvyzvaTyp: vecer');
    expect(nastavVyzvu(s, null)).toBe('nazev: "X"\nvyzvaDne: false');
  });
  it('Za závěsem: změní výzvu, pak odebere', async () => {
    const zaznam = { id: 'z1', nazev: 'Noc', autor: 'Ona', text: 'a b', prijato: 1, vyzvaDne: true, vyzva: 'stará', vyzvaDatum: '2026-12-15', vyzvaTyp: 'rano' };
    await env.ZAVES.put('cekajici:z1', JSON.stringify(zaznam));
    await frontaPost({ request: json('/sprava/fronta', { akce: 'schvalit', zdroj: 'zaves', id: 'z1', vyzva: '2026-12-16|vecer' }), env });
    expect(JSON.parse(await env.ZAVES.get('text:z1'))).toMatchObject({ vyzva: KAL.dny['2026-12-16'].vecer, vyzvaDatum: '2026-12-16', vyzvaTyp: 'vecer', vyzvaDne: true });

    await env.ZAVES.put('cekajici:z2', JSON.stringify({ ...zaznam, id: 'z2' }));
    await frontaPost({ request: json('/sprava/fronta', { akce: 'schvalit', zdroj: 'zaves', id: 'z2', vyzva: '' }), env });
    const t = JSON.parse(await env.ZAVES.get('text:z2'));
    expect(t.vyzvaDne).toBe(false);
    expect(t.vyzva).toBeUndefined();
    expect(t.vyzvaDatum).toBeUndefined();
  });
  it('nesmyslnou výzvu odmítne a nic nevydá', async () => {
    await env.ZAVES.put('cekajici:z3', JSON.stringify({ id: 'z3', nazev: 'N', autor: 'O', text: 'a', prijato: 1 }));
    const r = await frontaPost({ request: json('/sprava/fronta', { akce: 'schvalit', zdroj: 'zaves', id: 'z3', vyzva: 'zítra|rano' }), env });
    expect(r.status).toBe(400);
    expect(await env.ZAVES.get('cekajici:z3')).not.toBeNull();
  });
});

describe('E-maily: odkaz předvybere výzvu', () => {
  it('večerní a ranní tlačítko nese typ a den', () => {
    expect(vecerniEmail({ web: 'https://k.cz', vyzva: 'V', datum: 'sobota', den: '2026-12-19' })).toContain('https://k.cz/poslat/?vyzva=vecer&amp;den=2026-12-19');
    expect(ranniEmail({ web: 'https://k.cz', vyzva: 'R', datum: 'sobota', den: '2026-12-19' })).toContain('https://k.cz/poslat/?vyzva=rano&amp;den=2026-12-19');
  });
});

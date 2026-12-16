// Uvítací e-mail po schválení člena: obsah, Gmail dark mode, nastavení ve správě, chyby Resendu.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { falesneKV, formular, json, get } from './pomocnici.js';
import { uvitaciEmail, TIP } from '../src/lib/uvitani.js';
import { osloveni } from '../src/lib/sklonovani.js';
import { onRequestPost as registrace } from '../functions/api/registrace.js';
import { onRequestPost as clenovePost } from '../functions/sprava/clenove.js';
import { onRequestGet as uvitaniGet, onRequestPost as uvitaniPost } from '../functions/sprava/uvitani.js';

const web = 'https://krajkachilli.cz';
const HESLO = 'krajka-2027';
let env, odeslane, resendOk;

beforeEach(() => {
  env = { PISU: falesneKV(), ZAVES_HESLO: HESLO, RESEND_API_KEY: 're_x', ODESILATEL: 'Krajka a chilli <ahoj@posta.krajkachilli.cz>', SITE_URL: `${web}/` };
  odeslane = [];
  resendOk = true;
  vi.stubGlobal('fetch', vi.fn(async (url, opt = {}) => {
    if (String(url).startsWith('https://api.resend.com')) {
      odeslane.push(JSON.parse(opt.body));
      return new Response(resendOk ? '{"id":"m1"}' : '{"message":"nope"}', { status: resendOk ? 200 : 500 });
    }
    return new Response('{}');
  }));
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const zaregistruj = (o = {}) => registrace({ request: formular('/api/registrace', { jmeno: 'Eva', email: 'eva@example.cz', frekvence: 'rano', souhlas: 'ano', vek: 'ano', ...o }), env });
const schval = (email = 'eva@example.cz') => clenovePost({ request: json('/sprava/clenove', { akce: 'schvalit', email }), env });
const clen = (email = 'eva@example.cz') => JSON.parse(env.PISU.data.get(`clen:${email}`));

describe('Oslovení (5. pád)', () => {
  it('skloňuje běžná jména', () => {
    const vzory = {
      Eva: 'Evo', Klára: 'Kláro', Honza: 'Honzo', Marie: 'Marie', Lucie: 'Lucie', Jiří: 'Jiří', Hugo: 'Hugo',
      Petr: 'Petře', Alexandr: 'Alexandře', Igor: 'Igore', Tomáš: 'Tomáši', Ondřej: 'Ondřeji', Max: 'Maxi',
      Marek: 'Marku', Zdeněk: 'Zdeňku', Vojtěch: 'Vojtěchu', Dominik: 'Dominiku', Jan: 'Jane', Michal: 'Michale',
      Karel: 'Karle', Pavel: 'Pavle', Daniel: 'Danieli', Marcel: 'Marceli', Ruth: 'Ruth', EVA: 'EVO',
    };
    for (const [z, na] of Object.entries(vzory)) expect(osloveni(z), z).toBe(na);
  });
  it('jméno a příjmení → jen křestní; pseudonymy a divné vstupy beze změny', () => {
    expect(osloveni('Klára Vítaná')).toBe('Kláro');
    expect(osloveni('  Jan   Novák ')).toBe('Jane');
    expect(osloveni('Černá vdova')).toBe('Černá vdova');
    expect(osloveni('Paní Z. z Brna')).toBe('Paní Z. z Brna');
    expect(osloveni('x1')).toBe('x1');
    expect(osloveni('')).toBe('');
  });
});

describe('Šablona uvítacího e-mailu', () => {
  const e = (o = {}) => uvitaciEmail({ web, jmeno: 'Eva', frekvence: 'obe', odberUrl: `${web}/odber/?t=abc`, muzaUrl: `${web}/pridej-se/?muza=xyz`, heslo: HESLO, ...o });

  it('obsahuje vše ze zadání: ráno/večer/obojí, psaní mimo výzvy, seriál, Poslat text, tip', () => {
    const { html, text, predmet } = e();
    expect(predmet).toBe('Evo, jsi součástí komunity. Vítej v Krajce a chilli');
    for (const s of ['Ranní espresso · 8:00', 'Večerní šálek čaje · 20:00', 'Obojí', 'Výzvy nejsou povinné', 'Na pokračování', 'Poslat text', 'Tip na první večer']) {
      expect(html, s).toContain(s);
    }
    expect(html).toContain(TIP);
    for (const s of ['Ranní espresso v 8:00', 'Večerní šálek čaje ve 20:00', 'Na pokračování', 'Poslat text', TIP]) expect(text, s).toContain(s);
  });
  it('vyznačí zvolenou frekvenci a dá odkaz na změnu', () => {
    expect(e({ frekvence: 'rano' }).html).toMatch(/Ranní espresso · 8:00<\/span><\/span><\/span> <span[^>]*>· tvoje volba/);
    expect(e().html).toContain('Teď máš: ráno v 8:00 i večer ve 20:00.');
    expect(e({ frekvence: 'tydne' }).html).toContain('Teď máš: jen nedělní souhrn.');
    expect(e().html).toContain(`href="${web}/odber/?t=abc"`);
    expect(e().text).toContain(`${web}/odber/?t=abc`);
  });
  it('heslo jen když je zapnuté', () => {
    expect(e().html).toContain(HESLO);
    expect(e().text).toContain(`Heslo: ${HESLO}`);
    const bez = e({ heslo: '' });
    expect(bez.html).not.toContain(HESLO);
    expect(bez.text).not.toContain(HESLO);
    expect(bez.html).toContain('To ti pošlu zvlášť.');
  });
  it('světlý Budoár s ochranou pro Gmail dark mode, bez vnořené ochrany textu', () => {
    const { html } = e();
    expect(html).toContain('<meta name="color-scheme" content="light only">');
    expect(html).toContain(`${web}/email/hlavicka-rano.jpg`);
    expect(html).toContain(`${web}/email/poslat-text-rano.png`);
    expect(html).not.toContain('dnes-pisu');
    expect(html).not.toContain('Dnes píšu');
    expect(html).toContain('u + .body .t1');
    let hloubka = 0, max = 0;
    for (const m of html.matchAll(/<span class="t1">|<\/span><\/span><\/span>/g)) {
      hloubka += m[0].startsWith('<span') ? 1 : -1;
      max = Math.max(max, hloubka);
    }
    expect(max).toBe(1);
    expect(hloubka).toBe(0);
  });
  it('escapuje jméno a heslo', () => {
    const { html } = e({ jmeno: '<b>Eva</b>', heslo: 'a<b' });
    expect(html).not.toContain('<b>Eva</b>');
    expect(html).toContain('&lt;b&gt;Eva&lt;/b&gt;');
    expect(html).toContain('a&lt;b');
  });
});

describe('Odeslání po schválení', () => {
  it('schválení pošle uvítání s heslem, odkazem na odběr a pozvánkou; podruhé už ne', async () => {
    await zaregistruj();
    const d = await (await schval()).json();
    expect(d).toMatchObject({ ok: true, uvitani: 'odeslano', clen: { stav: 'aktivni' } });
    expect(odeslane).toHaveLength(1);
    const m = odeslane[0];
    expect(m.to).toEqual(['eva@example.cz']);
    expect(m.subject).toBe('Evo, jsi součástí komunity. Vítej v Krajce a chilli');
    expect(m.html).toContain(HESLO);
    expect(m.html).toContain(`${web}/odber/?t=${clen().token}`);
    expect(m.html).toContain(`${web}/pridej-se/?muza=${clen().kod}`);
    expect(m.html).toContain('· tvoje volba');
    expect(clen().uvitano).toBeGreaterThan(0);
    expect(env.PISU.data.get(`emaily:${new Date().toISOString().slice(0, 10)}`)).toBe('1');

    await schval();
    expect(odeslane).toHaveLength(1);
  });

  it('vypnuté ve správě: schválí, ale nepošle; heslo jde vypnout zvlášť', async () => {
    await uvitaniPost({ request: json('/sprava/uvitani', { akce: 'nastaveni', zapnuto: false, heslo: false }), env });
    await zaregistruj();
    expect(await (await schval()).json()).toMatchObject({ ok: true, uvitani: 'vypnuto-ve-sprave' });
    expect(odeslane).toHaveLength(0);

    await uvitaniPost({ request: json('/sprava/uvitani', { akce: 'nastaveni', zapnuto: true, heslo: false }), env });
    expect(await (await uvitaniGet({ request: get('/sprava/uvitani'), env })).json()).toMatchObject({ nastaveni: { zapnuto: true, heslo: false }, resend: true, heslo: true });
    const r = await (await uvitaniPost({ request: json('/sprava/uvitani', { akce: 'poslat', email: 'eva@example.cz' }), env })).json();
    expect(r).toMatchObject({ ok: true, uvitani: 'odeslano' });
    expect(r.clen.token).toBeUndefined();
    expect(odeslane[0].html).not.toContain(HESLO);
    expect(odeslane[0].text).not.toContain(HESLO);
  });

  it('chyba Resendu ani chybějící Resend schválení nezastaví', async () => {
    resendOk = false;
    await zaregistruj();
    expect(await (await schval()).json()).toMatchObject({ ok: true, uvitani: 'chyba', clen: { stav: 'aktivni' } });
    expect(clen().uvitano).toBeUndefined();

    delete env.RESEND_API_KEY;
    await zaregistruj({ email: 'jan@example.cz', jmeno: 'Jan' });
    expect(await (await schval('jan@example.cz')).json()).toMatchObject({ ok: true, uvitani: 'vypnuto' });
  });

  it('obnovení pozastaveného člena uvítání neposílá', async () => {
    await zaregistruj();
    await uvitaniPost({ request: json('/sprava/uvitani', { akce: 'nastaveni', zapnuto: false, heslo: true }), env });
    await schval();
    await uvitaniPost({ request: json('/sprava/uvitani', { akce: 'nastaveni', zapnuto: true, heslo: true }), env });
    await clenovePost({ request: json('/sprava/clenove', { akce: 'pozastavit', email: 'eva@example.cz' }), env });
    const d = await (await schval()).json();
    expect(d.uvitani).toBeUndefined();
    expect(odeslane).toHaveLength(0);
  });

  it('záložní formulář vrátí výsledek uvítání v adrese', async () => {
    await zaregistruj();
    const r = await clenovePost({ request: formular('/sprava/clenove', { akce: 'schvalit', email: 'eva@example.cz' }), env });
    expect(r.headers.get('Location')).toBe('/sprava/?clen=schvalit&kdo=Eva&uvitani=odeslano#lide');
  });

  it('ručně nejde poslat čekajícímu ani neexistujícímu', async () => {
    await zaregistruj();
    expect((await uvitaniPost({ request: json('/sprava/uvitani', { akce: 'poslat', email: 'eva@example.cz' }), env })).status).toBe(400);
    expect((await uvitaniPost({ request: json('/sprava/uvitani', { akce: 'poslat', email: 'nikdo@example.cz' }), env })).status).toBe(404);
    expect(odeslane).toHaveLength(0);
  });

  it('náhled ve správě vrátí HTML a nic nepošle', async () => {
    const r = await uvitaniGet({ request: get('/sprava/uvitani?nahled=1'), env });
    expect(r.headers.get('Content-Type')).toContain('text/html');
    const h = await r.text();
    expect(h).toContain('Evo, jsi součástí komunity.');
    expect(h).toContain('<title>');
    expect(odeslane).toHaveLength(0);
  });
});

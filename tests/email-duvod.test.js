// Důvod chyby e-mailu z odpovědi Resendu (functions/_email.js): HTTP kód, zpráva, nápověda, bez klíče.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { posliEmail, duvodResendu } from '../functions/_email.js';

const env = (x = {}) => ({ RESEND_API_KEY: 're_tajny_klic_123456', ODESILATEL: 'Krajka a chilli <vecer@posta.krajkachilli.cz>', ...x });
const zprava = { komu: 'autor@example.cz', predmet: 'Ahoj', text: 'Text' };
afterEach(() => vi.unstubAllGlobals());

describe('důvod chyby e-mailu', () => {
  it('403 od Resendu: kód, zpráva i nápověda', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ statusCode: 403, message: 'The gmail.com domain is not verified.', name: 'validation_error' }), { status: 403 })));
    const info = {};
    expect(await posliEmail(env(), zprava, info)).toBe('chyba');
    expect(info.duvod).toContain('HTTP 403: The gmail.com domain is not verified.');
    expect(info.duvod).toContain('ODESILATEL');
  });

  it('nevypíše API klíč, i kdyby ho Resend vrátil', () => {
    const d = duvodResendu(401, JSON.stringify({ message: 'API key re_tajny_klic_123456 is invalid' }));
    expect(d).not.toContain('tajny');
    expect(d).toContain('HTTP 401');
    expect(d).toContain('RESEND_API_KEY');
  });

  it('neplatný ODESILATEL hlásí bez volání Resendu', async () => {
    const f = vi.fn();
    vi.stubGlobal('fetch', f);
    const info = {};
    expect(await posliEmail(env({ ODESILATEL: 'Krajka a chilli' }), zprava, info)).toBe('chyba');
    expect(info.duvod).toContain('ODESILATEL');
    expect(f).not.toHaveBeenCalled();
  });

  it('mezery kolem klíče a odesílatele ořízne', async () => {
    const f = vi.fn(async () => new Response('{"id":"m1"}'));
    vi.stubGlobal('fetch', f);
    expect(await posliEmail(env({ RESEND_API_KEY: ' re_abc \n', ODESILATEL: ' vecer@posta.krajkachilli.cz ', ODPOVEDI_NA: ' ahoj@krajkachilli.cz ' }), zprava)).toBe('odeslano');
    const [, opt] = f.mock.calls[0];
    expect(opt.headers.Authorization).toBe('Bearer re_abc');
    expect(JSON.parse(opt.body)).toMatchObject({ from: 'vecer@posta.krajkachilli.cz', reply_to: 'ahoj@krajkachilli.cz' });
  });

  it('síťová chyba nebo timeout vrátí důvod místo výjimky', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw Object.assign(new Error('x'), { name: 'TimeoutError' }); }));
    const info = {};
    expect(await posliEmail(env(), zprava, info)).toBe('chyba');
    expect(info.duvod).toContain('15 s');
  });
});

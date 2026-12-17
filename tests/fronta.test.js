// Testy jednotné fronty ke schválení (/sprava/fronta): GitHub PR i Za závěsem, e-maily autorům, heslo správy.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { falesneKV, formular, json, get } from './pomocnici.js';
import { onRequestGet as frontaGet, onRequestPost as frontaPost, metaZPopisu } from '../functions/sprava/fronta.js';
import { onRequestPost as spravaVstup } from '../functions/api/sprava-vstup.js';

const REPO = 'klub/web';
const ID = '2026-12-15-lampa-ab12';
const MD = `---\nnazev: "Lampa"\nautor: "Eva"\n---\n\nSvětlo blikalo.\n`;
const popis = (meta) => `**Autor:** Eva\n\n<!-- meta: ${JSON.stringify(meta)} -->`;
let env;
let volani;

// Falešný GitHub + Resend. Vrací odpovědi podle cesty a metody, všechna volání si pamatuje.
function falesnySvet({ souboru = [`src/content/texty/${ID}.md`], stav = 'open', merge = 200, sloucen = null } = {}) {
  volani = [];
  const pr = {
    number: 9, state: stav, merged_at: sloucen, title: 'Nový text: Lampa', created_at: '2026-12-15T10:00:00Z',
    head: { ref: `text/${ID}`, repo: { full_name: REPO } },
    body: popis({ nazev: 'Lampa', autor: 'Eva', email: 'eva@example.cz', zanr: 'humor', forma: 'povidka', slov: 2 }),
  };
  vi.stubGlobal('fetch', vi.fn(async (url, opt = {}) => {
    const metoda = opt.method || 'GET';
    const telo = opt.body ? JSON.parse(opt.body) : null;
    volani.push({ url: String(url), metoda, telo });
    const u = String(url);
    const ok = (d, s = 200) => new Response(JSON.stringify(d), { status: s });
    if (u.startsWith('https://api.resend.com')) return ok({ id: 'm1' });
    const cesta = u.replace(`https://api.github.com/repos/${REPO}`, '');
    if (cesta.startsWith('/pulls?')) return ok([pr, { ...pr, number: 3, head: { ref: 'jina-vetev', repo: { full_name: REPO } } }]);
    if (cesta === '/pulls/9' && metoda === 'GET') return ok(pr);
    if (cesta === '/pulls/9/files') return ok(souboru.map((filename) => ({ filename })));
    if (cesta.startsWith(`/contents/src/content/texty/${ID}.md`)) {
      return metoda === 'GET' ? ok({ sha: 'abc', content: Buffer.from(MD).toString('base64') }) : ok({});
    }
    if (cesta === '/pulls/9/merge') return ok({ merged: merge === 200 }, merge);
    if (cesta.startsWith('/issues?')) return ok([{ number: 4, body: 'x <!-- zaves:z1 -->' }, { number: 5, body: 'jiné' }]);
    return ok({});
  }));
}
const gh = (cast, metoda) => volani.filter((v) => v.url.includes(cast) && (!metoda || v.metoda === metoda));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout'] });
  env = {
    SPRAVA_HESLO: 'heslo-spravy', GITHUB_TOKEN: 't', GITHUB_REPO: REPO,
    RESEND_API_KEY: 'r', ODESILATEL: 'Krajka a chilli <klub@example.cz>', ODPOVEDI_NA: 'katerina@example.cz',
    ZAVES: falesneKV(), PISU: falesneKV(),
  };
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('Fronta: seznam', () => {
  it('spojí PR z formuláře a Za závěsem, cizí větve vynechá', async () => {
    falesnySvet();
    await env.ZAVES.put('cekajici:z1', JSON.stringify({ id: 'z1', nazev: 'Z', autor: 'Y', email: 'y@y.cz', text: 'tajné tělo', prijato: 5 }));
    const d = await (await frontaGet({ request: get('/sprava/fronta'), env })).json();
    expect(d.polozky.map((p) => p.id)).toEqual(['z1', ID]); // nejstarší první
    const web = d.polozky.find((p) => p.zdroj === 'web');
    expect(web).toMatchObject({ pr: 9, nazev: 'Lampa', email: 'eva@example.cz', zanr: 'humor' });
    expect(JSON.stringify(d)).not.toContain('tajné tělo'); // seznam nenese těla
    expect(d.email.zapnuto).toBe(true);
  });

  it('náhled textu z GitHubu vrátí tělo bez hlavičky', async () => {
    falesnySvet();
    const d = await (await frontaGet({ request: get(`/sprava/fronta?zdroj=web&id=${ID}`), env })).json();
    expect(d.text).toBe('Světlo blikalo.');
  });

  it('odmítne podivné id', async () => {
    falesnySvet();
    const r = await frontaGet({ request: get('/sprava/fronta?zdroj=web&id=../../etc'), env });
    expect(r.status).toBe(400);
  });

  it('bez GitHub tokenu ukáže srozumitelnou chybu, Za závěsem funguje dál', async () => {
    falesnySvet();
    await env.ZAVES.put('cekajici:z1', JSON.stringify({ id: 'z1', nazev: 'Z', autor: 'Y', text: 't', prijato: 5 }));
    const d = await (await frontaGet({ request: get('/sprava/fronta'), env: { ...env, GITHUB_TOKEN: '' } })).json();
    expect(d.polozky).toHaveLength(1);
    expect(d.chyby[0]).toContain('GITHUB_TOKEN');
  });

  it('čte i starší popis PR bez strojových dat', () => {
    expect(metaZPopisu('**Autor:** Eva\n**Kontakt:** (nevyplněn)\n**Žánr:** humor · **Forma:** povidka\n**Slov:** 12'))
      .toMatchObject({ autor: 'Eva', email: '', zanr: 'humor', forma: 'povidka', slov: 12 });
  });
});

describe('Fronta: běžné texty (GitHub)', () => {
  it('schválení s úpravou uloží nové tělo, sloučí PR, smaže větev a pošle poděkování', async () => {
    falesnySvet();
    const r = await frontaPost({
      request: json('/sprava/fronta', { akce: 'schvalit', zdroj: 'web', id: ID, pr: 9, text: 'Světlo zhaslo.', zprava: { predmet: 'Díky', telo: 'Ahoj Evo' } }),
      env,
    });
    expect(await r.json()).toEqual({ ok: true, email: 'odeslano' });
    const put = gh('/contents/', 'PUT')[0];
    expect(Buffer.from(put.telo.content, 'base64').toString()).toBe('---\nnazev: "Lampa"\nautor: "Eva"\n---\n\nSvětlo zhaslo.\n');
    expect(put.telo.sha).toBe('abc');
    expect(gh('/pulls/9/merge', 'PUT')[0].telo.merge_method).toBe('squash');
    expect(gh(`/git/refs/heads/text/${ID}`, 'DELETE')).toHaveLength(1);
    const mail = gh('api.resend.com')[0].telo;
    expect(mail).toMatchObject({ to: ['eva@example.cz'], subject: 'Díky', reply_to: 'katerina@example.cz' });
    expect(mail.text).not.toContain('Světlo'); // poděkování nenese text
  });

  it('beze změny textu nic nepřepisuje', async () => {
    falesnySvet();
    await frontaPost({ request: json('/sprava/fronta', { akce: 'schvalit', zdroj: 'web', id: ID, pr: 9, text: 'Světlo blikalo.' }), env });
    expect(gh('/contents/', 'PUT')).toHaveLength(0);
    expect(gh('api.resend.com')).toHaveLength(0); // bez zprávy žádný e-mail
  });

  it('vrácení zavře PR s komentářem a pošle autorovi i jeho text', async () => {
    falesnySvet();
    const r = await frontaPost({ request: json('/sprava/fronta', { akce: 'vratit', zdroj: 'web', id: ID, pr: 9, zprava: { predmet: 'Úprava', telo: 'Zkrať úvod.' } }), env });
    expect((await r.json()).email).toBe('odeslano');
    expect(gh('/pulls/9', 'PATCH')[0].telo).toEqual({ state: 'closed' });
    expect(gh('/issues/9/comments', 'POST')).toHaveLength(1);
    expect(gh('/pulls/9/merge')).toHaveLength(0);
    expect(gh('api.resend.com')[0].telo.text).toContain('Zkrať úvod.\n\n— — —\nTvůj text:\n\nSvětlo blikalo.');
  });

  it('PR, který mění i jiné soubory, odmítne sloučit', async () => {
    falesnySvet({ souboru: [`src/content/texty/${ID}.md`, 'functions/_middleware.js'] });
    const r = await frontaPost({ request: json('/sprava/fronta', { akce: 'schvalit', zdroj: 'web', id: ID, pr: 9 }), env });
    expect(r.status).toBe(400);
    expect(gh('/merge')).toHaveLength(0);
  });

  it('PR z jiné větve odmítne', async () => {
    falesnySvet();
    const r = await frontaPost({ request: json('/sprava/fronta', { akce: 'schvalit', zdroj: 'web', id: '2026-jiny-text', pr: 9 }), env });
    expect(r.status).toBe(400);
  });

  it('konflikt při slučování vrátí čitelnou chybu', async () => {
    falesnySvet({ merge: 405 });
    const r = await frontaPost({ request: json('/sprava/fronta', { akce: 'schvalit', zdroj: 'web', id: ID, pr: 9 }), env });
    expect(r.status).toBe(405);
    expect((await r.json()).chyba).toContain('nedovolil sloučit');
  });

  it('bez JSON hlavičky nic neudělá (ochrana proti cizím formulářům)', async () => {
    falesnySvet();
    const r = await frontaPost({ request: formular('/sprava/fronta', { akce: 'zamitnout', zdroj: 'web', id: ID, pr: '9' }), env });
    expect(r.status).toBe(415);
  });
});

describe('Fronta: opakované odeslání a záložní formulář', () => {
  const schvaleni = (klic) => json('/sprava/fronta', { akce: 'schvalit', zdroj: 'web', id: ID, pr: 9, klic, zprava: { predmet: 'Díky', telo: 'Ahoj Evo' } });

  it('stejný klíč podruhé nic nesloučí ani nepošle, jen vrátí výsledek', async () => {
    falesnySvet();
    const prvni = await (await frontaPost({ request: schvaleni('klic-0001'), env })).json();
    const druhy = await (await frontaPost({ request: schvaleni('klic-0001'), env })).json();
    expect(prvni).toEqual({ ok: true, email: 'odeslano' });
    expect(druhy).toEqual(prvni);
    expect(gh('/pulls/9/merge')).toHaveLength(1);
    expect(gh('api.resend.com')).toHaveLength(1);
  });

  it('už sloučený PR (spadlé spojení, nový pokus) nesloučí znovu a e-mail pošle jen jednou', async () => {
    falesnySvet({ stav: 'closed', sloucen: '2026-12-17T15:24:19Z' });
    const r1 = await (await frontaPost({ request: schvaleni('klic-0002'), env })).json();
    const r2 = await (await frontaPost({ request: schvaleni('klic-0003'), env })).json();
    expect(r1).toEqual({ ok: true, email: 'odeslano' });
    expect(r2).toEqual({ ok: true, email: 'uz-odeslano' });
    expect(gh('/pulls/9/merge')).toHaveLength(0);
    expect(gh('api.resend.com')).toHaveLength(1);
  });

  it('zavřený nesloučený PR schválit nejde', async () => {
    falesnySvet({ stav: 'closed' });
    const r = await frontaPost({ request: schvaleni('klic-0004'), env });
    expect(r.status).toBe(409);
    expect(gh('api.resend.com')).toHaveLength(0);
  });

  it('když Resend selže, druhý pokus e-mail opravdu pošle', async () => {
    falesnySvet();
    const r1 = await (await frontaPost({ request: schvaleni('klic-0005'), env: { ...env, RESEND_API_KEY: '' } })).json();
    expect(r1.email).toBe('vypnuto');
    const r2 = await (await frontaPost({ request: schvaleni('klic-0006'), env })).json();
    expect(r2.email).toBe('odeslano');
  });

  it('GitHub čte souběžně a mazání větve nechá na pozadí', async () => {
    falesnySvet();
    const pozadi = [];
    await frontaPost({ request: schvaleni('klic-0007'), env, waitUntil: (s) => pozadi.push(s) });
    expect(pozadi).toHaveLength(1);
    await Promise.all(pozadi);
    expect(gh(`/git/refs/heads/text/${ID}`, 'DELETE')).toHaveLength(1);
  });

  it('záložní formulář z vlastní stránky akci provede a vrátí se do správy', async () => {
    falesnySvet();
    const r = await frontaPost({
      request: formular('/sprava/fronta', { akce: 'schvalit', zdroj: 'web', id: ID, pr: '9', klic: 'klic-0008', nazev: 'Lampa', poslat: '1', predmet: 'Díky', telo: 'Ahoj' }, { Origin: 'https://test.local' }),
      env,
    });
    expect(r.status).toBe(303);
    const kam = new URL(r.headers.get('Location'), 'https://test.local');
    expect(kam.pathname).toBe('/sprava/');
    expect(Object.fromEntries(kam.searchParams)).toEqual({ fronta: 'schvalit', nazev: 'Lampa', email: 'odeslano' });
    expect(gh('/pulls/9/merge')).toHaveLength(1);
  });

  it('formulář z cizího webu odmítne', async () => {
    falesnySvet();
    const r = await frontaPost({ request: formular('/sprava/fronta', { akce: 'zamitnout', zdroj: 'web', id: ID, pr: '9' }, { Origin: 'https://zly.example' }), env });
    expect(r.status).toBe(403);
    expect(volani).toHaveLength(0);
  });
});

describe('Fronta: Za závěsem', () => {
  beforeEach(async () => {
    falesnySvet();
    await env.ZAVES.put('cekajici:z1', JSON.stringify({ id: 'z1', nazev: 'Z', autor: 'Y', email: 'y@y.cz', text: 'explicitní tělo', prijato: 5 }));
  });

  it('schválení vydá text, zavře upozornění a pošle poděkování bez textu', async () => {
    const r = await frontaPost({ request: json('/sprava/fronta', { akce: 'schvalit', zdroj: 'zaves', id: 'z1', zprava: { predmet: 'Díky', telo: 'Ahoj' } }), env });
    expect(await r.json()).toEqual({ ok: true, email: 'odeslano' });
    expect(env.ZAVES.data.has('text:z1')).toBe(true);
    expect(env.ZAVES.data.get('text:z1')).not.toContain('y@y.cz');
    expect(gh('/issues/4', 'PATCH')).toHaveLength(1);
    expect(gh('/issues/5', 'PATCH')).toHaveLength(0);
    expect(gh('api.resend.com')[0].telo.text).not.toContain('explicitní');
  });

  it('vrácení přesune text do vrácených, e-mail ho nenese', async () => {
    await frontaPost({ request: json('/sprava/fronta', { akce: 'vratit', zdroj: 'zaves', id: 'z1', zprava: { predmet: 'Ú', telo: 'Uprav' } }), env });
    expect(env.ZAVES.data.has('cekajici:z1')).toBe(false);
    expect(env.ZAVES.data.has('vraceno:z1')).toBe(true);
    expect(gh('api.resend.com')[0].telo.text).not.toContain('explicitní');
    const d = await (await frontaGet({ request: get('/sprava/fronta'), env })).json();
    expect(d.vracene.map((v) => v.id)).toEqual(['z1']);
    const t = await (await frontaGet({ request: get('/sprava/fronta?zdroj=zaves&id=z1'), env })).json();
    expect(t.text).toBe('explicitní tělo');
  });

  it('bez e-mailu autora nebo bez Resendu akce projde a e-mail ne', async () => {
    const bez = await frontaPost({ request: json('/sprava/fronta', { akce: 'zamitnout', zdroj: 'zaves', id: 'z1', zprava: { predmet: 'x', telo: 'y' } }), env: { ...env, RESEND_API_KEY: '' } });
    expect(await bez.json()).toEqual({ ok: true, email: 'vypnuto' });
    expect(env.ZAVES.data.has('cekajici:z1')).toBe(false);
  });

  it('denní limit e-mailů zastaví další odesílání', async () => {
    await env.PISU.put(`emaily:${new Date().toISOString().slice(0, 10)}`, '20');
    const r = await frontaPost({ request: json('/sprava/fronta', { akce: 'schvalit', zdroj: 'zaves', id: 'z1', zprava: { predmet: 'x', telo: 'y' } }), env });
    expect((await r.json()).email).toBe('limit');
    expect(gh('api.resend.com')).toHaveLength(0);
  });
});

describe('Heslo správy: omezení pokusů', () => {
  const pokus = async (heslo, ip = '1.2.3.4') => {
    const slib = spravaVstup({ request: formular('/api/sprava-vstup', { heslo }, { 'CF-Connecting-IP': ip }), env });
    await vi.runAllTimersAsync();
    return (await slib).headers.get('Location');
  };

  it('po 5 špatných pokusech zamkne i správné heslo, jiná IP projde', async () => {
    for (let i = 0; i < 5; i++) expect(await pokus('spatne')).toBe('/sprava-vstup/?chyba=1');
    expect(await pokus('heslo-spravy')).toBe('/sprava-vstup/?chyba=zamceno');
    expect(await pokus('heslo-spravy', '5.6.7.8')).toBe('/sprava/');
  });
});

// Přesné spouštění denních e-mailů: Worker (cron) → /api/planovac → GitHub workflow_dispatch.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { slot, onRequestPost } from '../functions/api/planovac.js';
import { zavolej } from '../workers/planovac/index.js';

const kv = () => { const m = new Map(); return { get: async (k) => m.get(k) ?? null, put: async (k, v) => m.set(k, v), delete: async (k) => m.delete(k), m }; };
const env = () => ({ PISU: kv(), GITHUB_TOKEN: 't', GITHUB_REPO: 'o/r' });

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('slot', () => {
  it('zima: 19:00 a 07:00 UTC spustí večer / ráno, 18:00 a 06:00 UTC nic', () => {
    expect(slot(new Date('2026-12-17T19:00:30Z'))).toEqual({ nazev: 'vecer', workflow: 'vecerni-email.yml', datum: '2026-12-17' });
    expect(slot(new Date('2026-12-17T07:01:00Z')).workflow).toBe('ranni-email.yml');
    expect(slot(new Date('2026-12-17T18:00:00Z'))).toBeNull();
    expect(slot(new Date('2026-12-17T06:00:00Z'))).toBeNull();
  });
  it('léto: 18:00 a 06:00 UTC', () => {
    expect(slot(new Date('2027-07-01T18:00:00Z')).nazev).toBe('vecer');
    expect(slot(new Date('2027-07-01T06:00:00Z')).nazev).toBe('rano');
  });
  it('po 15 minutách už ne', () => expect(slot(new Date('2026-12-17T19:15:00Z'))).toBeNull());
});

describe('/api/planovac', () => {
  it('spustí workflow jen jednou denně', async () => {
    vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-17T19:00:20Z'));
    const f = vi.fn(async () => new Response(null, { status: 204 })); vi.stubGlobal('fetch', f);
    const e = env();
    expect((await onRequestPost({ env: e })).status).toBe(202);
    expect((await onRequestPost({ env: e })).status).toBe(200);
    expect(f).toHaveBeenCalledTimes(1);
    const [url, o] = f.mock.calls[0];
    expect(url).toBe('https://api.github.com/repos/o/r/actions/workflows/vecerni-email.yml/dispatches');
    expect(JSON.parse(o.body)).toEqual({ ref: 'main', inputs: { zkouska: false, jen_mne: false, planovac: true } });
  });
  it('mimo slot nic nevolá', async () => {
    vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-17T12:00:00Z'));
    const f = vi.fn(); vi.stubGlobal('fetch', f);
    expect((await onRequestPost({ env: env() })).status).toBe(200);
    expect(f).not.toHaveBeenCalled();
  });
  it('při chybě GitHubu značku smaže, aby šel další pokus', async () => {
    vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-17T07:00:20Z'));
    vi.stubGlobal('fetch', vi.fn(async () => new Response('Resource not accessible', { status: 403 })));
    const e = env();
    expect((await onRequestPost({ env: e })).status).toBe(502);
    expect(e.PISU.m.size).toBe(0);
  });
});

describe('Worker', () => {
  it('při 5xx zkusí znovu, pak skončí', async () => {
    const f = vi.fn().mockResolvedValueOnce(new Response('x', { status: 502 })).mockResolvedValueOnce(new Response('ok', { status: 202 }));
    expect(await zavolej(f, async () => {})).toBe(202);
    expect(f).toHaveBeenCalledTimes(2);
    expect(f.mock.calls[0][0]).toBe('https://krajkachilli.cz/api/planovac');
  });
});

describe('/api/planovac?zkouska', () => {
  it('bez přihlášení do správy nic nespustí', async () => {
    const f = vi.fn(); vi.stubGlobal('fetch', f);
    const r = await onRequestPost({ request: new Request('https://x/api/planovac?zkouska=vecer', { method: 'POST' }), env: { ...env(), SPRAVA_HESLO: 'h' } });
    expect(r.status).toBe(403);
    expect(f).not.toHaveBeenCalled();
  });
});

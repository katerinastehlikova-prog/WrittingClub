// Cloudflare plánovač denních e-mailů (workers/planovac).
import { describe, it, expect, vi } from 'vitest';
import planovac, { spust, hodinaVPraze } from '../workers/planovac/index.js';

const kdy = (iso) => ({ scheduledTime: Date.parse(iso) });
const spustene = async (iso) => {
  const volani = [];
  globalThis.fetch = vi.fn(async (url, o) => { volani.push({ url, telo: JSON.parse(o.body) }); return new Response(null, { status: 204 }); });
  const cekej = [];
  await planovac.scheduled(kdy(iso), { GITHUB_TOKEN: 'x' }, { waitUntil: (p) => cekej.push(p) });
  await Promise.all(cekej);
  return volani;
};

describe('plánovač e-mailů', () => {
  it('v zimě spustí večerní v 19 UTC a ranní v 7 UTC, ostatní běhy nic', async () => {
    expect((await spustene('2026-12-17T19:00:00Z'))[0].url).toMatch(/vecerni-email\.yml\/dispatches$/);
    expect((await spustene('2026-12-17T07:00:00Z'))[0].url).toMatch(/ranni-email\.yml\/dispatches$/);
    expect(await spustene('2026-12-17T18:00:00Z')).toEqual([]);
    expect(await spustene('2026-12-17T06:00:00Z')).toEqual([]);
  });
  it('v létě spustí v 18 a 6 UTC', async () => {
    expect((await spustene('2027-07-01T18:00:00Z'))[0].url).toMatch(/vecerni-email/);
    expect((await spustene('2027-07-01T06:00:00Z'))[0].url).toMatch(/ranni-email/);
    expect(await spustene('2027-07-01T19:00:00Z')).toEqual([]);
  });
  it('posílá ostrý běh přes plánovač na main', async () => {
    const [v] = await spustene('2026-12-17T19:00:00Z');
    expect(v.telo).toEqual({ ref: 'main', inputs: { zkouska: false, jen_mne: false, planovac: true } });
  });
  it('při chybě tokenu to nezkouší dokola', async () => {
    const f = vi.fn(async () => new Response('Bad credentials', { status: 401 }));
    expect(await spust('vecerni-email.yml', 'x', f)).toBe(false);
    expect(f).toHaveBeenCalledTimes(1);
  });
  it('hodina v Praze', () => expect(hodinaVPraze(new Date('2026-12-17T19:00:00Z'))).toBe(20));
});

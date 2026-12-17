import { KLIC_KV, sloucTexty } from '../src/lib/texty-emailu.js';

// Uložené úpravy textů e-mailů (jen rozdíly proti výchozím) z KV PISU.
export async function ulozeneTexty(env) {
  try { return JSON.parse((await env.PISU?.get(KLIC_KV)) || '{}') || {}; } catch { return {}; }
}

// Úplná sada textů (výchozí + úpravy ze správy). Při chybě KV výchozí.
export async function textyEmailu(env) {
  return sloucTexty(await ulozeneTexty(env));
}

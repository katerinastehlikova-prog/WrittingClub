// Pomocníci pro testy serverových funkcí: falešné Cloudflare KV a sestavení požadavku.
export function falesneKV(pocatek = {}) {
  const data = new Map(Object.entries(pocatek));
  return {
    data,
    async get(k) { return data.has(k) ? data.get(k) : null; },
    async put(k, v) { data.set(k, String(v)); },
    async delete(k) { data.delete(k); },
    async list({ prefix = '' } = {}) {
      return { keys: [...data.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true };
    },
  };
}

export function formular(url, pole, hlavicky = {}) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(pole)) fd.append(k, v);
  return new Request(`https://test.local${url}`, { method: 'POST', body: fd, headers: hlavicky });
}

export function json(url, telo, metoda = 'POST', hlavicky = {}) {
  return new Request(`https://test.local${url}`, {
    method: metoda, body: JSON.stringify(telo), headers: { 'Content-Type': 'application/json', ...hlavicky },
  });
}

export const get = (url, hlavicky = {}) => new Request(`https://test.local${url}`, { headers: hlavicky });

// Hodnota cookie z odpovědi (Set-Cookie)
export function cookieZ(odpoved) {
  const sc = odpoved.headers.get('Set-Cookie') || '';
  return sc.split(';')[0];
}

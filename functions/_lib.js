export const COOKIE = 'kac_zaves';

export async function otisk(heslo) {
  const data = new TextEncoder().encode(`${heslo}:krajka-a-chilli`);
  const hash = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function cookie(request, nazev) {
  const hlavicka = request.headers.get('Cookie') || '';
  for (const cast of hlavicka.split(';')) {
    const [k, ...v] = cast.trim().split('=');
    if (k === nazev) return v.join('=');
  }
  return null;
}

export function presmeruj(url, hlavicky = {}) {
  return new Response(null, { status: 303, headers: { Location: url, ...hlavicky } });
}

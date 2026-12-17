// Tlačítko „Líbí se mi“. Lajk si pamatuje prohlížeč (localStorage), počet je na serveru.
const PAMET = 'kac_lajky';

function pamet(): string[] {
  try { return JSON.parse(localStorage.getItem(PAMET) || '[]'); } catch { return []; }
}
function zapamatuj(klic: string) {
  const p = pamet();
  if (!p.includes(klic)) { p.push(klic); try { localStorage.setItem(PAMET, JSON.stringify(p.slice(-1000))); } catch {} }
}

export async function zapojLajk(tlacitko: HTMLButtonElement, id: string) {
  const api = tlacitko.dataset.api || '/api/lajky';
  const klic = `${api}|${id}`;
  const pocet = tlacitko.querySelector('.pocet')!;
  const popis = tlacitko.querySelector('.popis')!;
  const srdce = tlacitko.querySelector('.srdce')!;
  const nastav = (n: number | null, moje: boolean) => {
    if (n !== null) pocet.textContent = n > 0 ? String(n) : '';
    tlacitko.setAttribute('aria-pressed', String(moje));
    srdce.textContent = moje ? '♥' : '♡';
    popis.textContent = moje ? 'Líbí se ti' : 'Líbí se mi';
    tlacitko.disabled = moje;
  };
  // Když lajk neprojde (výpadek, nasazení webu), řekneme to. Dřív se tlačítko potichu vrátilo a vypadalo rozbitě.
  let casovac: ReturnType<typeof setTimeout> | undefined;
  const selhalo = (pred: number) => {
    nastav(pred, false);
    popis.textContent = 'Nevyšlo to. Zkus znovu.';
    clearTimeout(casovac);
    casovac = setTimeout(() => { if (!pamet().includes(klic)) popis.textContent = 'Líbí se mi'; }, 4000);
  };
  nastav(null, pamet().includes(klic));
  tlacitko.hidden = false;

  try {
    const r = await fetch(`${api}?id=${encodeURIComponent(id)}`, { credentials: 'same-origin' });
    if (r.ok) nastav((await r.json())[id] ?? 0, pamet().includes(klic));
  } catch {}

  tlacitko.addEventListener('click', async () => {
    if (pamet().includes(klic)) return;
    const pred = Number(pocet.textContent) || 0;
    nastav(pred + 1, true);
    try {
      const r = await fetch(api, {
        method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }),
      });
      const d = await r.json().catch(() => ({}));
      if (r.ok || r.status === 429) { zapamatuj(klic); nastav(d.n ?? pred + 1, true); return; }
      selhalo(pred);
    } catch { selhalo(pred); }
  });
}
